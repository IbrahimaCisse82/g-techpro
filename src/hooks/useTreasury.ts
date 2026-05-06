import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface TreasuryAccount {
  id: string;
  company_id: string;
  name: string;
  type: 'caisse' | 'banque' | 'mobile_money' | 'cheque';
  account_number: string;
  bank_name: string;
  currency: string;
  initial_balance: number;
  current_balance: number;
  is_active: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface TreasuryMovement {
  id: string;
  company_id: string;
  account_id: string;
  destination_account_id: string | null;
  movement_type: 'encaissement' | 'decaissement' | 'virement';
  amount: number;
  movement_date: string;
  document_id: string | null;
  client_id: string | null;
  payment_method: string;
  reference: string;
  description: string;
  created_by: string | null;
  created_at: string;
}

export const useTreasury = () => {
  const [accounts, setAccounts] = useState<TreasuryAccount[]>([]);
  const [movements, setMovements] = useState<TreasuryMovement[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: a }, { data: m }] = await Promise.all([
      supabase.from('treasury_accounts' as any).select('*').order('created_at', { ascending: false }),
      supabase.from('treasury_movements' as any).select('*').order('movement_date', { ascending: false }).limit(500),
    ]);
    setAccounts((a as unknown as TreasuryAccount[]) || []);
    setMovements((m as unknown as TreasuryMovement[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { accounts, movements, loading, reload: load };
};