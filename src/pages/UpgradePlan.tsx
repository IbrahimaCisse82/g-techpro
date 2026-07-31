import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { usePlan } from '@/hooks/usePlan';
import { isUnlimited } from '@/lib/planGuards';
import {
  type BillingPeriod, planPrice, yearlySavingPct, money,
  saveCheckoutIntent, checkoutReturnUrl,
} from '@/lib/checkout';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser; onDone?: () => void }

const FEATURES: { label: string; get: (p: Tables<'subscription_plans'>) => string }[] = [
  { label: 'Utilisateurs', get: p => isUnlimited(p.max_users) ? 'Illimités' : `${p.max_users}` },
  { label: 'Interventions / mois', get: p => isUnlimited(p.max_interventions_per_month) ? 'Illimitées' : `${p.max_interventions_per_month}` },
  { label: 'Stockage', get: p => `${p.max_storage_gb} Go` },
];

const UpgradePlan: React.FC<Props> = ({ user, onDone }) => {
  const { plan, loading: planLoading, reload } = usePlan();
  const [plans, setPlans] = useState<Tables<'subscription_plans'>[]>([]);
  const [period, setPeriod] = useState<BillingPeriod>('mensuel');
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('subscription_plans').select('*').eq('is_active', true).order('price_monthly');
      setPlans(data || []);
      setLoading(false);
    })();
  }, []);

  useEffect(() => { if (plan?.billing_period) setPeriod(plan.billing_period); }, [plan?.billing_period]);

  const paid = useMemo(() => plans.filter(p => p.price_monthly > 0), [plans]);

  const upgrade = async (target: Tables<'subscription_plans'>) => {
    setBusy(target.id);
    saveCheckoutIntent({
      planId: target.id,
      planName: target.name,
      period,
      amount: planPrice(target, period),
      companyId: user.company_id,
      createdAt: new Date().toISOString(),
    });
    // Le prestataire de paiement n'est pas encore activé : on prépare la redirection
    // (intention mémorisée + URL de retour) et on informe l'utilisateur.
    toast.info(`Redirection checkout préparée : ${target.name} (${period}) — ${money(planPrice(target, period))}`);
    console.info('[checkout] retour attendu sur', checkoutReturnUrl('success'));
    await reload();
    setBusy(null);
    onDone?.();
  };

  if (loading || planLoading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Choisir une offre</div>
        <div style={{ fontSize: 13, color: 'hsl(var(--text2))', marginTop: 4 }}>
          Comparez les offres et passez à la vitesse supérieure. Offre actuelle : <strong>{plan?.plan_name || '—'}</strong>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 18, alignItems: 'center' }}>
        {(['mensuel', 'annuel'] as const).map(p => (
          <button key={p} className={`filter-btn${period === p ? ' active' : ''}`} onClick={() => setPeriod(p)}>
            {p === 'mensuel' ? 'Mensuel' : 'Annuel'}
          </button>
        ))}
        {period === 'annuel' && <span className="badge b-green">Jusqu'à 2 mois offerts</span>}
      </div>

      {paid.length === 0 ? (
        <div className="g-card" style={{ padding: 24, fontSize: 13, color: 'hsl(var(--text3))' }}>
          Aucune offre payante n'est disponible pour le moment.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit,minmax(260px,1fr))`, gap: 14, marginBottom: 24 }}>
          {paid.map((p, i) => {
            const current = p.id === plan?.plan_id;
            const highlight = i === paid.length - 1;
            const price = planPrice(p, period);
            const saving = yearlySavingPct(p);
            return (
              <div key={p.id} className="g-card" style={{ padding: 20, border: current ? '1px solid hsl(var(--primary))' : highlight ? '1px solid hsl(var(--success))' : undefined, position: 'relative' }}>
                {highlight && !current && (
                  <span className="badge b-green" style={{ position: 'absolute', top: 14, right: 14 }}>Recommandé</span>
                )}
                <div style={{ fontWeight: 800, fontSize: 18 }}>{p.name}</div>
                <div style={{ fontSize: 28, fontWeight: 800, margin: '8px 0 2px' }}>
                  {money(price)}
                  <span style={{ fontSize: 13, fontWeight: 500, color: 'hsl(var(--text3))' }}>
                    {period === 'annuel' ? ' /an' : ' /mois'}
                  </span>
                </div>
                {period === 'annuel' && saving > 0 && (
                  <div style={{ fontSize: 11, color: 'hsl(var(--success))', fontWeight: 700 }}>−{saving}% vs mensuel</div>
                )}
                <div style={{ margin: '14px 0', display: 'grid', gap: 8 }}>
                  {FEATURES.map(f => (
                    <div key={f.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ color: 'hsl(var(--text3))' }}>{f.label}</span>
                      <strong>{f.get(p)}</strong>
                    </div>
                  ))}
                </div>
                <button
                  className={`btn ${current ? 'btn-ghost' : 'btn-primary'}`}
                  style={{ width: '100%' }}
                  disabled={current || busy === p.id}
                  onClick={() => upgrade(p)}
                >
                  {current ? 'Offre actuelle' : busy === p.id ? 'Préparation…' : <><Ico n="plus" size={13} /> Mettre à niveau</>}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Comparatif détaillé</div>
      <div className="g-card">
        <div className="table-wrap"><table>
          <thead><tr><th>Caractéristique</th>{plans.map(p => <th key={p.id}>{p.name}</th>)}</tr></thead>
          <tbody>
            <tr>
              <td style={{ color: 'hsl(var(--text3))' }}>Prix {period}</td>
              {plans.map(p => <td key={p.id}><strong>{planPrice(p, period) === 0 ? 'Gratuit' : money(planPrice(p, period))}</strong></td>)}
            </tr>
            {FEATURES.map(f => (
              <tr key={f.label}>
                <td style={{ color: 'hsl(var(--text3))' }}>{f.label}</td>
                {plans.map(p => <td key={p.id}>{f.get(p)}</td>)}
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  );
};

export default UpgradePlan;
