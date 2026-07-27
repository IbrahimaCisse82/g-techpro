import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

interface Plan {
  id: string;
  name: string;
  max_users: number | null;
  max_interventions_per_month: number | null;
  max_storage_gb: number | null;
  price_monthly: number;
  price_yearly: number;
  is_active: boolean;
}

interface Company {
  id: string;
  name: string;
  status: string | null;
  plan_id: string | null;
  subscription_start: string | null;
  subscription_end: string | null;
}

const blankPlan = () => ({
  name: '',
  max_users: 5,
  max_interventions_per_month: 100,
  max_storage_gb: 5,
  is_active: true,
});

const SubscriptionsPage: React.FC<Props> = ({ user }) => {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [usage, setUsage] = useState<Record<string, { users: number; interventions: number }>>({});
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [form, setForm] = useState(blankPlan());

  const isSuper = user.role === 'super_admin';

  const load = async () => {
    setLoading(true);
    const [planRes, compRes, profRes, intRes] = await Promise.all([
      supabase.from('subscription_plans').select('*').order('max_users'),
      supabase.from('companies').select('id, name, status, plan_id, subscription_start, subscription_end').order('name'),
      supabase.from('profiles').select('company_id'),
      supabase.from('interventions').select('company_id').gte('created_at', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
    ]);
    if (planRes.error) toast.error(planRes.error.message);
    setPlans((planRes.data || []) as Plan[]);
    setCompanies((compRes.data || []) as Company[]);

    const u: Record<string, { users: number; interventions: number }> = {};
    for (const p of profRes.data || []) {
      if (!p.company_id) continue;
      u[p.company_id] = u[p.company_id] || { users: 0, interventions: 0 };
      u[p.company_id].users++;
    }
    for (const i of intRes.data || []) {
      if (!i.company_id) continue;
      u[i.company_id] = u[i.company_id] || { users: 0, interventions: 0 };
      u[i.company_id].interventions++;
    }
    setUsage(u);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const planById = useMemo(() => Object.fromEntries(plans.map(p => [p.id, p])), [plans]);
  const stats = useMemo(() => ({
    plans: plans.filter(p => p.is_active).length,
    companies: companies.length,
    assigned: companies.filter(c => c.plan_id).length,
    unassigned: companies.filter(c => !c.plan_id).length,
  }), [plans, companies]);

  const openCreate = () => { setEditing(null); setForm(blankPlan()); setModal(true); };
  const openEdit = (p: Plan) => {
    setEditing(p);
    setForm({
      name: p.name,
      max_users: p.max_users ?? 0,
      max_interventions_per_month: p.max_interventions_per_month ?? 0,
      max_storage_gb: p.max_storage_gb ?? 0,
      is_active: p.is_active,
    });
    setModal(true);
  };

  const savePlan = async () => {
    if (!form.name.trim()) { toast.error('Nom requis'); return; }
    // Phase gratuite : les prix restent à 0
    const payload = { ...form, name: form.name.trim(), price_monthly: 0, price_yearly: 0 };
    const { error } = editing
      ? await supabase.from('subscription_plans').update(payload).eq('id', editing.id)
      : await supabase.from('subscription_plans').insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success(editing ? 'Offre mise à jour' : 'Offre créée');
    setModal(false); load();
  };

  const toggleActive = async (p: Plan) => {
    const { error } = await supabase.from('subscription_plans').update({ is_active: !p.is_active }).eq('id', p.id);
    if (error) { toast.error(error.message); return; }
    load();
  };

  const assignPlan = async (c: Company, planId: string) => {
    const { error } = await supabase.from('companies').update({
      plan_id: planId || null,
      subscription_start: planId ? (c.subscription_start || new Date().toISOString().slice(0, 10)) : null,
    }).eq('id', c.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Abonnement mis à jour');
    load();
  };

  const setEnd = async (c: Company, date: string) => {
    const { error } = await supabase.from('companies').update({ subscription_end: date || null }).eq('id', c.id);
    if (error) { toast.error(error.message); return; }
    load();
  };

  const quota = (n: number | null | undefined) => (n == null || n >= 999999 ? '∞' : String(n));

  if (loading) return <Loader />;

  if (!isSuper) {
    return (
      <div className="page-container">
        <div className="card" style={{ padding: 24 }}>Accès réservé au super administrateur.</div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Abonnements</h1>
          <p className="page-subtitle">Offres, quotas et rattachement des entreprises</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}><Ico n="plus" /> Nouvelle offre</button>
      </div>

      <div className="card" style={{ padding: 14, marginBottom: 16, borderLeft: '3px solid hsl(var(--success))' }}>
        <strong style={{ color: 'hsl(var(--success))' }}>Phase gratuite active</strong> — aucune facturation n'est appliquée.
        Les offres servent uniquement à définir les quotas (utilisateurs, interventions, stockage). Les prix sont forcés à 0.
      </div>

      <div className="stats-grid">
        <div className="stat-card"><div className="stat-label">Offres actives</div><div className="stat-value">{stats.plans}</div></div>
        <div className="stat-card"><div className="stat-label">Entreprises</div><div className="stat-value">{stats.companies}</div></div>
        <div className="stat-card"><div className="stat-label">Avec offre</div><div className="stat-value" style={{ color: 'hsl(var(--success))' }}>{stats.assigned}</div></div>
        <div className="stat-card"><div className="stat-label">Sans offre</div><div className="stat-value" style={{ color: 'hsl(var(--warning))' }}>{stats.unassigned}</div></div>
      </div>

      <h2 style={{ margin: '24px 0 12px', fontSize: 18 }}>Offres</h2>
      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Offre</th><th>Tarif</th><th>Utilisateurs</th><th>Interventions / mois</th>
              <th>Stockage</th><th>Entreprises</th><th>Statut</th><th></th>
            </tr>
          </thead>
          <tbody>
            {plans.length === 0 && <tr><td colSpan={8} style={{ textAlign: 'center', padding: 24, color: 'hsl(var(--text3))' }}>Aucune offre</td></tr>}
            {plans.map(p => (
              <tr key={p.id}>
                <td style={{ fontWeight: 700 }}>{p.name}</td>
                <td style={{ color: 'hsl(var(--success))', fontWeight: 600 }}>Gratuit</td>
                <td>{quota(p.max_users)}</td>
                <td>{quota(p.max_interventions_per_month)}</td>
                <td>{quota(p.max_storage_gb)} Go</td>
                <td>{companies.filter(c => c.plan_id === p.id).length}</td>
                <td>
                  <span style={{ color: p.is_active ? 'hsl(var(--success))' : 'hsl(var(--text3))', fontWeight: 600 }}>
                    {p.is_active ? '● Active' : '○ Inactive'}
                  </span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => openEdit(p)} title="Modifier"><Ico n="edit" /></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(p)} title={p.is_active ? 'Désactiver' : 'Activer'}>
                    <Ico n={p.is_active ? 'close' : 'check'} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={{ margin: '24px 0 12px', fontSize: 18 }}>Entreprises abonnées</h2>
      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Entreprise</th><th style={{ width: 200 }}>Offre</th><th>Utilisateurs</th>
              <th>Interventions (mois)</th><th>Début</th><th style={{ width: 170 }}>Fin</th>
            </tr>
          </thead>
          <tbody>
            {companies.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'hsl(var(--text3))' }}>Aucune entreprise</td></tr>}
            {companies.map(c => {
              const p = c.plan_id ? planById[c.plan_id] : null;
              const u = usage[c.id] || { users: 0, interventions: 0 };
              const overUsers = p?.max_users != null && u.users > p.max_users;
              const overInt = p?.max_interventions_per_month != null && u.interventions > p.max_interventions_per_month;
              return (
                <tr key={c.id}>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td>
                    <select className="form-input" value={c.plan_id || ''} onChange={e => assignPlan(c, e.target.value)}>
                      <option value="">— Aucune —</option>
                      {plans.filter(pl => pl.is_active || pl.id === c.plan_id).map(pl => (
                        <option key={pl.id} value={pl.id}>{pl.name}</option>
                      ))}
                    </select>
                  </td>
                  <td style={{ color: overUsers ? 'hsl(var(--danger))' : undefined, fontWeight: overUsers ? 700 : 400 }}>
                    {u.users}{p ? ` / ${quota(p.max_users)}` : ''}
                  </td>
                  <td style={{ color: overInt ? 'hsl(var(--danger))' : undefined, fontWeight: overInt ? 700 : 400 }}>
                    {u.interventions}{p ? ` / ${quota(p.max_interventions_per_month)}` : ''}
                  </td>
                  <td>{fD(c.subscription_start)}</td>
                  <td>
                    <input type="date" className="form-input" value={c.subscription_end || ''} onChange={e => setEnd(c, e.target.value)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing ? `Modifier ${editing.name}` : 'Nouvelle offre'}</h2>
              <button className="btn btn-ghost" onClick={() => setModal(false)}><Ico n="close" /></button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Nom de l'offre *</label>
                <input className="form-input" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Starter, Pro, Enterprise…" />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Utilisateurs max</label>
                  <input type="number" className="form-input" value={form.max_users} onChange={e => setForm(p => ({ ...p, max_users: +e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Interventions / mois</label>
                  <input type="number" className="form-input" value={form.max_interventions_per_month} onChange={e => setForm(p => ({ ...p, max_interventions_per_month: +e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Stockage (Go)</label>
                  <input type="number" className="form-input" value={form.max_storage_gb} onChange={e => setForm(p => ({ ...p, max_storage_gb: +e.target.value }))} />
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <input type="checkbox" checked={form.is_active} onChange={e => setForm(p => ({ ...p, is_active: e.target.checked }))} />
                Offre active (visible sur la page publique)
              </label>
              <p style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 12 }}>
                Astuce : saisir 999999 pour un quota illimité. Les tarifs restent à 0 tant que la phase gratuite est active.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={savePlan}>{editing ? 'Enregistrer' : 'Créer'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubscriptionsPage;
