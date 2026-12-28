// Per-User Individual 0% -> 100% SQLite Protection Twin Tracker
// Weighted strictly across canonical HPVULN_REGISTRY (sum = 100.0%).
// Deduplicates confirmed findings by UNIQUE(user_id, vuln_id).
// Live hpvuln.in stays shared; virtual hardening tracks each user individually.

import {
  HPVULN_REGISTRY,
  HPVULN_TOTAL_WEIGHT,
  HP_CATEGORIES,
  HP_SEVERITY_META,
  HP_SEVERITY_ORDER,
  HPVULN_TARGET,
  getPeerMotivation,
  getOfficialImpact,
  type HpCategory,
  type HpSeverityCode,
} from "./registry";

export interface ConfirmedSubmissionRow {
  id: string;
  vuln_id: string | null;
  title: string;
  endpoint: string;
  severity: string | null;
  category: string | null;
  triage_upgrade_note: string | null;
  upgraded_from_severity?: string | null;
  steps_to_reproduce?: string;
  output_observed?: string;
  created_at: number;
  is_duplicate: number;
}

export interface HardeningRow {
  vuln_id: string;
  status: string;
  submission_id: string;
  hardened_at: number;
}

export interface SeverityBucketSummary {
  code: HpSeverityCode;
  label: string;
  shortLabel: string;
  weightPct: number;
  earnedPct: number;
  foundCount: number;
  totalCount: number;
  color: string;
  badgeClass: string;
  items: {
    submissionId: string;
    vulnId: string;
    title: string;
    endpoint: string;
    category: HpCategory;
    cvssScore: number;
    cwe: string[];
    owasp: string;
    weightPct: number;
    xpReward: number;
    hardenedStatus: string;
    about: string;
    impact: string;
    remediation: string;
    triageUpgradeNote: string | null;
    upgradedFromSeverity: string | null;
    stepsToReproduce: string;
    outputObserved: string;
    foundAt: string;
  }[];
}

export interface CategoryBreakdownItem {
  category: HpCategory;
  found: number;
  total: number;
  earnedPct: number;
  totalWeightPct: number;
  coveragePct: number;
  status: "hardened" | "in_progress" | "exposed";
}

export interface ProtectionSnapshot {
  targetDomain: string;
  targetUrl: string;
  sharedNotice: string;
  totalRegistryCount: number;
  totalWeightPct: number;
  uniqueFoundCount: number;
  duplicateCount: number;
  protectionPct: number;
  remainingPct: number;
  severityBuckets: SeverityBucketSummary[];
  categoryBreakdown: CategoryBreakdownItem[];
  virtualHardening: {
    vulnId: string;
    title: string;
    severity: HpSeverityCode;
    severityLabel: string;
    category: HpCategory;
    weightPct: number;
    status: "hardened" | "exposed";
    hardenedAt: string | null;
  }[];
  motivation: string;
}

