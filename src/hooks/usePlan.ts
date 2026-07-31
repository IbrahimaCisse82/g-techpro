import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  isUnlimited, isAtLimit, isNearLimit, usageRatio, remaining,
  canCreateUser, canCreateIntervention,
} from '@/lib/planGuards';

export type SubscriptionStatus = 'actif' | 'essai' | 'impaye' | 'annule' | 'expire';
export type BillingPeriod = 'mensuel' | 'annuel';

export interface PlanUsage {
  plan_id: string;
  plan_name: string;
  max_users: number;
  max_interventions_per_month: number;
  max_storage_gb: number;
  used_users: number;
  used_interventions: number;
  price_monthly: number;
  price_yearly: number;
  subscription_status: SubscriptionStatus;
  billing_period: BillingPeriod;
  subscription_end: string | null;
  cancel_at_period_end: boolean;
  grace_period_ends_at: string | null;
}

export { isUnlimited };

export function usePlan() {
  const [plan, setPlan] = useState<PlanUsage | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const { data } = await supabase.rpc('get_my_plan');
    const row = Array.isArray(data) ? data[0] : null;
    setPlan((row as PlanUsage) || null);
    setLoading(false);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return {
    plan,
    loading,
    reload,
    interventionsLeft: plan ? remaining(plan.used_interventions, plan.max_interventions_per_month) : null,
    usersLeft: plan ? remaining(plan.used_users, plan.max_users) : null,
    interventionsRatio: plan ? usageRatio(plan.used_interventions, plan.max_interventions_per_month) : 0,
    usersRatio: plan ? usageRatio(plan.used_users, plan.max_users) : 0,
    usersNearLimit: plan ? isNearLimit(plan.used_users, plan.max_users) : false,
    interventionsNearLimit: plan ? isNearLimit(plan.used_interventions, plan.max_interventions_per_month) : false,
    usersAtLimit: plan ? isAtLimit(plan.used_users, plan.max_users) : false,
    interventionsAtLimit: plan ? isAtLimit(plan.used_interventions, plan.max_interventions_per_month) : false,
    canCreateUser: canCreateUser(plan),
    canCreateIntervention: canCreateIntervention(plan),
    isPaid: !!plan && plan.price_monthly > 0,
    isDelinquent: plan?.subscription_status === 'impaye',
    isCancelling: !!plan?.cancel_at_period_end,
  };
}
