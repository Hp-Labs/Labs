import { getDb } from "@/lib/db";
import { recalculateUserAccess, type PlanLevel } from "./entitlements";

export interface PlanFeatureAccess {
  plan: PlanLevel;
  displayPlan: "FREE" | "PRO";
  isPro: boolean;
  expiry: number | null;
  videoPoc: boolean;
  cryptoReversing: boolean;
  fullScope: boolean; // P1-Critical, P2-High, P3-Medium (FREE gets P4-Low & P5-Info starter preview)
  officialAdvisory: boolean; // Official About, Impact, Remediation, CVSS/CWE/OWASP on confirmed findings
  pdfReport: boolean; // Printable/exportable PDF VAPT report
}

export interface TrialRecord {
  userId: string;
  plan: string;
  status: "TRIALING" | "ACTIVE" | "CANCEL_AT_PERIOD_END" | "CANCELLED" | "EXPIRED";
  trialStartedAt: number;
  trialEndsAt: number;
  cancelRequestedAt: number | null;
  gateway: string;
  gatewaySubId: string | null;
  updatedAt: number;
}

export function isProPlan(plan: PlanLevel | string | null | undefined): boolean {
  if (!plan) return false;
  return String(plan).toUpperCase() !== "FREE";
}

export function getPlanFeatureAccess(
  plan: PlanLevel,
  expiry: number | null = null
): PlanFeatureAccess {
  const pro = isProPlan(plan);
  return {
    plan,
    displayPlan: pro ? "PRO" : "FREE",
    isPro: pro,
    expiry,
    videoPoc: pro,
    cryptoReversing: pro,
    fullScope: pro,
    officialAdvisory: pro,
    pdfReport: pro,
  };
}

export function getUserPlanAccess(userId: string): PlanFeatureAccess {
  const { effectivePlan, expiry } = recalculateUserAccess(userId);
  return getPlanFeatureAccess(effectivePlan, expiry);
}

export function getUserTrialRecord(userId: string): TrialRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM subscription_trials WHERE user_id = ?")
    .get(userId) as
    | {
        user_id: string;
        plan: string;
        status: TrialRecord["status"];
        trial_started_at: number;
        trial_ends_at: number;
        cancel_requested_at: number | null;
        gateway: string;
        gateway_sub_id: string | null;
        updated_at: number;
      }
    | undefined;
  if (!row) return null;

  // Auto-mark expired trials cleanly on read
  if (
    (row.status === "TRIALING" || row.status === "CANCEL_AT_PERIOD_END") &&
    row.trial_ends_at <= Date.now()
  ) {
    const now = Date.now();
    db.prepare(
      "UPDATE subscription_trials SET status = 'EXPIRED', updated_at = ? WHERE user_id = ?"
    ).run(now, userId);
    row.status = "EXPIRED";
    row.updated_at = now;
  }

  return {
    userId: row.user_id,
    plan: row.plan,
    status: row.status,
    trialStartedAt: row.trial_started_at,
    trialEndsAt: row.trial_ends_at,
    cancelRequestedAt: row.cancel_requested_at,
    gateway: row.gateway,
    gatewaySubId: row.gateway_sub_id,
    updatedAt: row.updated_at,
  };
}

export const FREE_ALLOWED_SEVERITIES = new Set(["P4", "P5"]);
export const PRO_ONLY_SEVERITIES = new Set(["P1", "P2", "P3"]);
