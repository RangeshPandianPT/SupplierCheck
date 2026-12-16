import { AUDIT_ACTIONS } from '@supplier-check/shared';
import type { DataStore, GstCheckRecord } from '../../database/store.js';
import type { GstProvider } from '../../providers/gst/gstProvider.js';
import { newId } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import type { AuditService } from '../audit/audit.service.js';
import { evaluateGstRisk } from '../risk/riskEngine.js';

const DEFAULT_CACHE_HOURS = 24;

export class GstService {
  constructor(
    private readonly store: DataStore,
    private readonly gstProvider: GstProvider,
    private readonly audit: AuditService,
    private readonly cacheTtlHours = DEFAULT_CACHE_HOURS,
  ) {}

  async runCheck(
    workspaceId: string,
    counterpartyId: string,
    actorUserId: string,
    options: { forceRefresh?: boolean } = {},
  ): Promise<{ check: GstCheckRecord; reusedCache: boolean }> {
    const counterparty = await this.store.findCounterpartyById(workspaceId, counterpartyId);
    if (!counterparty) {
      throw new NotFoundError('Counterparty not found');
    }

    if (!options.forceRefresh) {
      const latest = await this.store.findLatestGstCheck(workspaceId, counterpartyId);
      if (
        latest &&
        latest.verificationStatus === 'verified' &&
        latest.expiresAt &&
        latest.expiresAt.getTime() > Date.now()
      ) {
        return { check: latest, reusedCache: true };
      }
    }

    const checkedAt = new Date();
    let providerResponse;
    try {
      providerResponse = await this.gstProvider.verifyGstin(counterparty.gstin);
    } catch {
      providerResponse = {
        status: 'unavailable' as const,
        providerReference: null,
        data: null,
        errorMessage: 'Provider request failed',
      };
    }

    const expiresAt =
      providerResponse.status === 'verified'
        ? new Date(checkedAt.getTime() + this.cacheTtlHours * 60 * 60 * 1000)
        : null;

    const evaluated = evaluateGstRisk({
      verificationStatus: providerResponse.status,
      data: providerResponse.data,
      checkedAt,
      expiresAt,
    });

    const checkId = newId();
    const check = await this.store.createGstCheckWithIndicators(
      {
        id: checkId,
        workspaceId,
        counterpartyId,
        provider: this.gstProvider.providerName,
        providerReference: providerResponse.providerReference,
        verificationStatus: providerResponse.status,
        normalisedDataJson: providerResponse.data,
        checkedAt,
        expiresAt,
        createdBy: actorUserId,
      },
      evaluated.map((ind) => ({
        id: newId(),
        workspaceId,
        gstCheckId: checkId,
        code: ind.code,
        severity: ind.severity,
        explanation: ind.explanation,
        evidenceJson: ind.evidence,
      })),
    );

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.GST_CHECK_RUN,
      entityType: 'gst_check',
      entityId: check.id,
      metadata: {
        counterpartyId,
        gstin: counterparty.gstin,
        provider: this.gstProvider.providerName,
        verificationStatus: check.verificationStatus,
      },
    });

    return { check, reusedCache: false };
  }

  async listChecks(workspaceId: string, counterpartyId: string): Promise<GstCheckRecord[]> {
    const counterparty = await this.store.findCounterpartyById(workspaceId, counterpartyId);
    if (!counterparty) {
      throw new NotFoundError('Counterparty not found');
    }
    return this.store.listGstChecksForCounterparty(workspaceId, counterpartyId);
  }
}
