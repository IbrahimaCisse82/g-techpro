import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC, fD, fDT } from '@/lib/formatters';
import { toast } from '@/lib/toast';

interface Props { user: AppUser }

interface CompanyRow {
  id: string;
  name: string;
  status: string;
  subscription_status: string;
  billing_period: string;
  subscription_end: string | null;
  grace_period_ends_at: string | null;
  cancel_at_period_end: boolean;
  plan_id: string | null;
}

interface PlanRow { id: string; name: string; price_monthly: number; price_yearly: number }
interface CronRow { id: string; job_name: string; status: string; started_at: string; error_message: string | null }
interface CountByCompany { company_id: string }

const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
};

const Backoffice: React.FC<Props> = ({ user }) => {
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [profiles, setProfiles] = useState<CountByCompany[]>([]);
  const [interventions, setInterventions] = useState<CountByCompany[]>([]);
  const [crons, setCrons] = useState<CronRow[]>([]);
  const [invoicedMonth, setInvoicedMonth] = useState(0);
  const [quotaAlerts, setQuotaAlerts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [manage, setManage] = useState<CompanyRow | null>(null);
  const [mPlan, setMPlan] = useState('');
  const [mPeriod, setMPeriod] = useState<'mensuel' | 'annuel'>('mensuel');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const since = monthStart();
    const [co, pl, pr, iv, cr, doc, qa] = await Promise.all([
      supabase.from('companies').select('id, name, status, subscription_status, billing_period, subscription_end, grace_period_ends_at, cancel_at_period_end, plan_id').order('name'),
      supabase.from('subscription_plans').select('id, name, price_monthly, price_yearly'),
      supabase.from('profiles').select('company_id'),
      supabase.from('interventions').select('company_id').gte('created_at', since),
      supabase.from('cron_run_logs').select('id, job_name, status, started_at, error_message').order('started_at', { ascending: false }).limit(20),
      supabase.from('documents').select('total').eq('type', 'facture').gte('issue_date', since.slice(0, 10)).is('deleted_at', null),
      supabase.from('notifications').select('id').eq('type', 'quota').gte('created_at', since),
    ]);
    setCompanies((co.data || []) as CompanyRow[]);
    setPlans((pl.data || []) as PlanRow[]);
    setProfiles((pr.data || []) as CountByCompany[]);
    setInterventions((iv.data || []) as CountByCompany[]);
    setCrons((cr.data || []) as CronRow[]);
    setInvoicedMonth(((doc.data || []) as { total: number }[]).reduce((s, d) => s + (d.total || 0), 0));
    setQuotaAlerts((qa.data || []).length);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const planById = useMemo(() => new Map(plans.map(p => [p.id, p])), [plans]);

  const mrr = useMemo(() => companies.reduce((sum, c) => {
    if (c.subscription_status !== 'actif') return sum;
    const p = c.plan_id ? planById.get(c.plan_id) : undefined;
    if (!p) return sum;
    return sum + (c.billing_period === 'annuel' ? Math.round(p.price_yearly / 12) : p.price_monthly);
  }, 0), [companies, planById]);

  const usersByCompany = useMemo(() => {
    const m = new Map<string, number>();
    profiles.forEach(p => { if (p.company_id) m.set(p.company_id, (m.get(p.company_id) || 0) + 1); });
    return m;
  }, [profiles]);

  const intervByCompany = useMemo(() => {
    const m = new Map<string, number>();
    interventions.forEach(i => { if (i.company_id) m.set(i.company_id, (m.get(i.company_id) || 0) + 1); });
    return m;
  }, [interventions]);

  const atRisk = companies.filter(c =>
    c.subscription_status === 'impaye' ||
    c.cancel_at_period_end ||
    (c.subscription_end && new Date(c.subscription_end).getTime() < Date.now() + 15 * 86400000));

  const cronFailures = crons.filter(c => c.status === 'failure').length;

  const openManage = (c: CompanyRow) => {
    setManage(c);
    setMPlan(c.plan_id || '');
    setMPeriod(c.billing_period === 'annuel' ? 'annuel' : 'mensuel');
  };

  const applyEvent = async (event: 'paiement' | 'renouvellement' | 'annulation' | 'echec_paiement' | 'retrogradation') => {
    if (!manage) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_apply_subscription_event', {
      _company_id: manage.id,
      _event: event,
      _plan_id: mPlan || null,
      _period: mPeriod,
      _period_end: null,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Abonnement mis à jour');
    setManage(null);
    load();
  };

  const savePlan = async () => {
    if (!manage || !mPlan) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_company_plan', { _company_id: manage.id, _plan_id: mPlan });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Offre modifiée');
    load();
  };

  const runExpiries = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('admin_run_subscription_expiries');
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${data ?? 0} abonnement(s) traité(s)`);
    load();
  };

  const exportCsv = () => {
    const rows = [['Entreprise', 'Offre', 'Abonnement', 'Periode', 'Fin', 'Utilisateurs', 'Interventions_mois']];
    companies.forEach(c => rows.push([
      c.name,
      (c.plan_id && planById.get(c.plan_id)?.name) || '',
      c.subscription_status,
      c.billing_period,
      c.subscription_end || '',
      String(usersByCompany.get(c.id) || 0),
      String(intervByCompany.get(c.id) || 0),
    ]));
    const csv = rows.map(r => r.map(v => `"${v.replace(/"/g, '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `backoffice-usage-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = companies.filter(c => c.name.toLowerCase().includes(q.trim().toLowerCase()));

  if (user.role !== 'super_admin') {
    return <div className="g-card" style={{ padding: 24 }}>Accès réservé au super administrateur.</div>;
  }

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700 }}>🏛️ Backoffice global</h1>
          <div style={{ color: 'hsl(var(--text2))', fontSize: 13, marginTop: 4 }}>
            Pilotage consolidé de toutes les entreprises de la plateforme
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={exportCsv}>⬇️ Export CSV</button>
          <button className="btn btn-ghost" disabled={busy} onClick={runExpiries}>⏱️ Traiter les échéances</button>
          <button className="btn btn-ghost" onClick={load}>🔄 Actualiser</button>
        </div>
      </div>

      {loading ? (
        <div className="g-card" style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))' }}>Chargement…</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 18 }}>
            <div className="metric-card"><div className="metric-label">Entreprises</div><div className="metric-value">{companies.length}</div></div>
            <div className="metric-card"><div className="metric-label">Abonnements actifs</div><div className="metric-value" style={{ color: 'hsl(var(--success))' }}>{companies.filter(c => c.subscription_status === 'actif').length}</div></div>
            <div className="metric-card"><div className="metric-label">MRR estimé</div><div className="metric-value">{fC(mrr / 100)}</div></div>
            <div className="metric-card"><div className="metric-label">Utilisateurs</div><div className="metric-value">{profiles.length}</div></div>
            <div className="metric-card"><div className="metric-label">Interventions (mois)</div><div className="metric-value">{interventions.length}</div></div>
            <div className="metric-card"><div className="metric-label">Facturé (mois)</div><div className="metric-value">{fC(invoicedMonth / 100)}</div></div>
            <div className="metric-card"><div className="metric-label">Alertes quota (mois)</div><div className="metric-value" style={{ color: quotaAlerts ? 'hsl(var(--warning))' : undefined }}>{quotaAlerts}</div></div>
            <div className="metric-card"><div className="metric-label">Jobs en échec</div><div className="metric-value" style={{ color: cronFailures ? 'hsl(var(--destructive))' : undefined }}>{cronFailures}</div></div>
          </div>

          <div className="g-card" style={{ marginBottom: 18 }}>
            <div style={{ padding: '14px 16px', fontWeight: 600, fontSize: 14 }}>⚠️ Comptes à surveiller ({atRisk.length})</div>
            {atRisk.length === 0 ? (
              <div style={{ padding: '0 16px 18px', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucun risque de churn ou d’impayé détecté.</div>
            ) : (
              <div className="table-wrap"><table>
                <thead><tr>{['Entreprise', 'Statut', 'Offre', 'Fin de période', 'Grâce'].map(c => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{atRisk.map(c => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600, fontSize: 13 }}>{c.name}</td>
                    <td><span className={`badge ${c.subscription_status === 'impaye' ? 'b-red' : c.cancel_at_period_end ? 'b-yellow' : 'b-gray'}`}>
                      {c.subscription_status === 'impaye' ? 'Impayé' : c.cancel_at_period_end ? 'Résiliation planifiée' : 'Échéance proche'}
                    </span></td>
                    <td style={{ fontSize: 12 }}>{(c.plan_id && planById.get(c.plan_id)?.name) || '—'}</td>
                    <td style={{ fontSize: 12 }}>{fD(c.subscription_end)}</td>
                    <td style={{ fontSize: 12 }}>{fDT(c.grace_period_ends_at)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>

          <div className="g-card" style={{ marginBottom: 18 }}>
            <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span style={{ fontWeight: 600, fontSize: 14 }}>📈 Usage par entreprise ({filtered.length})</span>
              <input className="form-input" placeholder="Rechercher une entreprise…" value={q} onChange={e => setQ(e.target.value)}
                style={{ height: 32, fontSize: 13, width: 240 }} />
            </div>
            <div className="table-wrap"><table>
              <thead><tr>{['Entreprise', 'Offre', 'Abonnement', 'Utilisateurs', 'Interventions (mois)', 'Actions'].map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{filtered.map(c => (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600, fontSize: 13 }}>{c.name}</td>
                  <td style={{ fontSize: 12 }}>{(c.plan_id && planById.get(c.plan_id)?.name) || '—'}</td>
                  <td><span className={`badge ${c.subscription_status === 'actif' ? 'b-green' : c.subscription_status === 'impaye' ? 'b-red' : 'b-gray'}`}>{c.subscription_status}</span></td>
                  <td style={{ fontSize: 13 }}>{usersByCompany.get(c.id) || 0}</td>
                  <td style={{ fontSize: 13 }}>{intervByCompany.get(c.id) || 0}</td>
                  <td><button className="btn btn-ghost" style={{ height: 28, fontSize: 12 }} onClick={() => openManage(c)}>⚙️ Gérer</button></td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>

          <div className="g-card">
            <div style={{ padding: '14px 16px', fontWeight: 600, fontSize: 14 }}>🛠️ Dernières exécutions automatiques</div>
            {crons.length === 0 ? (
              <div style={{ padding: '0 16px 18px', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune exécution enregistrée.</div>
            ) : (
              <div className="table-wrap"><table>
                <thead><tr>{['Job', 'Statut', 'Démarré', 'Erreur'].map(c => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{crons.map(c => (
                  <tr key={c.id}>
                    <td style={{ fontSize: 13 }}>{c.job_name}</td>
                    <td><span className={`badge ${c.status === 'failure' ? 'b-red' : 'b-green'}`}>{c.status}</span></td>
                    <td style={{ fontSize: 12 }}>{fDT(c.started_at)}</td>
                    <td style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>{c.error_message || '—'}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </>
      )}

      {manage && (
        <div className="modal-overlay" onClick={() => setManage(null)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>⚙️ {manage.name}</h3>
              <button className="icon-btn" onClick={() => setManage(null)}>✕</button>
            </div>
            <div style={{ padding: 16, display: 'grid', gap: 12 }}>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>
                Statut : <b>{manage.subscription_status}</b> · Fin : {fD(manage.subscription_end)}
                {manage.cancel_at_period_end ? ' · Résiliation planifiée' : ''}
              </div>
              <label style={{ fontSize: 12 }}>Offre
                <select className="form-select" value={mPlan} onChange={e => setMPlan(e.target.value)}>
                  <option value="">— Choisir —</option>
                  {plans.map(p => <option key={p.id} value={p.id}>{p.name} ({fC(p.price_monthly / 100)}/mois)</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Périodicité
                <select className="form-select" value={mPeriod} onChange={e => setMPeriod(e.target.value as 'mensuel' | 'annuel')}>
                  <option value="mensuel">Mensuel</option>
                  <option value="annuel">Annuel</option>
                </select>
              </label>
              <button className="btn btn-ghost" disabled={busy || !mPlan} onClick={savePlan}>💾 Enregistrer l’offre</button>
              <div style={{ borderTop: '1px solid hsl(var(--border))', paddingTop: 12, display: 'grid', gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600 }}>Évènements d’abonnement</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button className="btn btn-primary" disabled={busy} onClick={() => applyEvent('paiement')}>✅ Paiement</button>
                  <button className="btn btn-ghost" disabled={busy} onClick={() => applyEvent('renouvellement')}>🔁 Renouvellement</button>
                  <button className="btn btn-ghost" disabled={busy} onClick={() => applyEvent('echec_paiement')}>❌ Échec paiement</button>
                  <button className="btn btn-ghost" disabled={busy} onClick={() => applyEvent('annulation')}>⚠️ Annulation</button>
                  <button className="btn btn-ghost" disabled={busy} onClick={() => applyEvent('retrogradation')}>⬇️ Retour Gratuit</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Backoffice;