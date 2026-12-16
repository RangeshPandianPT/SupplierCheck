import {
  AUDIT_ACTIONS,
  normalizeGstin,
  type CreateCounterpartyInput,
  type PartyType,
  type UpdateCounterpartyInput,
} from '@supplier-check/shared';
import type {
  CounterpartyRecord,
  CounterpartyWithLatestCheck,
  DataStore,
  GstCheckRecord,
} from '../../database/store.js';
import { newId } from '../../utils/crypto.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import type { AuditService } from '../audit/audit.service.js';

export class CounterpartiesService {
  constructor(
    private readonly store: DataStore,
    private readonly audit: AuditService,
  ) {}

  async create(
    workspaceId: string,
    actorUserId: string,
    input: CreateCounterpartyInput,
  ): Promise<CounterpartyRecord> {
    const gstin = normalizeGstin(input.gstin);
    const existing = await this.store.findCounterpartyByGstin(workspaceId, gstin);
    if (existing) {
      throw new ConflictError(
        existing.archivedAt
          ? 'A counterparty with this GSTIN already exists in your archive'
          : 'A counterparty with this GSTIN already exists in this workspace',
      );
    }

    const counterparty = await this.store.createCounterparty({
      id: newId(),
      workspaceId,
      legalName: input.legalName,
      tradeName: input.tradeName || null,
      gstin,
      partyType: input.partyType,
      contactName: input.contactName || null,
      email: input.email || null,
      phone: input.phone || null,
      notes: input.notes || null,
    });

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.COUNTERPARTY_CREATED,
      entityType: 'counterparty',
      entityId: counterparty.id,
      metadata: { gstin: counterparty.gstin, partyType: counterparty.partyType },
    });

    return counterparty;
  }

  async list(
    workspaceId: string,
    filters?: { search?: string; partyType?: PartyType; includeArchived?: boolean },
  ): Promise<CounterpartyWithLatestCheck[]> {
    return this.store.listCounterparties(workspaceId, filters);
  }

  async getDetail(
    workspaceId: string,
    counterpartyId: string,
  ): Promise<{ counterparty: CounterpartyRecord; checks: GstCheckRecord[] }> {
    const counterparty = await this.store.findCounterpartyById(workspaceId, counterpartyId);
    if (!counterparty) {
      throw new NotFoundError('Counterparty not found');
    }
    const checks = await this.store.listGstChecksForCounterparty(workspaceId, counterpartyId);
    return { counterparty, checks };
  }

  async update(
    workspaceId: string,
    counterpartyId: string,
    actorUserId: string,
    input: UpdateCounterpartyInput,
  ): Promise<CounterpartyRecord> {
    const updated = await this.store.updateCounterparty(workspaceId, counterpartyId, {
      legalName: input.legalName,
      tradeName: input.tradeName === '' ? null : input.tradeName,
      partyType: input.partyType,
      contactName: input.contactName === '' ? null : input.contactName,
      email: input.email === '' ? null : input.email,
      phone: input.phone === '' ? null : input.phone,
      notes: input.notes === '' ? null : input.notes,
    });

    if (!updated) {
      throw new NotFoundError('Counterparty not found');
    }

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.COUNTERPARTY_UPDATED,
      entityType: 'counterparty',
      entityId: updated.id,
    });

    return updated;
  }

  async archive(workspaceId: string, counterpartyId: string, actorUserId: string): Promise<void> {
    const archived = await this.store.archiveCounterparty(workspaceId, counterpartyId);
    if (!archived) {
      throw new NotFoundError('Counterparty not found or already archived');
    }

    await this.audit.record({
      workspaceId,
      actorUserId,
      action: AUDIT_ACTIONS.COUNTERPARTY_ARCHIVED,
      entityType: 'counterparty',
      entityId: counterpartyId,
    });
  }
}
