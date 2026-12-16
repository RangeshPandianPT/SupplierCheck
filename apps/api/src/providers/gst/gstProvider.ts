import type { NormalisedGstData } from '@supplier-check/shared';

export interface GstProviderResponse {
  status: 'verified' | 'invalid' | 'unavailable';
  providerReference: string | null;
  data: NormalisedGstData | null;
  errorMessage?: string;
}

export interface GstProvider {
  readonly providerName: string;
  verifyGstin(gstin: string): Promise<GstProviderResponse>;
}