export function buildProtectionSnapshot(
  confirmedRows: ConfirmedSubmissionRow[],
  hardeningRows: HardeningRow[]
): ProtectionSnapshot {
  const uniqueByVulnId = new Map<string, ConfirmedSubmissionRow>();
  let duplicateCount = 0;

  for (const row of [...confirmedRows].sort((a, b) => a.created_at - b.created_at)) {
    if (row.is_duplicate === 1) {
      duplicateCount++;
      continue;
    }
    if (!row.vuln_id) continue;
    const key = row.vuln_id.toUpperCase();
    if (uniqueByVulnId.has(key)) {
      duplicateCount++;
      continue;
    }
    uniqueByVulnId.set(key, row);
  }

  const hardeningMap = new Map<string, HardeningRow>(
    hardeningRows.map((h) => [h.vuln_id.toUpperCase(), h])
  );

  const severityBuckets: SeverityBucketSummary[] = HP_SEVERITY_ORDER.map((code) => {
    const meta = HP_SEVERITY_META[code];
    const entries = HPVULN_REGISTRY.filter((v) => v.severity === code);
    const items = entries
      .filter((e) => uniqueByVulnId.has(e.id))
      .map((e) => {
        const sub = uniqueByVulnId.get(e.id)!;
        const hard = hardeningMap.get(e.id);
        return {
          submissionId: sub.id,
          vulnId: e.id,
          title: e.title,
          endpoint: sub.endpoint,
          category: e.category,
          cvssScore: e.cvssScore,
          cwe: e.cwe,
          owasp: e.owasp,
          weightPct: e.weightPct,
          xpReward: e.xpReward,
          hardenedStatus: hard?.status ?? "hardened",
          about: e.summary,
          impact: getOfficialImpact(e),
          remediation: e.remediation,
          triageUpgradeNote: sub.triage_upgrade_note,
          upgradedFromSeverity: sub.upgraded_from_severity ?? null,
          stepsToReproduce: sub.steps_to_reproduce ?? "",
          outputObserved: sub.output_observed ?? "",
          foundAt: new Date(sub.created_at).toISOString(),
        };
      });

    const earnedPct = Number(items.reduce((s, i) => s + i.weightPct, 0).toFixed(2));
    return {
      code,
      label: meta.label,
      shortLabel: meta.shortLabel,
      weightPct: meta.weightPct,
      earnedPct,
      foundCount: items.length,
      totalCount: entries.length,
      color: meta.color,
      badgeClass: meta.badgeClass,
      items,
    };
  });

  // Always show all 6 canonical categories cleanly
  const categoryBreakdown: CategoryBreakdownItem[] = HP_CATEGORIES.map((category) => {
    const entries = HPVULN_REGISTRY.filter((v) => v.category === category);
    const foundEntries = entries.filter((e) => uniqueByVulnId.has(e.id));
    const totalWeightPct = Number(entries.reduce((s, e) => s + e.weightPct, 0).toFixed(2));
    const earnedPct = Number(foundEntries.reduce((s, e) => s + e.weightPct, 0).toFixed(2));
    const coveragePct = totalWeightPct > 0 ? Number(((earnedPct / totalWeightPct) * 100).toFixed(1)) : 0;
    const status: CategoryBreakdownItem["status"] =
      foundEntries.length === entries.length && entries.length > 0
        ? "hardened"
        : foundEntries.length > 0
          ? "in_progress"
          : "exposed";
    return {
      category,
      found: foundEntries.length,
      total: entries.length,
      earnedPct,
      totalWeightPct,
      coveragePct,
      status,
    };
  });

  const rawEarned = severityBuckets.reduce((sum, b) => sum + b.earnedPct, 0);
  const protectionPct = Number(Math.min(100, rawEarned).toFixed(1));
  const remainingPct = Number(Math.max(0, 100 - protectionPct).toFixed(1));

  const virtualHardening = HPVULN_REGISTRY.map((entry) => {
    const isFound = uniqueByVulnId.has(entry.id);
    const h = hardeningMap.get(entry.id);
    return {
      vulnId: entry.id,
      title: entry.title,
      severity: entry.severity,
      severityLabel: HP_SEVERITY_META[entry.severity].label,
      category: entry.category,
      weightPct: entry.weightPct,
      status: (isFound ? "hardened" : "exposed") as "hardened" | "exposed",
      hardenedAt: isFound
        ? new Date(h?.hardened_at ?? uniqueByVulnId.get(entry.id)!.created_at).toISOString()
        : null,
    };
  });

  return {
    targetDomain: HPVULN_TARGET.domain,
    targetUrl: HPVULN_TARGET.url,
    sharedNotice: HPVULN_TARGET.sharedNotice,
    totalRegistryCount: HPVULN_REGISTRY.length,
    totalWeightPct: HPVULN_TOTAL_WEIGHT,
    uniqueFoundCount: uniqueByVulnId.size,
    duplicateCount,
    protectionPct,
    remainingPct,
    severityBuckets,
    categoryBreakdown,
    virtualHardening,
    motivation: getPeerMotivation(uniqueByVulnId.size, protectionPct),
  };
}
