import crypto from 'node:crypto';
import { isValidGstin, normalizeGstin, type NormalisedGstData } from '@supplier-check/shared';
import type { GstProvider, GstProviderResponse } from './gstProvider.js';

const MOCK_LIMITATION =
  'Development mock response: not live GSTN data. Replace with an authorised GST API provider before pilot use.';

function daysAgoIso(days: number): string {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Clearly labelled development mock GST provider.
 * Produces deterministic scenarios for local development and UI walkthroughs.
 */
export class DevMockGstProvider implements GstProvider {
  public readonly providerName = 'dev_mock';

  async verifyGstin(rawGstin: string): Promise<GstProviderResponse> {
    const gstin = normalizeGstin(rawGstin);
    const ref = `mock_${crypto.randomUUID().slice(0, 8)}`;

    if (!isValidGstin(gstin)) {
      return {
        status: 'invalid',
        providerReference: ref,
        data: null,
        errorMessage: 'GSTIN failed format or checksum validation',
      };
    }

    // Deterministic test scenarios by GSTIN suffix/pattern
    if (gstin.endsWith('0000A1Z5')) {
      return {
        status: 'unavailable',
        providerReference: ref,
        data: null,
        errorMessage: 'Simulated upstream GST provider timeout',
      };
    }

    if (gstin.endsWith('9603R1ZM')) {
      return {
        status: 'verified',
        providerReference: ref,
        data: this.buildData(gstin, {
          legalName: 'Sample Cancelled Traders Pvt Ltd (Mock)',
          registrationStatus: 'cancelled',
          registrationDate: '2020-04-15',
          statusChangedDate: daysAgoIso(45),
          filingFrequency: 'monthly',
          recentFilings: [
            { returnType: 'GSTR-3B', period: '2026-09', status: 'missed', filedDate: null },
            { returnType: 'GSTR-3B', period: '2026-10', status: 'missed', filedDate: null },
          ],
        }),
      };
    }

    if (gstin.endsWith('1234A1Z5')) {
      return {
        status: 'verified',
        providerReference: ref,
        data: this.buildData(gstin, {
          legalName: 'Sample Suspended Components LLP (Mock)',
          registrationStatus: 'suspended',
          registrationDate: '2021-08-10',
          statusChangedDate: daysAgoIso(12),
          filingFrequency: 'monthly',
          recentFilings: [
            { returnType: 'GSTR-3B', period: '2026-10', status: 'missed', filedDate: null },
          ],
        }),
      };
    }

    if (gstin.endsWith('1234R1Z2')) {
      return {
        status: 'verified',
        providerReference: ref,
        data: this.buildData(gstin, {
          legalName: 'Sample Delayed Filings Engineering (Mock)',
          registrationStatus: 'active',
          registrationDate: '2019-07-01',
          filingFrequency: 'quarterly',
          recentFilings: [
            { returnType: 'GSTR-1', period: '2026-Q2', status: 'missed', filedDate: null },
            { returnType: 'GSTR-3B', period: '2026-Q2', status: 'missed', filedDate: null },
            { returnType: 'GSTR-3B', period: '2026-Q1', status: 'filed', filedDate: '2026-04-21' },
          ],
        }),
      };
    }

    if (gstin.endsWith('9999K1Z8')) {
      return {
        status: 'verified',
        providerReference: ref,
        data: this.buildData(gstin, {
          legalName: 'Sample New Venture Industries (Mock)',
          registrationStatus: 'active',
          registrationDate: daysAgoIso(65),
          filingFrequency: 'monthly',
          recentFilings: [
            { returnType: 'GSTR-1', period: '2026-10', status: 'filed', filedDate: '2026-11-11' },
            { returnType: 'GSTR-3B', period: '2026-10', status: 'filed', filedDate: '2026-11-19' },
          ],
        }),
      };
    }

    if (gstin.endsWith('0000B1Z3')) {
      return {
        status: 'verified',
        providerReference: ref,
        data: this.buildData(gstin, {
          legalName: 'Sample Incomplete History Enterprises (Mock)',
          registrationStatus: 'active',
          registrationDate: '2022-02-14',
          filingFrequency: 'unknown',
          recentFilings: [],
        }),
      };
    }

    // Default clean active mock
    return {
      status: 'verified',
      providerReference: ref,
      data: this.buildData(gstin, {
        legalName: `Verified Mock Enterprise (${gstin.slice(0, 6)})`,
        registrationStatus: 'active',
        registrationDate: '2018-05-12',
        filingFrequency: 'monthly',
        recentFilings: [
          { returnType: 'GSTR-1', period: '2026-10', status: 'filed', filedDate: '2026-11-10' },
          { returnType: 'GSTR-3B', period: '2026-10', status: 'filed', filedDate: '2026-11-18' },
          { returnType: 'GSTR-1', period: '2026-11', status: 'filed', filedDate: '2026-12-10' },
        ],
      }),
    };
  }

  private buildData(
    gstin: string,
    overrides: Partial<NormalisedGstData> & { legalName: string },
  ): NormalisedGstData {
    return {
      gstin,
      tradeName: null,
      registrationStatus: 'active',
      registrationDate: '2020-01-01',
      statusChangedDate: null,
      stateName: gstin.startsWith('33') ? 'Tamil Nadu' : 'India',
      taxpayerType: 'Regular',
      filingFrequency: 'monthly',
      recentFilings: [],
      sourceLabel: 'Development Mock Provider',
      isMockData: true,
      limitations: [MOCK_LIMITATION],
      ...overrides,
    };
  }
}
