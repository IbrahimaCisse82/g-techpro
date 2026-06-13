import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface ExpenseCategory {
  id: string; company_id: string; name: string; color: string; icon: string; is_active: boolean;
}
export interface Supplier {
  id: string; company_id: string; name: string; contact_name: string | null; email: string | null;
  phone: string | null; address: string | null; siret: string | null; iban: string | null; notes: string | null; is_active: boolean;
}
export interface Expense {
  id: string; company_id: string;
  category_id: string | null; supplier_id: string | null; treasury_account_id: string | null;
  number: string | null; title: string; description: string | null;
  expense_date: string; due_date: string | null; paid_date: string | null;
  amount_ht: number; tax_rate: number; tax_amount: number; amount_ttc: number;
  status: 'brouillon' | 'a_payer' | 'paye' | 'rejete';
  payment_method: string | null; receipt_url: string | null;
  recurrence: 'aucune' | 'mensuelle' | 'trimestrielle' | 'annuelle';
  recurrence_next_date: string | null; parent_expense_id: string | null;
  intervention_id: string | null; created_by: string | null;
  ocr_raw: unknown; created_at: string; updated_at: string;
}

export const useExpenses = () => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: e }, { data: c }, { data: s }] = await Promise.all([
      supabase.from('expenses' as never).select('*').order('expense_date', { ascending: false }).limit(500),
      supabase.from('expense_categories' as never).select('*').order('name'),
      supabase.from('suppliers' as never).select('*').order('name'),
    ]);
    setExpenses((e as unknown as Expense[]) || []);
    setCategories((c as unknown as ExpenseCategory[]) || []);
    setSuppliers((s as unknown as Supplier[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { expenses, categories, suppliers, loading, reload: load };
};