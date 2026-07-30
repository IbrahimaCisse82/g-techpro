import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface PlanUsage {
  plan_id: string;
  plan_name: string;
  max_users: number;
  max_interventions_per_month: number;
  max_storage_gb: number;
  used_users: number;
  used_interventions: number;
}

const UNLIMITED = 999999;

export const isUnlimited = (n: number | null | undefined) => n == null || n >= UNLIMITED;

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

  const interventionsLeft = plan && !isUnlimited(plan.max_interventions_per_month)
    ? Math.max(0, plan.max_interventions_per_month - Number(plan.used_interventions))
    : null;
  const usersLeft = plan && !isUnlimited(plan.max_users)
    ? Math.max(0, plan.max_users - Number(plan.used_users))
    : null;

  return { plan, loading, reload, interventionsLeft, usersLeft };
}
