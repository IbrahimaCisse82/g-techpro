import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { usePlan } from '@/hooks/usePlan';
import { isUnlimited } from '@/lib/planGuards';
import { fD, fDT } from '@/lib/formatters';
import { money, consumeCheckoutStatus, readCheckoutIntent, clearCheckoutIntent } from '@/lib/checkout';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

const STATUS_META: Record<string, { label: string; badge: string; note?: string }> = {
  actif: { label: 'Actif', badge: 'b-green' },
  essai: { label: 'Période d\u2019essai', badge: 'b-blue' },
  impaye: { label: 'Paiement en échec', badge: 'b-red', note: 'Régularisez avant la fin de la période de grâce pour conserver vos quotas.' },
  annule: { label: 'Résilié', badge: 'b-yellow', note: 'L\u2019accès reste actif jusqu\u2019à la fin de la période payée, puis bascule sur l\u2019offre Gratuit.' },
  expire: { label: 'Expiré', badge: 'b-gray', note: 'Votre entreprise est revenue à l\u2019offre Gratuit.' },
};

const TX_STATUS: Record<string, { label: string; badge: string }> = {
  reussi: { label: 'Réussi', badge: 'b-green' },
  en_attente: { label: 'En attente', badge: 'b-yellow' },
  echoue: { label: 'Échoué', badge: 'b-red' },
  annule: { label: 'Annulé', badge: 'b-gray' },
  rembourse: { label: 'Remboursé', badge: 'b-gray' },
};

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

const MyPlanPage: React.FC<{ user: AppUser; onUpgrade?: () => void }> = ({ user, onUpgrade }) => {
  const { plan, loading, reload, usersRatio, interventionsRatio, usersAtLimit, interventionsAtLimit, usersNearLimit, interventionsNearLimit } = usePlan();
  const [plans, setPlans] = useState<Tables<'subscription_plans'>[]>([]);
  const [logs, setLogs] = useState<Tables<'plan_change_logs'>[]>([]);
  const [txs, setTxs] = useState<Tables<'payment_transactions'>[]>([]);

  // Retour depuis le checkout du prestataire de paiement
  useEffect(() => {
    const status = consumeCheckoutStatus();
    if (!status) return;
    const intent = readCheckoutIntent();
    const suffix = intent ? ` — ${intent.planName} (${intent.period})` : '';
    if (status === 'success') { toast.success('Paiement confirmé' + suffix); clearCheckoutIntent(); reload(); }
    else if (status === 'cancelled') { toast.info('Paiement annulé' + suffix); clearCheckoutIntent(); }
    else { toast.error('Le paiement a échoué' + suffix); }
  }, [reload]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('subscription_plans').select('*').eq('is_active', true).order('price_monthly');
      setPlans(data || []);
      if (user.company_id) {
        const { data: l } = await supabase.from('plan_change_logs').select('*')
          .eq('company_id', user.company_id).order('created_at', { ascending: false }).limit(20);
        setLogs(l || []);
        const { data: t } = await supabase.from('payment_transactions').select('*')
          .eq('company_id', user.company_id).order('created_at', { ascending: false }).limit(20);
        setTxs(t || []);
      }
    })();
  }, [user.company_id]);

  if (loading) return <Loader />;

  const nextPlan = plan ? plans.find(p => p.price_monthly > 0 && (p.max_users > plan.max_users || p.max_interventions_per_month > plan.max_interventions_per_month)) : plans.find(p => p.price_monthly > 0);
  const alert = usersAtLimit || interventionsAtLimit ? 'limit' : (usersNearLimit || interventionsNearLimit ? 'near' : null);
  const CT: Record<string, string> = { creation: 'Création', backfill: 'Rattachement automatique', modification: 'Changement d\'offre' };
  const status = plan ? (STATUS_META[plan.subscription_status] || STATUS_META.actif) : null;
  const lastLog = logs[0] || null;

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

          {status?.note && (
            <div className="g-card" style={{ padding: 14, marginBottom: 16, borderLeft: '3px solid hsl(var(--warning))', fontSize: 13 }}>
              {status.note}
              {plan.grace_period_ends_at && plan.subscription_status === 'impaye' && (
                <> Période de grâce jusqu'au <strong>{fDT(plan.grace_period_ends_at)}</strong>.</>
              )}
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
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginBottom: 4 }}>
                Statut {status && <span className={`badge ${status.badge}`}>{status.label}</span>}
              </div>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginBottom: 8 }}>
                {plan.subscription_end
                  ? `Facturation ${plan.billing_period} · ${plan.cancel_at_period_end ? 'fin d\u2019accès le' : 'renouvellement le'} ${fD(plan.subscription_end)}`
                  : `Facturation ${plan.billing_period}`}
              </div>
              {nextPlan && <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Prochaine étape : {nextPlan.name} · {money(nextPlan.price_monthly)}/mois</div>}
              <button className="btn btn-primary btn-sm" onClick={() => onUpgrade?.()}>
                <Ico n="plus" size={13} /> Mettre à niveau
              </button>
            </div>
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

      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Historique des paiements</div>
      <div className="g-card" style={{ marginBottom: 24 }}>
        {txs.length === 0
          ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucun paiement enregistré</div>
          : <div className="table-wrap"><table>
            <thead><tr>{['Date', 'Transaction', 'Offre', 'Période couverte', 'Montant', 'Statut'].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{txs.map(t => {
              const st = TX_STATUS[t.status] || { label: t.status, badge: 'b-gray' };
              return (
                <tr key={t.id}>
                  <td style={{ fontSize: 12 }}>{fDT(t.paid_at || t.created_at)}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{t.provider_transaction_id || '—'}</td>
                  <td style={{ fontSize: 12 }}>{plans.find(p => p.id === t.plan_id)?.name || '—'}</td>
                  <td style={{ fontSize: 12 }}>
                    {t.period_start || t.period_end ? `${fD(t.period_start)} → ${fD(t.period_end)}` : '—'}
                    <span style={{ color: 'hsl(var(--text3))' }}> ({t.billing_period})</span>
                  </td>
                  <td style={{ fontSize: 12 }}>{money(t.amount)} {t.currency}</td>
                  <td>
                    <span className={`badge ${st.badge}`}>{st.label}</span>
                    {t.failure_reason && <div style={{ fontSize: 11, color: 'hsl(var(--destructive))' }}>{t.failure_reason}</div>}
                  </td>
                </tr>
              );
            })}</tbody>
          </table></div>}
      </div>

      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Journal des rattachements d'offre</div>
      {lastLog && (
        <div className="g-card" style={{ padding: 14, marginBottom: 10, fontSize: 13 }}>
          <span style={{ color: 'hsl(var(--text3))' }}>Dernier événement : </span>
          <strong>{CT[lastLog.change_type] || lastLog.change_type}</strong>
          {lastLog.previous_plan_name && <> — {lastLog.previous_plan_name} → </>}
          {!lastLog.previous_plan_name && <> — </>}
          <strong>{lastLog.new_plan_name || '—'}</strong>
          <span style={{ color: 'hsl(var(--text3))' }}> · {fDT(lastLog.created_at)} · {lastLog.actor_email || 'Système'}</span>
        </div>
      )}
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
