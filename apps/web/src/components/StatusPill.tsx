import type { RiskSeverity, VerificationStatus } from '@supplier-check/shared';

const SEVERITY_META: Record<RiskSeverity, { label: string; symbol: string; className: string }> = {
  info: { label: 'No Red Flags', symbol: '✓', className: 'pill-info' },
  needs_review: { label: 'Needs Review', symbol: '!', className: 'pill-needs_review' },
  concern: { label: 'Compliance Concern', symbol: '▲', className: 'pill-concern' },
  unknown: { label: 'Unknown', symbol: '?', className: 'pill-unknown' },
};

export function SeverityPill({ severity, labelOverride }: { severity: RiskSeverity; labelOverride?: string }) {
  const meta = SEVERITY_META[severity] ?? SEVERITY_META.unknown;
  return (
    <span className={`status-pill ${meta.className}`}>
      <span aria-hidden="true">{meta.symbol}</span>
      <span>{labelOverride ?? meta.label}</span>
    </span>
  );
}

export function CheckSummaryPill({
  verificationStatus,
  indicators,
}: {
  verificationStatus?: VerificationStatus;
  indicators?: Array<{ severity: RiskSeverity; code: string }>;
}) {
  if (!verificationStatus) {
    return <span className="status-pill pill-neutral">— Not Checked</span>;
  }
  if (verificationStatus === 'unavailable' || verificationStatus === 'unknown') {
    return <SeverityPill severity="unknown" labelOverride="Unavailable / Unknown" />;
  }
  if (verificationStatus === 'invalid') {
    return <SeverityPill severity="concern" labelOverride="Invalid GSTIN" />;
  }
  if (verificationStatus === 'stale') {
    return <SeverityPill severity="needs_review" labelOverride="Stale — Refresh" />;
  }
  if (indicators?.some((i) => i.severity === 'concern')) {
    return <SeverityPill severity="concern" />;
  }
  if (indicators?.some((i) => i.severity === 'needs_review')) {
    return <SeverityPill severity="needs_review" />;
  }
  if (indicators?.some((i) => i.severity === 'unknown')) {
    return <SeverityPill severity="unknown" labelOverride="Partial / Unknown" />;
  }
  return <SeverityPill severity="info" labelOverride="Verified · Clear" />;
}
