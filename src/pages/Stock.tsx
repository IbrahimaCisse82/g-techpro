import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

interface StockItem {
  id: string; company_id: string; reference: string; designation: string;
  category: string; unit: string; quantity: number; threshold: number;
  unit_price: number; supplier: string; location: string; is_active: boolean;
  created_at: string; updated_at: string;
}

const StockPage: React.FC<Props> = ({ user }) => {
  const [items, setItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [moveModal, setMoveModal] = useState<StockItem | null>(null);
  const [editItem, setEditItem] = useState<StockItem | null>(null);
  const [filter, setFilter] = useState<'all' | 'low' | 'ok'>('all');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    reference: '', designation: '', category: '', unit: 'u',
    quantity: 0, threshold: 5, unit_price: 0, supplier: '', location: '',
  });
  const [moveForm, setMoveForm] = useState({ type: 'sortie', quantity: 1, notes: '' });
  const canEdit = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = useCallback(async () => {
    const { data } = await supabase.from('stock_items' as any).select('*').order('designation');
    setItems((data as unknown as StockItem[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!form.designation) { toast.error('Désignation requise'); return; }
    if (editItem) {
      const { error } = await supabase.from('stock_items' as any).update(form).eq('id', editItem.id);
      if (error) { toast.error(error.message); return; }
      toast.success('Article mis à jour');
    } else {
      if (!user.company_id) { toast.error('Aucune entreprise'); return; }
      const { error } = await supabase.from('stock_items' as any).insert({ ...form, company_id: user.company_id });
      if (error) { toast.error(error.message); return; }
      toast.success('Article créé');
    }
    setModal(false); setEditItem(null);
    setForm({ reference: '', designation: '', category: '', unit: 'u', quantity: 0, threshold: 5, unit_price: 0, supplier: '', location: '' });
    load();
  };

  const submitMovement = async () => {
    if (!moveModal) return;
    if (moveForm.quantity <= 0) { toast.error('Quantité invalide'); return; }
    const { error } = await supabase.from('stock_movements' as any).insert({
      company_id: moveModal.company_id, stock_item_id: moveModal.id,
      user_id: user.user_id, movement_type: moveForm.type,
      quantity: moveForm.quantity, notes: moveForm.notes,
    });
    if (error) { toast.error(error.message); return; }
    toast.success('Mouvement enregistré ✅');
    setMoveModal(null);
    setMoveForm({ type: 'sortie', quantity: 1, notes: '' });
    load();
  };

  const filtered = items
    .filter(i => filter === 'all' ? true : filter === 'low' ? i.quantity <= i.threshold : i.quantity > i.threshold)
    .filter(i => !search || i.designation.toLowerCase().includes(search.toLowerCase()) || i.reference.toLowerCase().includes(search.toLowerCase()));

  const lowCount = items.filter(i => i.quantity <= i.threshold).length;
  const totalValue = items.reduce((s, i) => s + i.quantity * i.unit_price, 0);

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Stock & Inventaire ({filtered.length})</div>
          <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>
            Valeur totale : <strong style={{ color: 'hsl(var(--text))' }}>{fC(totalValue)}</strong>
            {lowCount > 0 && <span style={{ marginLeft: 12, color: 'hsl(var(--warning))' }}>⚠️ {lowCount} article(s) sous le seuil</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 10, paddingRight: 10, height: 32, background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 7, color: 'hsl(var(--text))', fontSize: 13, outline: 'none', width: 180 }} />
          <select value={filter} onChange={e => setFilter(e.target.value as 'all' | 'low' | 'ok')} className="form-select" style={{ height: 32, fontSize: 13, width: 'auto', padding: '0 8px' }}>
            <option value="all">Tous</option>
            <option value="low">⚠️ Stock bas</option>
            <option value="ok">✓ OK</option>
          </select>
          {canEdit && <button className="btn btn-primary btn-sm" onClick={() => setModal(true)}><Ico n="plus" size={13} /> Article</button>}
        </div>
      </div>

      <div className="g-card"><div className="table-wrap"><table>
        <thead><tr>{['Référence', 'Désignation', 'Catégorie', 'Qté', 'Seuil', 'Prix U.', 'Valeur', 'Fournisseur', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{filtered.map(i => {
          const low = i.quantity <= i.threshold;
          return (
            <tr key={i.id}>
              <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--text2))' }}>{i.reference || '—'}</td>
              <td><div style={{ fontWeight: 500 }}>{i.designation}</div>{i.location && <div style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>📍 {i.location}</div>}</td>
              <td>{i.category ? <span className="tag">{i.category}</span> : '—'}</td>
              <td><span style={{ fontWeight: 700, color: low ? 'hsl(var(--warning))' : 'hsl(var(--text))' }}>{i.quantity} {i.unit}</span></td>
              <td style={{ color: 'hsl(var(--text3))', fontSize: 12 }}>{i.threshold}</td>
              <td>{fC(i.unit_price)}</td>
              <td style={{ fontWeight: 600 }}>{fC(i.quantity * i.unit_price)}</td>
              <td style={{ color: 'hsl(var(--text2))', fontSize: 13 }}>{i.supplier || '—'}</td>
              <td>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => setMoveModal(i)}>Mouvement</button>
                  {canEdit && <button className="icon-btn" title="Modifier" onClick={() => { setEditItem(i); setForm({ reference: i.reference, designation: i.designation, category: i.category, unit: i.unit, quantity: i.quantity, threshold: i.threshold, unit_price: i.unit_price, supplier: i.supplier, location: i.location }); setModal(true); }}><Ico n="edit" size={13} /></button>}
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
              <div className="modal-title">{editItem ? 'Modifier l\'article' : 'Nouvel article'}</div>
              <button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Référence</label><input className="form-input" value={form.reference} onChange={e => setForm(p => ({ ...p, reference: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Désignation *</label><input className="form-input" value={form.designation} onChange={e => setForm(p => ({ ...p, designation: e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Catégorie</label>
                <select className="form-select" value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                  <option value="">—</option>
                  {['Plomberie', 'Électricité', 'Climatisation', 'Quincaillerie', 'Consommable', 'Outillage', 'Autre'].map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Unité</label>
                <select className="form-select" value={form.unit} onChange={e => setForm(p => ({ ...p, unit: e.target.value }))}>
                  {['u', 'kg', 'm', 'L', 'boîte', 'paquet'].map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Quantité</label><input className="form-input" type="number" value={form.quantity} onChange={e => setForm(p => ({ ...p, quantity: +e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Seuil alerte</label><input className="form-input" type="number" value={form.threshold} onChange={e => setForm(p => ({ ...p, threshold: +e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Prix unitaire (FCFA)</label><input className="form-input" type="number" value={form.unit_price} onChange={e => setForm(p => ({ ...p, unit_price: +e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Fournisseur</label><input className="form-input" value={form.supplier} onChange={e => setForm(p => ({ ...p, supplier: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Emplacement</label><input className="form-input" placeholder="Magasin A, étagère 3..." value={form.location} onChange={e => setForm(p => ({ ...p, location: e.target.value }))} /></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => { setModal(false); setEditItem(null); }}>Annuler</button>
              <button className="btn btn-primary" onClick={save}><Ico n="check" size={13} /> {editItem ? 'Mettre à jour' : 'Créer'}</button>
            </div>
          </div>
        </div>
      )}

      {moveModal && (
        <div className="overlay" onClick={() => setMoveModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div className="modal-title">Mouvement : {moveModal.designation}</div>
              <button className="icon-btn" onClick={() => setMoveModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <p style={{ fontSize: 13, color: 'hsl(var(--text2))' }}>Stock actuel : <strong>{moveModal.quantity} {moveModal.unit}</strong></p>
            <div className="form-group"><label className="form-label">Type</label>
              <select className="form-select" value={moveForm.type} onChange={e => setMoveForm(p => ({ ...p, type: e.target.value }))}>
                <option value="entree">📦 Entrée (réception fournisseur)</option>
                <option value="sortie">🔧 Sortie (utilisation intervention)</option>
                <option value="ajustement">⚙️ Ajustement (inventaire)</option>
              </select>
            </div>
            <div className="form-group"><label className="form-label">Quantité</label><input className="form-input" type="number" min={0} value={moveForm.quantity} onChange={e => setMoveForm(p => ({ ...p, quantity: +e.target.value }))} /></div>
            <div className="form-group"><label className="form-label">Notes</label><textarea className="form-input" rows={2} value={moveForm.notes} onChange={e => setMoveForm(p => ({ ...p, notes: e.target.value }))} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setMoveModal(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={submitMovement}><Ico n="check" size={13} /> Valider</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockPage;