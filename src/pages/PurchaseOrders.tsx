import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

type POStatus = 'brouillon' | 'envoye' | 'recu_partiel' | 'recu' | 'annule';

interface Supplier { id: string; name: string; email: string | null; phone: string | null; }
interface StockItem { id: string; designation: string; reference: string | null; unit: string | null; unit_price: number | null; }
interface POItem {
  id?: string;
  stock_item_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}
interface PurchaseOrder {
  id: string;
  supplier_id: string | null;
  number: string;
  status: POStatus;
  order_date: string;
  expected_date: string | null;
  received_date: string | null;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  notes: string | null;
  created_at: string;
  expense_id: string | null;
  suppliers?: { name: string } | null;
}

const STATUS_LABEL: Record<POStatus, string> = {
  brouillon: '📝 Brouillon',
  envoye: '📤 Envoyé',
  recu_partiel: '📦 Reçu partiel',
  recu: '✅ Réceptionné',
  annule: '❌ Annulé',
};
const STATUS_COLOR: Record<POStatus, string> = {
  brouillon: 'hsl(var(--text3))',
  envoye: 'hsl(var(--info))',
  recu_partiel: 'hsl(var(--warning))',
  recu: 'hsl(var(--success))',
  annule: 'hsl(var(--danger))',
};

const blankItem = (): POItem => ({ stock_item_id: null, description: '', quantity: 1, unit_price: 0, total: 0 });

