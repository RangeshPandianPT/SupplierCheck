import { z } from 'zod';
import { isValidGstin, normalizeGstin } from '../validators/gstin.js';

export const VERIFICATION_STATUSES = ['verified', 'invalid', 'unavailable', 'unknown', 'stale'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const RISK_SEVERITIES = ['info', 'needs_review', 'concern', 'unknown'] as const;
export type RiskSeverity = (typeof RISK_SEVERITIES)[number];

export const FILING_FREQUENCIES = ['monthly', 'quarterly', 'unknown'] as const;
export type FilingFrequency = (typeof FILING_FREQUENCIES)[number];

export const GST_REGISTRATION_STATUSES = ['active', 'cancelled', 'suspended', 'inactive', 'unknown'] as const;
export type GstRegistrationStatus = (typeof GST_REGISTRATION_STATUSES)[number];

export interface FilingPeriodRecord {
  returnType: 'GSTR-1' | 'GSTR-3B';
  period: string; // e.g. "2026-10" or "2026-Q3"
  status: 'filed' | 'missed' | 'not_due' | 'unknown';
  filedDate: string | null;
}

export interface NormalisedGstData {
  gstin: string;
  legalName: string | null;
  tradeName: string | null;
  registrationStatus: GstRegistrationStatus;
  registrationDate: string | null; // ISO YYYY-MM-DD
  statusChangedDate: string | null;
  stateName: string | null;
  taxpayerType: string | null;
  filingFrequency: FilingFrequency;
  recentFilings: FilingPeriodRecord[];
  sourceLabel: string;
  isMockData: boolean;
  limitations: string[];
}

export interface RiskIndicatorEvidence {
  observed: string;
  source: string;
  checkedAt: string;
  ruleId: string;
  limitations: string;
  suggestedNextStep: string;
  details?: Record<string, unknown>;
}

export const runGstCheckSchema = z.object({
  forceRefresh: z.boolean().optional().default(false),
});

export const adHocGstinCheckSchema = z.object({
  gstin: z
    .string()
    .trim()
    .transform(normalizeGstin)
    .refine(isValidGstin, 'Enter a valid 15-character GSTIN'),
});

export type RunGstCheckInput = z.infer<typeof runGstCheckSchema>;
export type AdHocGstinCheckInput = z.infer<typeof adHocGstinCheckSchema>;
