import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables, TablesInsert } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';

type CompanyRow = Tables<'companies'>;
type ProfileRow = Tables<'profiles'>;
type ClientRow = Tables<'clients'>;
type CompanyInsert = TablesInsert<'companies'>;

const PLANS = ['starter', 'pro', 'enterprise'];

const CompaniesPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const [items, setItems] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editItem, setEditItem] = useState<CompanyRow | null>(null);
  const [detailItem, setDetailItem] = useState<CompanyRow | null>(null);
  const [detailProfiles, setDetailProfiles] = useState<ProfileRow[]>([]);
  const [detailClients, setDetailClients] = useState<ClientRow[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ name: '', plan: 'starter', contact_email: '', contact_phone: '', licence_expires_at: '' });

  const load = async () => {
    const { data } = await supabase.from('companies').select('*').order('name');
    setItems(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openDetail = async (co: CompanyRow) => {
    setDetailItem(co);
    const { data: profiles } = await supabase.from('profiles').select('*').eq('company_id', co.id);
    setDetailProfiles(profiles || []);
    const { data: clients } = await supabase.from('clients').select('*').eq('company_id', co.id);
    setDetailClients(clients || []);
  };

  const openEdit = (co?: CompanyRow) => {
    if (co) {
      setEditItem(co);
      setForm({ name: co.name, plan: co.plan, contact_email: co.contact_email || '', contact_phone: co.contact_phone || '', licence_expires_at: co.licence_expires_at?.slice(0, 10) || '' });
    } else {
      setEditItem(null);
      setForm({ name: '', plan: 'starter', contact_email: '', contact_phone: '', licence_expires_at: '' });
    }
    setModal(true);
  };

  const save = async () => {
    if (!form.name) { toast.error('Le nom est requis'); return; }
    const payload: CompanyInsert = { name: form.name, plan: form.plan, contact_email: form.contact_email || null, contact_phone: form.contact_phone || null, licence_expires_at: form.licence_expires_at || null };
    if (editItem) {
      const { error } = await supabase.from('companies').update(payload).eq('id', editItem.id);
      if (error) { toast.error('Erreur: ' + error.message); return; }
      toast.success('Entreprise mise à jour');
    } else {
      const { error } = await supabase.from('companies').insert(payload);
      if (error) { toast.error('Erreur: ' + error.message); return; }
      toast.success('Entreprise créée');
    }
    setModal(false);
    load();
  };

  const toggleSuspend = async (co: CompanyRow) => {
    const newStatus = co.status === 'suspended' ? 'active' : 'suspended';
    await supabase.from('companies').update({ status: newStatus }).eq('id', co.id);
    setItems(p => p.map(x => x.id === co.id ? { ...x, status: newStatus } : x));
    toast.success(newStatus === 'suspended' ? 'Entreprise suspendue' : 'Entreprise réactivée');
  };

  const deleteCompany = async (co: CompanyRow) => {
    if (!confirm(`Supprimer "${co.name}" ? Cette action est irréversible.`)) return;
    const { error } = await supabase.from('companies').delete().eq('id', co.id);
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Entreprise supprimée');
    load();
  };

  const filtered = items.filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()));

  if (loading) return <Loader />;

  if (detailItem) {
    const co = detailItem;
    return (
      <div className="fade-up">
        <div className="flex items-center gap-2 cursor-pointer mb-3.5 py-1.5" style={{ color: 'hsl(var(--text2))', fontSize: 13, fontWeight: 700 }} onClick={() => setDetailItem(null)}>
          <Ico n="arrowLeft" size={14} /> Retour aux entreprises
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', borderRadius: 18, padding: 24, marginBottom: 18 }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--grad-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800, color: 'white', flexShrink: 0 }}>
            {co.name[0]?.toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{co.name}</div>
            <div style={{ color: 'hsl(var(--text2))', fontSize: 13, marginTop: 3 }}>{co.contact_email || '—'} · {co.contact_phone || '—'}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <StatusBadge status={co.status || 'active'} />
              <span className={`badge ${co.plan === 'enterprise' ? 'b-purple' : co.plan === 'pro' ? 'b-blue' : 'b-gray'}`}>{co.plan}</span>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => openEdit(co)}><Ico n="edit" size={13} /> Modifier</button>
        </div>

        <div className="dash-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 18 }}>
          <div className="metric-card"><div className="metric-label">Clients</div><div className="metric-value">{detailClients.length}</div></div>
          <div className="metric-card"><div className="metric-label">Utilisateurs</div><div className="metric-value">{detailProfiles.length}</div></div>
          <div className="metric-card"><div className="metric-label">CA Mensuel</div><div className="metric-value">{fC(co.monthly_revenue)}</div></div>
          <div className="metric-card"><div className="metric-label">Licence</div><div className="metric-value" style={{ fontSize: 14, color: co.licence_expires_at && new Date(co.licence_expires_at) < new Date(Date.now() + 30 * 86400000) ? 'hsl(var(--warning))' : 'hsl(var(--success))' }}>{fD(co.licence_expires_at)}</div></div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="g-card">
            <div style={{ padding: '12px 16px', borderBottom: '1px solid hsl(var(--border))', fontWeight: 600, fontSize: 13 }}>Utilisateurs ({detailProfiles.length})</div>
            <div className="table-wrap"><table>
              <thead><tr><th>Nom</th><th>Email</th><th>Statut</th></tr></thead>
              <tbody>{detailProfiles.map(p => (
                <tr key={p.id}><td style={{ fontWeight: 500 }}>{p.first_name} {p.last_name}</td><td style={{ fontSize: 12 }}>{p.email}</td><td><StatusBadge status={p.is_active ? 'active' : 'suspended'} /></td></tr>
              ))}</tbody>
            </table></div>
          </div>
          <div className="g-card">
            <div style={{ padding: '12px 16px', borderBottom: '1px solid hsl(var(--border))', fontWeight: 600, fontSize: 13 }}>Clients ({detailClients.length})</div>
            <div className="table-wrap"><table>
              <thead><tr><th>Raison sociale</th><th>Ville</th><th>Statut</th></tr></thead>
              <tbody>{detailClients.map(c => (
                <tr key={c.id}><td style={{ fontWeight: 500 }}>{c.raison_sociale}</td><td style={{ fontSize: 12 }}>{c.city}</td><td><StatusBadge status={c.is_active ? 'active' : 'suspended'} /></td></tr>
              ))}</tbody>
            </table></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Entreprises ({filtered.length})</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 10, paddingRight: 10, height: 32, background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 7, color: 'hsl(var(--text))', fontFamily: "'Inter',sans-serif", fontSize: 13, outline: 'none', width: 180 }} />
          <button className="btn btn-primary btn-sm" onClick={() => openEdit()}><Ico n="plus" size={13} /> Nouvelle entreprise</button>
        </div>
      </div>
      <div className="g-card"><div className="table-wrap"><table>
        <thead><tr>{['Entreprise', 'Plan', 'Clients', 'Utilisateurs', 'CA Mensuel', 'Licence', 'Statut', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{filtered.map(co => (
          <tr key={co.id}>
            <td style={{ fontWeight: 500 }}>{co.name}</td>
            <td><span className={`badge ${co.plan === 'enterprise' ? 'b-purple' : co.plan === 'pro' ? 'b-blue' : 'b-gray'}`}>{co.plan}</span></td>
            <td>{co.client_count || '—'}</td>
            <td>{co.user_count || '—'}</td>
            <td style={{ fontWeight: 600 }}>{co.monthly_revenue ? fC(co.monthly_revenue) : '—'}</td>
            <td style={{ fontSize: 12, color: co.licence_expires_at && new Date(co.licence_expires_at) < new Date(Date.now() + 30 * 86400000) ? 'hsl(var(--warning))' : 'hsl(var(--text2))' }}>{fD(co.licence_expires_at)}</td>
            <td><StatusBadge status={co.status || 'active'} /></td>
            <td>
              <div style={{ display: 'flex', gap: 5 }}>
                <button className="icon-btn" title="Modifier" onClick={() => openEdit(co)}><Ico n="edit" size={13} /></button>
                <button className="btn btn-ghost btn-sm" onClick={() => openDetail(co)}>Voir →</button>
                <button className="btn btn-ghost btn-xs" style={{ color: co.status === 'suspended' ? 'hsl(var(--success))' : 'hsl(var(--warning))', fontSize: 11 }} onClick={() => toggleSuspend(co)}>{co.status === 'suspended' ? 'Réactiver' : 'Suspendre'}</button>
                <button className="icon-btn" title="Supprimer" style={{ color: 'hsl(var(--destructive))' }} onClick={() => deleteCompany(co)}><Ico n="x" size={13} /></button>
              </div>
            </td>
          </tr>
        ))}</tbody>
      </table></div></div>

      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{editItem ? 'Modifier l\'entreprise' : 'Nouvelle entreprise'}</div>
              <button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button>
            </div>
            <div className="form-group"><label className="form-label">Nom *</label><input className="form-input" placeholder="Nom de l'entreprise..." value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Email contact</label><input className="form-input" type="email" value={form.contact_email} onChange={e => setForm(p => ({ ...p, contact_email: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Téléphone</label><input className="form-input" value={form.contact_phone} onChange={e => setForm(p => ({ ...p, contact_phone: e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Plan</label>
                <select className="form-select" value={form.plan} onChange={e => setForm(p => ({ ...p, plan: e.target.value }))}>
                  {PLANS.map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Licence expire le</label><input className="form-input" type="date" value={form.licence_expires_at} onChange={e => setForm(p => ({ ...p, licence_expires_at: e.target.value }))} /></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={save}><Ico n="check" size={13} /> {editItem ? 'Mettre à jour' : 'Créer'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default CompaniesPage;
