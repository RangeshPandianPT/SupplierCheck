import { describe, expect, it } from 'vitest';
import type { NormalisedGstData } from '@supplier-check/shared';
import { evaluateGstRisk } from '../src/modules/risk/riskEngine.js';

function makeData(overrides: Partial<NormalisedGstData> = {}): NormalisedGstData {
  return {
    gstin: '33AAPFU0939F1Z5',
    legalName: 'Chennai Precision Works Pvt Ltd',
    tradeName: null,
    registrationStatus: 'active',
    registrationDate: '2019-06-15',
    statusChangedDate: null,
    stateName: 'Tamil Nadu',
    taxpayerType: 'Regular',
    filingFrequency: 'monthly',
    recentFilings: [
      { returnType: 'GSTR-1', period: '2026-10', status: 'filed', filedDate: '2026-11-10' },
      { returnType: 'GSTR-3B', period: '2026-10', status: 'filed', filedDate: '2026-11-18' },
    ],
    sourceLabel: 'Test Provider',
    isMockData: true,
    limitations: ['Test limitation'],
    ...overrides,
  };
}

describe('Phase 3: Deterministic GST Risk Engine', () => {
  const checkedAt = new Date('2026-12-15T10:00:00.000Z');

  it('returns NO_CONFIGURED_INDICATORS (never Safe) when active and filings are current', () => {
    const indicators = evaluateGstRisk({
      verificationStatus: 'verified',
      data: makeData(),
      checkedAt,
    });
    expect(indicators).toHaveLength(1);
    expect(indicators[0].code).toBe('NO_CONFIGURED_INDICATORS');
    expect(indicators[0].explanation).toContain('No configured indicators found');
    expect(indicators[0].evidence.checkedAt).toBe(checkedAt.toISOString());
    expect(indicators[0].evidence.source).toBe('Test Provider');
  });

  it('flags cancelled and suspended registrations as concern', () => {
    const cancelled = evaluateGstRisk({
      verificationStatus: 'verified',
      data: makeData({ registrationStatus: 'cancelled', statusChangedDate: '2026-11-01' }),
      checkedAt,
    });
    expect(cancelled.some((i) => i.code === 'REGISTRATION_CANCELLED_OR_SUSPENDED' && i.severity === 'concern')).toBe(true);

    const suspended = evaluateGstRisk({
      verificationStatus: 'verified',
      data: makeData({ registrationStatus: 'suspended' }),
      checkedAt,
    });
    expect(suspended.some((i) => i.code === 'REGISTRATION_CANCELLED_OR_SUSPENDED' && i.severity === 'concern')).toBe(true);
  });

  it('flags missed filings with exact periods and filing frequency', () => {
    const indicators = evaluateGstRisk({
      verificationStatus: 'verified',
      data: makeData({
        filingFrequency: 'quarterly',
        recentFilings: [
          { returnType: 'GSTR-1', period: '2026-Q2', status: 'missed', filedDate: null },
          { returnType: 'GSTR-3B', period: '2026-Q2', status: 'missed', filedDate: null },
        ],
      }),
      checkedAt,
    });
    const missed = indicators.find((i) => i.code === 'MISSED_FILINGS');
    expect(missed).toBeDefined();
    expect(missed?.severity).toBe('concern');
    expect(missed?.explanation).toContain('quarterly');
    expect(missed?.explanation).toContain('GSTR-1 (2026-Q2)');
  });

  it('flags recent registration (< 180 days) as informational context', () => {
    const indicators = evaluateGstRisk({
      verificationStatus: 'verified',
      data: makeData({ registrationDate: '2026-10-01' }),
      checkedAt,
    });
    expect(indicators.some((i) => i.code === 'RECENT_REGISTRATION' && i.severity === 'info')).toBe(true);
  });

  it('never produces a clear/positive indicator on unavailable, invalid, stale, or incomplete data', () => {
    const unavailable = evaluateGstRisk({ verificationStatus: 'unavailable', data: null, checkedAt });
    expect(unavailable[0].code).toBe('VERIFICATION_UNAVAILABLE');
    expect(unavailable[0].severity).toBe('unknown');

    const invalid = evaluateGstRisk({ verificationStatus: 'invalid', data: null, checkedAt });
    expect(invalid[0].code).toBe('GSTIN_INVALID');
    expect(invalid[0].severity).toBe('concern');

    const incomplete = evaluateGstRisk({
      verificationStatus: 'verified',
      data: makeData({ filingFrequency: 'unknown', recentFilings: [] }),
      checkedAt,
    });
    expect(incomplete.some((i) => i.code === 'FILING_HISTORY_UNAVAILABLE' && i.severity === 'unknown')).toBe(true);
    expect(incomplete.some((i) => i.code === 'NO_CONFIGURED_INDICATORS')).toBe(false);

    const stale = evaluateGstRisk({
      verificationStatus: 'verified',
      data: makeData(),
      checkedAt: new Date('2026-12-01T00:00:00.000Z'),
      expiresAt: new Date('2026-12-02T00:00:00.000Z'),
      now: checkedAt,
    });
    expect(stale.some((i) => i.code === 'DATA_STALE' && i.severity === 'needs_review')).toBe(true);
    expect(stale.some((i) => i.code === 'NO_CONFIGURED_INDICATORS')).toBe(false);
  });
});
