/** Logique de contrôle d'accès basé sur l'offre (quotas SaaS). */

export const UNLIMITED = 999999;

export interface PlanQuota {
  max_users: number;
  max_interventions_per_month: number;
  used_users: number | string;
  used_interventions: number | string;
}

export const isUnlimited = (n: number | null | undefined) => n == null || n >= UNLIMITED;

/** Ratio d'utilisation (0 → 1+). Retourne 0 pour un quota illimité. */
export function usageRatio(used: number | string, max: number | null | undefined): number {
  if (isUnlimited(max) || !max || max <= 0) return 0;
  return Number(used) / max;
}

/** Seuil d'alerte : 80% du quota. */
export const WARN_THRESHOLD = 0.8;

export const isNearLimit = (used: number | string, max: number | null | undefined) => {
  if (isUnlimited(max)) return false;
  const r = usageRatio(used, max);
  return r >= WARN_THRESHOLD && r < 1;
};

export const isAtLimit = (used: number | string, max: number | null | undefined) => {
  if (isUnlimited(max)) return false;
  return usageRatio(used, max) >= 1;
};

export const remaining = (used: number | string, max: number | null | undefined) =>
  isUnlimited(max) ? null : Math.max(0, (max as number) - Number(used));

export function canCreateUser(plan: PlanQuota | null): boolean {
  if (!plan) return true;
  return !isAtLimit(plan.used_users, plan.max_users);
}

export function canCreateIntervention(plan: PlanQuota | null): boolean {
  if (!plan) return true;
  return !isAtLimit(plan.used_interventions, plan.max_interventions_per_month);
}

export const QUOTA_USER_MSG = "Quota utilisateurs atteint pour votre offre. Passez à une offre supérieure.";
export const QUOTA_INTERVENTION_MSG = "Quota mensuel d'interventions atteint. Passez à une offre supérieure.";
