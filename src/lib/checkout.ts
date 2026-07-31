import type { Tables } from '@/integrations/supabase/types';

export type BillingPeriod = 'mensuel' | 'annuel';

export interface CheckoutIntent {
  planId: string;
  planName: string;
  period: BillingPeriod;
  amount: number;
  companyId: string | null;
  createdAt: string;
}

const KEY = 'gtp.checkout.intent';

/** Prix (en centimes) d'une offre pour la périodicité choisie. */
export const planPrice = (plan: Pick<Tables<'subscription_plans'>, 'price_monthly' | 'price_yearly'>, period: BillingPeriod) =>
  period === 'annuel' ? plan.price_yearly : plan.price_monthly;

/** Économie annuelle en % par rapport à 12 mensualités. */
export const yearlySavingPct = (plan: Pick<Tables<'subscription_plans'>, 'price_monthly' | 'price_yearly'>) => {
  const full = plan.price_monthly * 12;
  if (!full || !plan.price_yearly || plan.price_yearly >= full) return 0;
  return Math.round(((full - plan.price_yearly) / full) * 100);
};

export const saveCheckoutIntent = (intent: CheckoutIntent) => {
  try { sessionStorage.setItem(KEY, JSON.stringify(intent)); } catch { /* ignore */ }
};

export const readCheckoutIntent = (): CheckoutIntent | null => {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CheckoutIntent) : null;
  } catch { return null; }
};

export const clearCheckoutIntent = () => {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
};

/** URL de retour utilisée par le prestataire de paiement une fois le règlement terminé. */
export const checkoutReturnUrl = (status: 'success' | 'cancelled' = 'success') =>
  `${window.location.origin}/?checkout=${status}`;

export type CheckoutStatus = 'success' | 'cancelled' | 'failed' | null;

/** Lit puis nettoie le statut de paiement présent dans l'URL de retour. */
export const consumeCheckoutStatus = (): CheckoutStatus => {
  const p = new URLSearchParams(window.location.search).get('checkout');
  if (!p) return null;
  const url = new URL(window.location.href);
  url.searchParams.delete('checkout');
  window.history.replaceState({}, '', url.toString());
  return p === 'success' || p === 'cancelled' || p === 'failed' ? p : null;
};

export const money = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';