const PurchaseOrdersPage: React.FC<Props> = ({ user }) => {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<PurchaseOrder | null>(null);

  const [form, setForm] = useState({
    supplier_id: '',
    order_date: new Date().toISOString().slice(0, 10),
    expected_date: '',
    tax_rate: 20,
    notes: '',
    status: 'brouillon' as POStatus,
  });
  const [items, setItems] = useState<POItem[]>([blankItem()]);

  const canEdit = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = async () => {
    setLoading(true);
    const [poRes, supRes, stkRes] = await Promise.all([
      supabase.from('purchase_orders').select('*, suppliers(name)').order('created_at', { ascending: false }),
      supabase.from('suppliers').select('id, name, email, phone').eq('is_active', true).order('name'),
      supabase.from('stock_items').select('id, designation, reference, unit, unit_price').eq('is_active', true).order('designation'),
    ]);
    if (poRes.error) toast.error(poRes.error.message);
    setOrders((poRes.data || []) as PurchaseOrder[]);
    setSuppliers((supRes.data || []) as Supplier[]);
    setStockItems((stkRes.data || []) as StockItem[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => filterStatus ? orders.filter(o => o.status === filterStatus) : orders, [orders, filterStatus]);
  const totals = useMemo(() => {
    const t = { count: filtered.length, total: 0, recu: 0, encours: 0 };
    for (const o of filtered) {
      t.total += o.total;
      if (o.status === 'recu') t.recu += o.total;
      if (o.status === 'envoye' || o.status === 'recu_partiel') t.encours += o.total;
    }
    return t;
  }, [filtered]);

  const subtotal = useMemo(() => items.reduce((s, it) => s + (it.total || 0), 0), [items]);
  const taxAmount = useMemo(() => Math.round((subtotal * form.tax_rate) / 100), [subtotal, form.tax_rate]);
  const total = subtotal + taxAmount;

  const openCreate = () => {
    setEditing(null);
    setForm({ supplier_id: '', order_date: new Date().toISOString().slice(0, 10), expected_date: '', tax_rate: 20, notes: '', status: 'brouillon' });
    setItems([blankItem()]);
    setModal(true);
  };

  const openEdit = async (o: PurchaseOrder) => {
    setEditing(o);
    setForm({
      supplier_id: o.supplier_id || '',
      order_date: o.order_date,
      expected_date: o.expected_date || '',
      tax_rate: o.tax_rate,
      notes: o.notes || '',
      status: o.status,
    });
    const { data } = await supabase.from('purchase_order_items').select('*').eq('purchase_order_id', o.id);
    setItems((data || []).map(d => ({
      id: d.id, stock_item_id: d.stock_item_id, description: d.description,
      quantity: Number(d.quantity), unit_price: d.unit_price, total: d.total,
    })) as POItem[]);
    if (!data?.length) setItems([blankItem()]);
    setModal(true);
  };

  const updateItem = (idx: number, patch: Partial<POItem>) => {
    setItems(prev => prev.map((it, i) => {
      if (i !== idx) return it;
      const next = { ...it, ...patch };
      next.total = Math.round((next.quantity || 0) * (next.unit_price || 0));
      return next;
    }));
  };
  const pickStockItem = (idx: number, stockId: string) => {
    const st = stockItems.find(s => s.id === stockId);
    if (!st) { updateItem(idx, { stock_item_id: null }); return; }
    updateItem(idx, {
      stock_item_id: st.id,
      description: st.designation + (st.reference ? ` (${st.reference})` : ''),
      unit_price: st.unit_price || 0,
    });
  };
  const addLine = () => setItems(p => [...p, blankItem()]);
  const removeLine = (idx: number) => setItems(p => p.length > 1 ? p.filter((_, i) => i !== idx) : p);

  const save = async () => {
    if (!user.company_id) { toast.error('Entreprise manquante'); return; }
    if (!form.supplier_id) { toast.error('Fournisseur requis'); return; }
    const validItems = items.filter(it => it.description.trim() && it.quantity > 0);
    if (!validItems.length) { toast.error('Au moins une ligne requise'); return; }

    let poId = editing?.id;
    if (!editing) {
      const { data: numRes, error: numErr } = await supabase.rpc('next_po_number', { _company_id: user.company_id });
      if (numErr) { toast.error(numErr.message); return; }
      const { data: created, error: insErr } = await supabase.from('purchase_orders').insert({
        company_id: user.company_id,
        supplier_id: form.supplier_id,
        number: numRes as string,
        status: form.status,
        order_date: form.order_date,
        expected_date: form.expected_date || null,
        subtotal, tax_rate: form.tax_rate, tax_amount: taxAmount, total,
        notes: form.notes || null,
        created_by: user.user_id,
      }).select('id').single();
      if (insErr) { toast.error(insErr.message); return; }
      poId = created!.id;
    } else {
      const { error: updErr } = await supabase.from('purchase_orders').update({
        supplier_id: form.supplier_id,
        status: form.status,
        order_date: form.order_date,
        expected_date: form.expected_date || null,
        subtotal, tax_rate: form.tax_rate, tax_amount: taxAmount, total,
        notes: form.notes || null,
      }).eq('id', poId!);
      if (updErr) { toast.error(updErr.message); return; }
      await supabase.from('purchase_order_items').delete().eq('purchase_order_id', poId!);
    }

    const payload = validItems.map(it => ({
      purchase_order_id: poId!,
      stock_item_id: it.stock_item_id,
      description: it.description,
      quantity: it.quantity,
      unit_price: it.unit_price,
      total: it.total,
    }));
    const { error: itErr } = await supabase.from('purchase_order_items').insert(payload);
    if (itErr) { toast.error(itErr.message); return; }

    toast.success(editing ? 'Bon de commande mis à jour' : 'Bon de commande créé');
    setModal(false); load();
  };

  const receive = async (o: PurchaseOrder) => {
    if (!confirm(`Réceptionner ${o.number} ? Cela mettra à jour le stock et créera une dépense.`)) return;
    const { error } = await supabase.rpc('receive_purchase_order', { _po_id: o.id });
    if (error) { toast.error(error.message); return; }
    toast.success('Réception enregistrée : stock et dépense mis à jour');
    load();
  };

  const cancel = async (o: PurchaseOrder) => {
    if (!confirm(`Annuler ${o.number} ?`)) return;
    const { error } = await supabase.from('purchase_orders').update({ status: 'annule' }).eq('id', o.id);
    if (error) { toast.error(error.message); return; }
    toast.success('BC annulé'); load();
  };

  const remove = async (o: PurchaseOrder) => {
    if (o.status === 'recu') { toast.error('Impossible de supprimer un BC réceptionné'); return; }
    if (!confirm(`Supprimer ${o.number} ?`)) return;
    const { error } = await supabase.from('purchase_orders').delete().eq('id', o.id);
    if (error) { toast.error(error.message); return; }
    toast.success('BC supprimé'); load();
  };

  if (loading) return <Loader />;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bons de commande</h1>
          <p className="page-subtitle">Achats fournisseurs · {totals.count} bon(s)</p>
        </div>
        {canEdit && (
          <button className="btn btn-primary" onClick={openCreate}>
            <Ico n="plus" /> Nouveau bon de commande
          </button>
        )}
      </div>

      <div className="stats-grid">
        <div className="stat-card"><div className="stat-label">Total commandé</div><div className="stat-value">{fC(totals.total)}</div></div>
        <div className="stat-card"><div className="stat-label">Réceptionné</div><div className="stat-value" style={{ color: 'hsl(var(--success))' }}>{fC(totals.recu)}</div></div>
        <div className="stat-card"><div className="stat-label">En cours</div><div className="stat-value" style={{ color: 'hsl(var(--warning))' }}>{fC(totals.encours)}</div></div>
        <div className="stat-card"><div className="stat-label">Fournisseurs actifs</div><div className="stat-value">{suppliers.length}</div></div>
      </div>

      <div className="toolbar" style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
        <select className="form-input" style={{ maxWidth: 200 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">Tous les statuts</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="card">
        <table className="data-table">
          <thead>
            <tr>
              <th>N°</th><th>Fournisseur</th><th>Date</th><th>Attendu le</th>
              <th>Statut</th><th style={{ textAlign: 'right' }}>Total TTC</th><th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24, color: 'hsl(var(--text3))' }}>Aucun bon de commande</td></tr>}
            {filtered.map(o => (
              <tr key={o.id}>
                <td style={{ fontWeight: 700 }}>{o.number}</td>
                <td>{o.suppliers?.name || '—'}</td>
                <td>{fD(o.order_date)}</td>
                <td>{fD(o.expected_date)}</td>
                <td><span style={{ color: STATUS_COLOR[o.status], fontWeight: 600 }}>{STATUS_LABEL[o.status]}</span></td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{fC(o.total)}</td>
                <td style={{ textAlign: 'right' }}>
                  {canEdit && o.status !== 'recu' && o.status !== 'annule' && (
                    <>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(o)} title="Modifier"><Ico n="edit" /></button>
                      <button className="btn btn-ghost btn-sm" onClick={() => receive(o)} title="Réceptionner" style={{ color: 'hsl(var(--success))' }}><Ico n="check" /></button>
                      <button className="btn btn-ghost btn-sm" onClick={() => cancel(o)} title="Annuler" style={{ color: 'hsl(var(--warning))' }}><Ico n="close" /></button>
                    </>
                  )}
                  {canEdit && o.status !== 'recu' && (
                    <button className="btn btn-ghost btn-sm" onClick={() => remove(o)} title="Supprimer" style={{ color: 'hsl(var(--danger))' }}><Ico n="trash" /></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing ? `Modifier ${editing.number}` : 'Nouveau bon de commande'}</h2>
              <button className="btn btn-ghost" onClick={() => setModal(false)}><Ico n="close" /></button>
            </div>
            <div className="modal-body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Fournisseur *</label>
                  <select className="form-input" value={form.supplier_id} onChange={e => setForm(p => ({ ...p, supplier_id: e.target.value }))}>
                    <option value="">— Choisir —</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Statut</label>
                  <select className="form-input" value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value as POStatus }))}>
                    <option value="brouillon">Brouillon</option>
                    <option value="envoye">Envoyé au fournisseur</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group"><label className="form-label">Date commande</label>
                  <input type="date" className="form-input" value={form.order_date} onChange={e => setForm(p => ({ ...p, order_date: e.target.value }))} />
                </div>
                <div className="form-group"><label className="form-label">Date attendue</label>
                  <input type="date" className="form-input" value={form.expected_date} onChange={e => setForm(p => ({ ...p, expected_date: e.target.value }))} />
                </div>
                <div className="form-group"><label className="form-label">TVA %</label>
                  <input type="number" className="form-input" value={form.tax_rate} onChange={e => setForm(p => ({ ...p, tax_rate: +e.target.value }))} />
                </div>
              </div>

              <h3 style={{ marginTop: 16 }}>Lignes</h3>
              <table className="data-table">
                <thead><tr>
                  <th style={{ width: 200 }}>Article stock</th><th>Description *</th>
                  <th style={{ width: 90 }}>Qté</th><th style={{ width: 120 }}>PU HT</th>
                  <th style={{ width: 120 }}>Total HT</th><th></th>
                </tr></thead>
                <tbody>
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td>
                        <select className="form-input" value={it.stock_item_id || ''} onChange={e => pickStockItem(idx, e.target.value)}>
                          <option value="">— Libre —</option>
                          {stockItems.map(s => <option key={s.id} value={s.id}>{s.designation}</option>)}
                        </select>
                      </td>
                      <td><input className="form-input" value={it.description} onChange={e => updateItem(idx, { description: e.target.value })} /></td>
                      <td><input type="number" step="0.01" className="form-input" value={it.quantity} onChange={e => updateItem(idx, { quantity: +e.target.value })} /></td>
                      <td><input type="number" className="form-input" value={it.unit_price} onChange={e => updateItem(idx, { unit_price: +e.target.value })} /></td>
                      <td style={{ fontWeight: 700 }}>{fC(it.total)}</td>
                      <td><button className="btn btn-ghost btn-sm" onClick={() => removeLine(idx)}><Ico n="trash" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="btn btn-secondary btn-sm" onClick={addLine} style={{ marginTop: 8 }}><Ico n="plus" /> Ajouter une ligne</button>

              <div style={{ marginTop: 16, textAlign: 'right' }}>
                <div>Sous-total HT : <strong>{fC(subtotal)}</strong></div>
                <div>TVA ({form.tax_rate}%) : <strong>{fC(taxAmount)}</strong></div>
                <div style={{ fontSize: 18, marginTop: 4 }}>Total TTC : <strong>{fC(total)}</strong></div>
              </div>

              <div className="form-group" style={{ marginTop: 12 }}>
                <label className="form-label">Notes</label>
                <textarea className="form-input" rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={save}>{editing ? 'Enregistrer' : 'Créer'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PurchaseOrdersPage;