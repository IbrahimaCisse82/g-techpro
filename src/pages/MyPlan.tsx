import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { usePlan } from '@/hooks/usePlan';
import { isUnlimited } from '@/lib/planGuards';
import { fDT } from '@/lib/formatters';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

const money = (cents: number) => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0 }) + ' €';

const Gauge: React.FC<{ label: string; used: number; max: number; ratio: number }> = ({ label, used, max, ratio }) => {
  const unlimited = isUnlimited(max);
  const pct = Math.min(100, Math.round(ratio * 100));
  const color = ratio >= 1 ? 'var(--danger)' : ratio >= 0.8 ? 'var(--warning)' : 'var(--success)';
  return (
    <div className="g-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'hsl(var(--text3))', marginBottom: 8 }}>
        <span>{label}</span>
        <strong style={{ color: 'hsl(var(--text))' }}>{unlimited ? `${used} / ∞` : `${used} / ${max}`}</strong>
      </div>
      <div style={{ height: 8, borderRadius: 99, background: 'hsl(var(--surface3))', overflow: 'hidden' }}>
        <div style={{ width: unlimited ? '4%' : pct + '%', height: '100%', borderRadius: 99, background: `hsl(${color})`, transition: 'width .4s' }} />
      </div>
      {!unlimited && <div style={{ marginTop: 6, fontSize: 11, color: `hsl(${color})`, fontWeight: 700 }}>{pct}% utilisé</div>}
    </div>
  );
};

const MyPlanPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const { plan, loading, usersRatio, interventionsRatio, usersAtLimit, interventionsAtLimit, usersNearLimit, interventionsNearLimit } = usePlan();
  const [plans, setPlans] = useState<Tables<'subscription_plans'>[]>([]);
  const [logs, setLogs] = useState<Tables<'plan_change_logs'>[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('subscription_plans').select('*').eq('is_active', true).order('price_monthly');
      setPlans(data || []);
      if (user.company_id) {
        const { data: l } = await supabase.from('plan_change_logs').select('*')
          .eq('company_id', user.company_id).order('created_at', { ascending: false }).limit(20);
        setLogs(l || []);
      }
    })();
  }, [user.company_id]);

  if (loading) return <Loader />;

  const nextPlan = plan ? plans.find(p => p.price_monthly > 0 && (p.max_users > plan.max_users || p.max_interventions_per_month > plan.max_interventions_per_month)) : plans.find(p => p.price_monthly > 0);
  const alert = usersAtLimit || interventionsAtLimit ? 'limit' : (usersNearLimit || interventionsNearLimit ? 'near' : null);
  const CT: Record<string, string> = { creation: 'Création', backfill: 'Rattachement automatique', modification: 'Changement d\'offre' };

  return (
    <div className="fade-up">
      <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px', marginBottom: 20 }}>Mon abonnement</div>

      {!plan ? (
        <div className="g-card" style={{ padding: 24, color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune offre rattachée à votre entreprise.</div>
      ) : (
        <>
          {alert && (
            <div className="g-card" style={{ padding: 14, marginBottom: 16, borderLeft: `3px solid hsl(var(--${alert === 'limit' ? 'danger' : 'warning'}))`, fontSize: 13 }}>
              {alert === 'limit'
                ? '🚫 Un quota de votre offre est atteint. Les nouvelles créations sont bloquées jusqu\'à la mise à niveau.'
                : '⚠️ Vous approchez des limites de votre offre (80% atteint). Anticipez une mise à niveau.'}
            </div>
          )}

          <div className="g-card" style={{ padding: 20, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>Offre actuelle</div>
              <div style={{ fontSize: 26, fontWeight: 800 }}>{plan.plan_name}</div>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>
                {isUnlimited(plan.max_users) ? 'Utilisateurs illimités' : `${plan.max_users} utilisateurs`} ·{' '}
                {isUnlimited(plan.max_interventions_per_month) ? 'Interventions illimitées' : `${plan.max_interventions_per_month} interventions/mois`} · {plan.max_storage_gb} Go
              </div>
            </div>
            {nextPlan && (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>Prochaine étape</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>{nextPlan.name} · {money(nextPlan.price_monthly)}/mois</div>
                <a className="btn btn-primary btn-sm" href={`mailto:contact@g-techpro.app?subject=${encodeURIComponent('Mise à niveau vers ' + nextPlan.name)}`}>
                  <Ico n="plus" size={13} /> Passer à {nextPlan.name}
                </a>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 12, marginBottom: 20 }}>
            <Gauge label="Utilisateurs" used={Number(plan.used_users)} max={plan.max_users} ratio={usersRatio} />
            <Gauge label="Interventions ce mois" used={Number(plan.used_interventions)} max={plan.max_interventions_per_month} ratio={interventionsRatio} />
          </div>

          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Offres disponibles</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12, marginBottom: 24 }}>
            {plans.map(p => (
              <div key={p.id} className="g-card" style={{ padding: 16, border: p.id === plan.plan_id ? '1px solid hsl(var(--primary))' : undefined }}>
                <div style={{ fontWeight: 800, fontSize: 16 }}>{p.name} {p.id === plan.plan_id && <span className="badge b-gray">actuelle</span>}</div>
                <div style={{ fontSize: 20, fontWeight: 800, margin: '6px 0' }}>{p.price_monthly === 0 ? 'Gratuit' : money(p.price_monthly) + '/mois'}</div>
                <ul style={{ fontSize: 12, color: 'hsl(var(--text3))', paddingLeft: 16, margin: 0 }}>
                  <li>{isUnlimited(p.max_users) ? 'Utilisateurs illimités' : `${p.max_users} utilisateurs`}</li>
                  <li>{isUnlimited(p.max_interventions_per_month) ? 'Interventions illimitées' : `${p.max_interventions_per_month} interventions/mois`}</li>
                  <li>{p.max_storage_gb} Go de stockage</li>
                </ul>
              </div>
            ))}
          </div>
        </>
      )}

      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Journal des rattachements d'offre</div>
      <div className="g-card">
        {logs.length === 0
          ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucun événement</div>
          : <div className="table-wrap"><table>
            <thead><tr>{['Date', 'Événement', 'Ancienne offre', 'Nouvelle offre', 'Acteur'].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{logs.map(l => (
              <tr key={l.id}>
                <td>{fDT(l.created_at)}</td>
                <td>{CT[l.change_type] || l.change_type}</td>
                <td>{l.previous_plan_name || '—'}</td>
                <td>{l.new_plan_name || '—'}</td>
                <td>{l.actor_email || 'Système'}</td>
              </tr>
            ))}</tbody>
          </table></div>}
      </div>
    </div>
  );
};
export default MyPlanPage;
