import type {
  NormalisedGstData,
  RiskIndicatorEvidence,
  RiskSeverity,
  VerificationStatus,
} from '@supplier-check/shared';

export interface EvaluatedRiskIndicator {
  code: string;
  severity: RiskSeverity;
  explanation: string;
  evidence: RiskIndicatorEvidence;
}

export interface RiskEvaluationInput {
  verificationStatus: VerificationStatus;
  data: NormalisedGstData | null;
  checkedAt: Date;
  expiresAt?: Date | null;
  now?: Date;
}

const GENERAL_LIMITATION =
  'GST registration and filing records are compliance signals only, not proof of creditworthiness or payment reliability.';

export function evaluateGstRisk(input: RiskEvaluationInput): EvaluatedRiskIndicator[] {
  const checkedAtIso = input.checkedAt.toISOString();
  const now = input.now ?? new Date();
  const source = input.data?.sourceLabel ?? 'GST Verification Provider';
  const indicators: EvaluatedRiskIndicator[] = [];

  // 1. Provider unavailable or unknown
  if (input.verificationStatus === 'unavailable' || input.verificationStatus === 'unknown') {
    indicators.push({
      code: 'VERIFICATION_UNAVAILABLE',
      severity: 'unknown',
      explanation: 'Verification data could not be retrieved from the provider. Treat status as Unknown.',
      evidence: {
        observed: `Verification status is ${input.verificationStatus}`,
        source,
        checkedAt: checkedAtIso,
        ruleId: 'RULE_PROVIDER_UNAVAILABLE',
        limitations: 'Provider outage or incomplete response; cannot confirm registration or filing status.',
        suggestedNextStep: 'Retry verification later or request a recent GST registration certificate directly from the party.',
      },
    });
    return indicators;
  }

  // 2. Invalid GSTIN
  if (input.verificationStatus === 'invalid' || !input.data) {
    indicators.push({
      code: 'GSTIN_INVALID',
      severity: 'concern',
      explanation: 'The GSTIN could not be matched to a valid registration record.',
      evidence: {
        observed: 'Provider reported GSTIN as invalid or returned no registration record',
        source,
        checkedAt: checkedAtIso,
        ruleId: 'RULE_GSTIN_INVALID',
        limitations: GENERAL_LIMITATION,
        suggestedNextStep: 'Confirm the 15-character GSTIN on the party’s tax invoice before transacting.',
      },
    });
    return indicators;
  }

  const data = input.data;

  // 3. Stale check warning
  if (input.verificationStatus === 'stale' || (input.expiresAt && input.expiresAt.getTime() <= now.getTime())) {
    indicators.push({
      code: 'DATA_STALE',
      severity: 'needs_review',
      explanation: 'Stored verification data is older than the freshness window and should be refreshed.',
      evidence: {
        observed: `Last checked at ${checkedAtIso}`,
        source,
        checkedAt: checkedAtIso,
        ruleId: 'RULE_STALE_DATA',
        limitations: 'Registration or filing status may have changed since the last check.',
        suggestedNextStep: 'Run a fresh GSTIN check before approving new credit.',
      },
    });
  }

  // 4. Registration status check
  if (data.registrationStatus === 'cancelled' || data.registrationStatus === 'suspended') {
    indicators.push({
      code: 'REGISTRATION_CANCELLED_OR_SUSPENDED',
      severity: 'concern',
      explanation: `GST registration is reported as ${data.registrationStatus}.`,
      evidence: {
        observed: `Registration status: ${data.registrationStatus}${
          data.statusChangedDate ? ` (effective ${data.statusChangedDate})` : ''
        }`,
        source,
        checkedAt: checkedAtIso,
        ruleId: 'RULE_REGISTRATION_STATUS',
        limitations: GENERAL_LIMITATION,
        suggestedNextStep: 'Hold credit or advance payments and verify current status with the counterparty.',
        details: {
          registrationStatus: data.registrationStatus,
          statusChangedDate: data.statusChangedDate,
        },
      },
    });
  } else if (data.registrationStatus === 'inactive' || data.registrationStatus === 'unknown') {
    indicators.push({
      code: 'REGISTRATION_STATUS_UNCLEAR',
      severity: 'unknown',
      explanation: `GST registration status is ${data.registrationStatus} and requires manual confirmation.`,
      evidence: {
        observed: `Registration status: ${data.registrationStatus}`,
        source,
        checkedAt: checkedAtIso,
        ruleId: 'RULE_REGISTRATION_UNCLEAR',
        limitations: GENERAL_LIMITATION,
        suggestedNextStep: 'Confirm active GST registration status before claiming input tax credit or extending credit.',
      },
    });
  }

  // 5. Filing frequency & missed returns
  if (data.filingFrequency === 'unknown' || data.recentFilings.length === 0) {
    indicators.push({
      code: 'FILING_HISTORY_UNAVAILABLE',
      severity: 'unknown',
      explanation: 'Recent GST return filing history is unavailable in the provider response.',
      evidence: {
        observed: `Filing frequency: ${data.filingFrequency}; filing records returned: ${data.recentFilings.length}`,
        source,
        checkedAt: checkedAtIso,
        ruleId: 'RULE_FILING_HISTORY_MISSING',
        limitations: 'Some GST providers or taxpayer categories do not expose full return history.',
        suggestedNextStep: 'Request recent GSTR-3B / GSTR-1 filing acknowledgements if extending significant credit.',
      },
    });
  } else {
    const missed = data.recentFilings.filter((f) => f.status === 'missed');
    if (missed.length > 0) {
      const periods = missed.map((m) => `${m.returnType} (${m.period})`).join(', ');
      indicators.push({
        code: 'MISSED_FILINGS',
        severity: missed.length >= 2 ? 'concern' : 'needs_review',
        explanation: `${missed.length} recent return(s) marked as missed under ${data.filingFrequency} filing schedule: ${periods}.`,
        evidence: {
          observed: `Missed returns (${data.filingFrequency} schedule): ${periods}`,
          source,
          checkedAt: checkedAtIso,
          ruleId: 'RULE_MISSED_FILINGS',
          limitations: 'Filing status reflects data available at check time; late filings after check date are not reflected.',
          suggestedNextStep: 'Verify whether returns were filed after the check date before approving credit or ITC-dependent purchases.',
          details: {
            filingFrequency: data.filingFrequency,
            missedPeriods: missed,
          },
        },
      });
    }
  }

  // 6. Recent registration (< 180 days)
  if (data.registrationDate) {
    const regTime = Date.parse(data.registrationDate);
    if (!Number.isNaN(regTime)) {
      const ageDays = Math.floor((input.checkedAt.getTime() - regTime) / (24 * 60 * 60 * 1000));
      if (ageDays >= 0 && ageDays < 180) {
        indicators.push({
          code: 'RECENT_REGISTRATION',
          severity: 'info',
          explanation: `Business was registered ${ageDays} days ago (${data.registrationDate}). Shown as context, not proof of risk.`,
          evidence: {
            observed: `Registration date ${data.registrationDate} (${ageDays} days before check)`,
            source,
            checkedAt: checkedAtIso,
            ruleId: 'RULE_RECENT_REGISTRATION',
            limitations: 'New GSTINs can belong to established businesses opening a new entity or branch.',
            suggestedNextStep: 'Review trade references or start with smaller credit limits for newly registered entities.',
            details: { registrationDate: data.registrationDate, ageDays },
          },
        });
      }
    }
  }

  // 7. Clean baseline (never label "Safe")
  const hasFlaggedIssue = indicators.some((i) => i.severity !== 'info');
  if (!hasFlaggedIssue) {
    indicators.push({
      code: 'NO_CONFIGURED_INDICATORS',
      severity: 'info',
      explanation: 'No configured indicators found in the available data.',
      evidence: {
        observed: `Registration active; ${data.recentFilings.length} recent return record(s) reviewed (${data.filingFrequency} schedule).`,
        source,
        checkedAt: checkedAtIso,
        ruleId: 'RULE_BASELINE_CLEAR',
        limitations: GENERAL_LIMITATION,
        suggestedNextStep: 'Record this check and continue normal credit terms.',
      },
    });
  }

  return indicators;
}
