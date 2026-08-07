import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

interface Supplier {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  siret: string | null;
  iban: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

const blankForm = () => ({
  name: '', contact_name: '', email: '', phone: '',
  address: '', siret: '', iban: '', notes: '', is_active: true,
});

const SuppliersPage: React.FC<Props> = ({ user }) => {
  const [rows, setRows] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState(blankForm());
  const [saving, setSaving] = useState(false);

  const canEdit = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('suppliers')
      .select('*')
      .order('name');
    if (error) toast.error(error.message);
    setRows((data || []) as Supplier[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter(r => {
      if (!showInactive && !r.is_active) return false;
      if (!term) return true;
      return [r.name, r.contact_name, r.email, r.phone, r.siret]
        .some(v => (v || '').toLowerCase().includes(term));
    });
  }, [rows, q, showInactive]);

  const openNew = () => { setEditing(null); setForm(blankForm()); setModal(true); };
  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({
      name: s.name || '', contact_name: s.contact_name || '', email: s.email || '',
      phone: s.phone || '', address: s.address || '', siret: s.siret || '',
      iban: s.iban || '', notes: s.notes || '', is_active: s.is_active,
    });
    setModal(true);
  };

  const save = async () => {
    if (!form.name.trim()) { toast.error('La raison sociale est obligatoire'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise rattachée'); return; }
    setSaving(true);
    const payload = {
      company_id: user.company_id,
      name: form.name.trim(),
      contact_name: form.contact_name.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      siret: form.siret.trim() || null,
      iban: form.iban.trim() || null,
      notes: form.notes.trim() || null,
      is_active: form.is_active,
    };
    const { error } = editing
      ? await supabase.from('suppliers').update(payload).eq('id', editing.id)
      : await supabase.from('suppliers').insert(payload);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(editing ? 'Fournisseur mis à jour' : 'Fournisseur créé');
    setModal(false);
    load();
  };

  const toggleActive = async (s: Supplier) => {
    const { error } = await supabase.from('suppliers').update({ is_active: !s.is_active }).eq('id', s.id);
    if (error) { toast.error(error.message); return; }
    toast.success(s.is_active ? 'Fournisseur désactivé' : 'Fournisseur réactivé');
    load();
  };

  if (loading) return <Loader />;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Fournisseurs</h1>
          <p className="page-sub">{filtered.length} fournisseur{filtered.length > 1 ? 's' : ''} · référentiel achats</p>
        </div>
        {canEdit && (
          <button className="btn btn-primary" onClick={openNew}>
            <Ico n="plus" /> Nouveau fournisseur
          </button>
        )}
      </div>

      <div className="g-card" style={{ padding: 14, marginBottom: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          className="form-input"
          style={{ maxWidth: 320 }}
          placeholder="Rechercher (nom, contact, email, SIRET)…"
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'hsl(var(--text2))' }}>
          <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} />
          Afficher les inactifs
        </label>
      </div>

      <div className="g-card" style={{ overflowX: 'auto' }}>
        <table className="g-table">
          <thead>
            <tr>
              <th>Fournisseur</th>
              <th>Contact</th>
              <th>Email</th>
              <th>Téléphone</th>
              <th>SIRET</th>
              <th>Statut</th>
              {canEdit && <th style={{ textAlign: 'right' }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={canEdit ? 7 : 6} style={{ textAlign: 'center', padding: 28, color: 'hsl(var(--text3))' }}>
                Aucun fournisseur
              </td></tr>
            )}
            {filtered.map(s => (
              <tr key={s.id}>
                <td style={{ fontWeight: 600 }}>{s.name}</td>
                <td>{s.contact_name || '—'}</td>
                <td>{s.email || '—'}</td>
                <td>{s.phone || '—'}</td>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.siret || '—'}</td>
                <td>
                  <span style={{
                    fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 20,
                    color: s.is_active ? 'hsl(var(--success))' : 'hsl(var(--text3))',
                    border: `1px solid ${s.is_active ? 'hsl(var(--success))' : 'hsl(var(--text3))'}`,
                  }}>
                    {s.is_active ? 'Actif' : 'Inactif'}
                  </span>
                </td>
                {canEdit && (
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(s)}>Modifier</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(s)}>
                      {s.is_active ? 'Désactiver' : 'Réactiver'}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">{editing ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setModal(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Raison sociale *</label>
                <input className="form-input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Contact</label>
                <input className="form-input" value={form.contact_name} onChange={e => setForm({ ...form, contact_name: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input className="form-input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Téléphone</label>
                <input className="form-input" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">SIRET</label>
                <input className="form-input" value={form.siret} onChange={e => setForm({ ...form, siret: e.target.value })} />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Adresse</label>
                <input className="form-input" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">IBAN</label>
                <input className="form-input" value={form.iban} onChange={e => setForm({ ...form, iban: e.target.value })} />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Notes</label>
                <textarea className="form-input" rows={3} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />
                Fournisseur actif
              </label>
            </div>
            <div className="modal-foot">
              <button className="btn btn-ghost" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={save} disabled={saving}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuppliersPage;
