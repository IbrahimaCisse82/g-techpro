import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import ClientDetailPage from './ClientDetail';

interface Props { user: AppUser; }

type ClientRow = Tables<'clients'>;

const ClientsPage: React.FC<Props> = ({ user }) => {
  const [items, setItems] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editClient, setEditClient] = useState<ClientRow | null>(null);
  const [search, setSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<ClientRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ClientRow | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [form, setForm] = useState({ raison_sociale: '', email: '', phone: '', city: '', category: '', postal_code: '', address: '', latitude: '', longitude: '' });
  const canEdit = ['super_admin', 'admin_entreprise'].includes(user.role);

  const load = useCallback(async () => {
    const { data } = await supabase.from('clients').select('*').order('raison_sociale');
    setItems(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!form.raison_sociale) { toast.error('La raison sociale est requise'); return; }
    const { latitude, longitude, ...rest } = form;
    const payload = {
      ...rest,
      latitude: latitude === '' ? null : Number(latitude),
      longitude: longitude === '' ? null : Number(longitude),
    };
    if (editClient) {
      const { error } = await supabase.from('clients').update(payload).eq('id', editClient.id);
      if (error) { toast.error('Erreur: ' + error.message); return; }
      toast.success('Client mis à jour ✅');
    } else {
      if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
      const { error } = await supabase.from('clients').insert({ ...payload, company_id: user.company_id });
      if (error) { toast.error('Erreur: ' + error.message); return; }
      toast.success('Client créé');
    }
    setModal(false); setEditClient(null);
    setForm({ raison_sociale: '', email: '', phone: '', city: '', category: '', postal_code: '', address: '', latitude: '', longitude: '' });
    load();
  };

  const toggleActive = async (c: ClientRow) => {
    const { error } = await supabase.from('clients').update({ is_active: !c.is_active }).eq('id', c.id);
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success(c.is_active ? 'Client désactivé' : 'Client réactivé ✅');
    load();
  };

  const deleteClient = async () => {
    if (!confirmDelete) return;
    const { error } = await supabase.from('clients').delete().eq('id', confirmDelete.id);
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Client supprimé');
    setConfirmDelete(null);
    load();
  };

  const exportCSV = () => {
    const headers = ['Raison sociale', 'Email', 'Téléphone', 'Ville', 'Catégorie', 'Score', 'Statut'];
    const rows = filtered.map(c => [c.raison_sociale, c.email || '', c.phone || '', c.city || '', c.category || '', c.score_rentabilite || 0, c.is_active ? 'Actif' : 'Suspendu']);
    const csv = [headers, ...rows].map(r => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'clients.csv'; a.click();
    toast.success('Export CSV téléchargé');
  };

  const filtered = items
    .filter(c => statusFilter === 'all' ? true : statusFilter === 'active' ? c.is_active : !c.is_active)
    .filter(c => !search || c.raison_sociale.toLowerCase().includes(search.toLowerCase()) || c.city?.toLowerCase().includes(search.toLowerCase()) || c.email?.toLowerCase().includes(search.toLowerCase()));

  if (selectedClient) return <ClientDetailPage client={selectedClient} user={user} onBack={() => { setSelectedClient(null); load(); }} />;
  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Clients ({filtered.length})</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <input placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 10, paddingRight: 10, height: 32, background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 7, color: 'hsl(var(--text))', fontFamily: "'Inter',sans-serif", fontSize: 13, outline: 'none', width: 180 }} />
          </div>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)} className="form-select" style={{ height: 32, fontSize: 13, width: 'auto', minWidth: 110, padding: '0 8px' }}>
            <option value="all">Tous</option>
            <option value="active">Actifs</option>
            <option value="inactive">Inactifs</option>
          </select>
          <button className="btn btn-ghost btn-sm" onClick={exportCSV}><Ico n="download" size={13} /> CSV</button>
          {canEdit && <button className="btn btn-primary btn-sm" onClick={() => setModal(true)}><Ico n="plus" size={13} /> Nouveau client</button>}
        </div>
      </div>
      <div className="g-card"><div className="table-wrap"><table>
        <thead><tr>{['Client', 'Contact', 'Localité', 'Catégorie', 'Rentabilité', 'Statut', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{filtered.map(c => (
          <tr key={c.id}>
            <td><div style={{ fontWeight: 500 }}>{c.raison_sociale}</div><div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginTop: 2 }}>{c.siret}</div></td>
            <td><div style={{ fontSize: 13 }}>{c.email || '—'}</div><div style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{c.phone}</div></td>
            <td style={{ color: 'hsl(var(--text2))', whiteSpace: 'nowrap' }}>{(c.postal_code ? c.postal_code + ' ' : '') + c.city || '—'}</td>
            <td>{c.category ? <span className="tag">{c.category}</span> : '—'}</td>
            <td>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="progress-bar-wrap" style={{ width: 60 }}>
                  <div className="progress-fill" style={{ width: (c.score_rentabilite || 0) + '%', background: c.score_rentabilite > 80 ? 'hsl(var(--success))' : c.score_rentabilite > 50 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))' }} />
                </div>
                <span style={{ fontSize: 12, color: 'hsl(var(--text2))', minWidth: 28 }}>{c.score_rentabilite || 0}%</span>
              </div>
            </td>
            <td><StatusBadge status={c.is_active ? 'active' : 'suspended'} /></td>
            <td>
              <div style={{ display: 'flex', gap: 5 }}>
                {canEdit && <button className="icon-btn" title="Modifier" onClick={e => { e.stopPropagation(); setEditClient(c); setForm({ raison_sociale: c.raison_sociale, email: c.email, phone: c.phone, city: c.city, category: c.category, postal_code: c.postal_code, address: c.address || '', latitude: c.latitude != null ? String(c.latitude) : '', longitude: c.longitude != null ? String(c.longitude) : '' }); setModal(true); }}><Ico n="edit" size={13} /></button>}
                {canEdit && <button className="icon-btn" title={c.is_active ? 'Désactiver' : 'Réactiver'} onClick={e => { e.stopPropagation(); toggleActive(c); }}><Ico n={c.is_active ? 'eyeOff' : 'eye'} size={13} /></button>}
                {canEdit && <button className="icon-btn" title="Supprimer" onClick={e => { e.stopPropagation(); setConfirmDelete(c); }} style={{ color: 'hsl(var(--destructive))' }}><Ico n="trash" size={13} /></button>}
                <button className="btn btn-ghost btn-sm" onClick={() => setSelectedClient(c)}>Voir →</button>
              </div>
            </td>
          </tr>
        ))}</tbody>
      </table></div></div>

      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{editClient ? 'Modifier le client' : 'Nouveau client'}</div>
              <button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button>
            </div>
            <div className="form-group"><label className="form-label">Raison sociale *</label><input className="form-input" placeholder="Nom de l'entreprise..." value={form.raison_sociale} onChange={e => setForm(p => ({ ...p, raison_sociale: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Email</label><input className="form-input" type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Téléphone</label><input className="form-input" value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label className="form-label">📍 Adresse complète</label><input className="form-input" placeholder="N°, rue, quartier..." value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Ville</label><input className="form-input" value={form.city} onChange={e => setForm(p => ({ ...p, city: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Code postal</label><input className="form-input" value={form.postal_code} onChange={e => setForm(p => ({ ...p, postal_code: e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Latitude (GPS)</label><input className="form-input" type="number" step="0.000001" placeholder="12.639200" value={form.latitude} onChange={e => setForm(p => ({ ...p, latitude: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Longitude (GPS)</label><input className="form-input" type="number" step="0.000001" placeholder="-8.002900" value={form.longitude} onChange={e => setForm(p => ({ ...p, longitude: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label className="form-label">Catégorie</label>
              <select className="form-select" value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                <option value="">Sélectionner...</option>
                {['Résidentiel', 'Commerce', 'Industrie', 'Hôtellerie', 'Santé', 'Collectivité', 'Autre'].map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => { setModal(false); setEditClient(null); setForm({ raison_sociale: '', email: '', phone: '', city: '', category: '', postal_code: '', address: '', latitude: '', longitude: '' }); }}>Annuler</button>
              <button className="btn btn-primary" onClick={save}><Ico n="check" size={13} /> {editClient ? 'Mettre à jour' : 'Créer le client'}</button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="overlay" onClick={() => setConfirmDelete(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <div className="modal-title">Confirmer la suppression</div>
              <button className="icon-btn" onClick={() => setConfirmDelete(null)}><Ico n="x" size={16} /></button>
            </div>
            <p style={{ fontSize: 14, color: 'hsl(var(--text2))', lineHeight: 1.6, margin: '8px 0 16px' }}>
              Êtes-vous sûr de vouloir supprimer le client <strong>{confirmDelete.raison_sociale}</strong> ? Cette action est irréversible et supprimera toutes les données associées.
            </p>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(null)}>Annuler</button>
              <button className="btn" style={{ background: 'hsl(var(--destructive))', color: '#fff' }} onClick={deleteClient}><Ico n="trash" size={13} /> Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientsPage;
