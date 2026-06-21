import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

interface Contract {
  id: string; company_id: string; client_id: string; title: string;
  description: string; frequency: string; next_due_date: string;
  end_date: string | null; amount_ht: number; default_assigned_to: string | null;
  intervention_type: string; status: string; auto_generate: boolean;
  auto_renew?: boolean; renewal_notice_days?: number;
  clients?: { raison_sociale: string } | null;
}

const ContractsPage: React.FC<Props> = ({ user }) => {
  const [items, setItems] = useState<Contract[]>([]);
  const [clients, setClients] = useState<{ id: string; raison_sociale: string }[]>([]);
  const [techs, setTechs] = useState<{ user_id: string; first_name: string; last_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editItem, setEditItem] = useState<Contract | null>(null);
  const [form, setForm] = useState({
    title: '', client_id: '', description: '', frequency: 'mensuel',
    next_due_date: new Date().toISOString().slice(0, 10), end_date: '',
    amount_ht: 0, default_assigned_to: '', intervention_type: 'Maintenance', auto_generate: true,
    auto_renew: false, renewal_notice_days: 30,
  });
  const canEdit = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = useCallback(async () => {
    const [c, cl, t] = await Promise.all([
      supabase.from('contracts' as any).select('*, clients(raison_sociale)').order('next_due_date'),
      supabase.from('clients').select('id, raison_sociale').eq('is_active', true),
      supabase.from('profiles').select('user_id, first_name, last_name'),
    ]);
    setItems((c.data as unknown as Contract[]) || []);
    setClients(cl.data || []);
    setTechs(t.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!form.title || !form.client_id) { toast.error('Titre et client requis'); return; }
    const payload = { ...form, end_date: form.end_date || null, default_assigned_to: form.default_assigned_to || null };
    if (editItem) {
      const { error } = await supabase.from('contracts' as any).update(payload).eq('id', editItem.id);
      if (error) { toast.error(error.message); return; }
      toast.success('Contrat mis à jour');
    } else {
      if (!user.company_id) { toast.error('Aucune entreprise'); return; }
      const { error } = await supabase.from('contracts' as any).insert({ ...payload, company_id: user.company_id });
      if (error) { toast.error(error.message); return; }
      toast.success('Contrat créé');
    }
    setModal(false); setEditItem(null);
    setForm({ title: '', client_id: '', description: '', frequency: 'mensuel', next_due_date: new Date().toISOString().slice(0, 10), end_date: '', amount_ht: 0, default_assigned_to: '', intervention_type: 'Maintenance', auto_generate: true, auto_renew: false, renewal_notice_days: 30 });
    load();
  };

  const generateNow = async (c: Contract) => {
    const { data, error } = await supabase.rpc('generate_contract_intervention' as any, { _contract_id: c.id });
    if (error) { toast.error(error.message); return; }
    if (data) toast.success('Intervention générée ✅'); else toast.info('Contrat inactif');
    load();
  };

  const toggleStatus = async (c: Contract) => {
    const newStatus = c.status === 'actif' ? 'suspendu' : 'actif';
    await supabase.from('contracts' as any).update({ status: newStatus }).eq('id', c.id);
    toast.success('Statut mis à jour');
    load();
  };

  const remove = async (c: Contract) => {
    if (!confirm(`Supprimer le contrat "${c.title}" ?`)) return;
    await supabase.from('contracts' as any).delete().eq('id', c.id);
    toast.success('Contrat supprimé');
    load();
  };

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dueSoon = items.filter(c => c.status === 'actif' && new Date(c.next_due_date) <= new Date(today.getTime() + 7 * 86400000)).length;

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Contrats récurrents ({items.length})</div>
          <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>
            {dueSoon > 0 && <span style={{ color: 'hsl(var(--warning))' }}>📅 {dueSoon} échéance(s) sous 7 jours</span>}
          </div>
        </div>
        {canEdit && <button className="btn btn-primary btn-sm" onClick={() => setModal(true)}><Ico n="plus" size={13} /> Nouveau contrat</button>}
      </div>

      <div className="g-card"><div className="table-wrap"><table>
        <thead><tr>{['Titre', 'Client', 'Fréquence', 'Prochaine échéance', 'Montant HT', 'Statut', 'Actions'].map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{items.map(c => {
          const overdue = c.status === 'actif' && new Date(c.next_due_date) < today;
          return (
            <tr key={c.id}>
              <td><div style={{ fontWeight: 500 }}>{c.title}</div><div style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{c.intervention_type}</div></td>
              <td>{c.clients?.raison_sociale || '—'}</td>
              <td><span className="tag">{c.frequency}</span></td>
              <td style={{ color: overdue ? 'hsl(var(--destructive))' : 'hsl(var(--text2))', fontWeight: overdue ? 600 : 400 }}>{fD(c.next_due_date)}{overdue && ' ⚠️'}</td>
              <td>{fC(c.amount_ht)}</td>
              <td><span className="tag" style={{ background: c.status === 'actif' ? 'hsla(var(--success),.1)' : 'hsla(var(--text3),.1)', color: c.status === 'actif' ? 'hsl(var(--success))' : 'hsl(var(--text3))' }}>{c.status}</span></td>
              <td>
                <div style={{ display: 'flex', gap: 5 }}>
                  {canEdit && c.status === 'actif' && <button className="btn btn-ghost btn-sm" onClick={() => generateNow(c)} title="Générer intervention"><Ico n="refresh" size={12} /> Générer</button>}
                  {canEdit && <button className="icon-btn" title={c.status === 'actif' ? 'Suspendre' : 'Réactiver'} onClick={() => toggleStatus(c)}><Ico n={c.status === 'actif' ? 'eyeOff' : 'eye'} size={13} /></button>}
                  {canEdit && <button className="icon-btn" title="Modifier" onClick={() => { setEditItem(c); setForm({ title: c.title, client_id: c.client_id, description: c.description, frequency: c.frequency, next_due_date: c.next_due_date, end_date: c.end_date || '', amount_ht: c.amount_ht, default_assigned_to: c.default_assigned_to || '', intervention_type: c.intervention_type, auto_generate: c.auto_generate, auto_renew: c.auto_renew ?? false, renewal_notice_days: c.renewal_notice_days ?? 30 }); setModal(true); }}><Ico n="edit" size={13} /></button>}
                  {canEdit && <button className="icon-btn" title="Supprimer" onClick={() => remove(c)} style={{ color: 'hsl(var(--destructive))' }}><Ico n="trash" size={13} /></button>}
                </div>
              </td>
            </tr>
          );
        })}</tbody>
      </table></div></div>

      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{editItem ? 'Modifier le contrat' : 'Nouveau contrat'}</div>
              <button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button>
            </div>
            <div className="form-group"><label className="form-label">Titre *</label><input className="form-input" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Client *</label>
                <select className="form-select" value={form.client_id} onChange={e => setForm(p => ({ ...p, client_id: e.target.value }))}>
                  <option value="">Choisir...</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.raison_sociale}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Fréquence</label>
                <select className="form-select" value={form.frequency} onChange={e => setForm(p => ({ ...p, frequency: e.target.value }))}>
                  {['mensuel', 'trimestriel', 'semestriel', 'annuel'].map(f => <option key={f}>{f}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Prochaine échéance</label><input className="form-input" type="date" value={form.next_due_date} onChange={e => setForm(p => ({ ...p, next_due_date: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Date de fin</label><input className="form-input" type="date" value={form.end_date} onChange={e => setForm(p => ({ ...p, end_date: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Montant HT</label><input className="form-input" type="number" value={form.amount_ht} onChange={e => setForm(p => ({ ...p, amount_ht: +e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Type d'intervention</label><input className="form-input" value={form.intervention_type} onChange={e => setForm(p => ({ ...p, intervention_type: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Technicien attitré</label>
                <select className="form-select" value={form.default_assigned_to} onChange={e => setForm(p => ({ ...p, default_assigned_to: e.target.value }))}>
                  <option value="">Non assigné</option>
                  {techs.map(t => <option key={t.user_id} value={t.user_id}>{t.first_name} {t.last_name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group"><label className="form-label">Description</label><textarea className="form-input" rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.auto_renew} onChange={e => setForm(p => ({ ...p, auto_renew: e.target.checked }))} />
                Reconduction tacite (+1 an automatique)
              </label>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Préavis (jours avant échéance)</label>
                <input className="form-input" type="number" min={0} value={form.renewal_notice_days} disabled={!form.auto_renew} onChange={e => setForm(p => ({ ...p, renewal_notice_days: +e.target.value }))} />
              </div>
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

export default ContractsPage;