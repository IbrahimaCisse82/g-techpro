import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

type DocumentRow = Tables<'documents'> & {
  clients: { raison_sociale: string } | null;
};

interface LineItemForm {
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

const DocumentsPage: React.FC<Props> = ({ user }) => {
  const [items, setItems] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModal, setCreateModal] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [payFilter, setPayFilter] = useState('all');
  const [clients, setClients] = useState<{ id: string; raison_sociale: string }[]>([]);
  const [form, setForm] = useState<{
    type: string; client_id: string; issue_date: string;
    tax_rate: number; discount_amount: number; notes: string;
    line_items: LineItemForm[];
  }>({ type: 'devis', client_id: '', issue_date: '', tax_rate: 18, discount_amount: 0, notes: '', line_items: [{ description: '', quantity: 1, unit: 'u', unit_price: 0 }] });
  const canCreate = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = async () => {
    const { data } = await supabase.from('documents').select('*, clients(raison_sociale)').order('created_at', { ascending: false });
    setItems((data || []) as DocumentRow[]);
    const { data: cl } = await supabase.from('clients').select('id, raison_sociale');
    setClients(cl || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const subtotal = form.line_items.reduce((s, l) => s + (Number(l.quantity || 0) * Number(l.unit_price || 0)), 0);
  const taxAmount = Math.round((subtotal - Number(form.discount_amount || 0)) * Number(form.tax_rate || 0) / 100);
  const total = subtotal - Number(form.discount_amount || 0) + taxAmount;

  const addLine = () => setForm(p => ({ ...p, line_items: [...p.line_items, { description: '', quantity: 1, unit: 'u', unit_price: 0 }] }));
  const removeLine = (i: number) => setForm(p => ({ ...p, line_items: p.line_items.filter((_, idx) => idx !== i) }));
  const updateLine = (i: number, k: keyof LineItemForm, v: string | number) => setForm(p => ({ ...p, line_items: p.line_items.map((l, idx) => idx === i ? { ...l, [k]: v } : l) }));

  const nextNum = () => (form.type === 'devis' ? 'DEV' : 'FAC') + '-' + new Date().getFullYear() + '-' + String(items.length + 1).padStart(3, '0');

  const save = async () => {
    if (!form.client_id || form.line_items.every(l => !l.description)) { toast.error('Client et au moins une ligne requise'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    const docNum = nextNum();
    const { data: doc, error } = await supabase.from('documents').insert({
      company_id: user.company_id, number: docNum, type: form.type as Tables<'documents'>['type'],
      client_id: form.client_id, subtotal, tax_rate: form.tax_rate,
      tax_amount: taxAmount, total, discount_amount: form.discount_amount,
      notes: form.notes, issue_date: form.issue_date || new Date().toISOString().slice(0, 10),
    }).select().single();

    if (error || !doc) { toast.error('Erreur: ' + (error?.message || '')); return; }

    const lineInserts = form.line_items.filter(l => l.description).map(l => ({
      document_id: doc.id, description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price
    }));
    if (lineInserts.length > 0) await supabase.from('line_items').insert(lineInserts);

    toast.success('Document créé'); setCreateModal(false);
    setForm({ type: 'devis', client_id: '', issue_date: '', tax_rate: 18, discount_amount: 0, notes: '', line_items: [{ description: '', quantity: 1, unit: 'u', unit_price: 0 }] });
    load();
  };

  const filtered = items.filter(d => {
    if (typeFilter !== 'all' && d.type !== typeFilter) return false;
    if (payFilter !== 'all' && d.payment_status !== payFilter) return false;
    return true;
  });

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Documents ({filtered.length})</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {canCreate && <button className="btn btn-primary btn-sm" onClick={() => setCreateModal(true)}><Ico n="plus" size={13} /> Nouveau document</button>}
        </div>
      </div>

      <div className="g-card">
        <div style={{ padding: '12px 16px', borderBottom: '1px solid hsl(var(--border))', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['all', 'facture', 'devis', 'avoir'].map(t => (
            <button key={t} className={`filter-btn${typeFilter === t ? ' active' : ''}`} onClick={() => setTypeFilter(t)}>
              {{ all: 'Tous', facture: 'Factures', devis: 'Devis', avoir: 'Avoirs' }[t]}
            </button>
          ))}
          <div style={{ width: 1, background: 'hsl(var(--border))', margin: '0 4px' }} />
          {['all', 'paye', 'en_attente', 'accepte'].map(t => (
            <button key={t} className={`filter-btn${payFilter === t ? ' active' : ''}`} onClick={() => setPayFilter(t)}>
              {{ all: 'Tout statut', paye: 'Payé', en_attente: 'En attente', accepte: 'Accepté' }[t]}
            </button>
          ))}
        </div>
        <div className="table-wrap"><table>
          <thead><tr>{['N°', 'Type', 'Client', 'TTC', 'Paiement', 'Date'].map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{filtered.map(d => (
            <tr key={d.id}>
              <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--primary))', whiteSpace: 'nowrap' }}>{d.number}</td>
              <td><StatusBadge status={d.type} /></td>
              <td>{d.clients?.raison_sociale || '—'}</td>
              <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fC(d.total)}</td>
              <td><StatusBadge status={d.payment_status} /></td>
              <td style={{ color: 'hsl(var(--text2))', fontSize: 12, whiteSpace: 'nowrap' }}>{fD(d.issue_date)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>

      {createModal && (
        <div className="overlay" onClick={() => setCreateModal(false)}>
          <div className="modal" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header"><div className="modal-title">Nouveau document</div><button className="icon-btn" onClick={() => setCreateModal(false)}><Ico n="x" size={16} /></button></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Type</label><select className="form-select" value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}><option value="devis">Devis</option><option value="facture">Facture</option></select></div>
              <div className="form-group"><label className="form-label">Client *</label><select className="form-select" value={form.client_id} onChange={e => setForm(p => ({ ...p, client_id: e.target.value }))}><option value="">Sélectionner...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.raison_sociale}</option>)}</select></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Date</label><input className="form-input" type="date" value={form.issue_date} onChange={e => setForm(p => ({ ...p, issue_date: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">TVA %</label><input className="form-input" type="number" value={form.tax_rate} onChange={e => setForm(p => ({ ...p, tax_rate: Number(e.target.value) || 0 }))} /></div>
            </div>
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label className="form-label" style={{ margin: 0 }}>Lignes</label>
                <button className="btn btn-ghost btn-sm" onClick={addLine}><Ico n="plus" size={12} /> Ajouter</button>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr>{['Description', 'Qté', 'P.U. FCFA', 'Total', ''].map(c => <th key={c} style={{ fontSize: 10, color: 'hsl(var(--text3))', padding: '4px 6px', textAlign: 'left' }}>{c}</th>)}</tr></thead>
                <tbody>{form.line_items.map((l, i) => (
                  <tr key={i}>
                    <td style={{ padding: '3px 4px' }}><input className="form-input" style={{ fontSize: 12, padding: '5px 8px' }} placeholder="Description..." value={l.description} onChange={e => updateLine(i, 'description', e.target.value)} /></td>
                    <td style={{ padding: '3px 4px', width: 60 }}><input className="form-input" style={{ fontSize: 12, padding: '5px 8px' }} type="number" min={1} value={l.quantity} onChange={e => updateLine(i, 'quantity', Number(e.target.value) || 1)} /></td>
                    <td style={{ padding: '3px 4px', width: 110 }}><input className="form-input" style={{ fontSize: 12, padding: '5px 8px' }} type="number" min={0} value={l.unit_price} onChange={e => updateLine(i, 'unit_price', Number(e.target.value) || 0)} /></td>
                    <td style={{ padding: '3px 8px', fontSize: 12, fontWeight: 600, color: 'hsl(var(--text2))', whiteSpace: 'nowrap' }}>{(Number(l.quantity || 0) * Number(l.unit_price || 0)).toLocaleString('fr-FR')}</td>
                    <td style={{ padding: '3px 4px' }}>{form.line_items.length > 1 && <button className="icon-btn" style={{ padding: 4 }} onClick={() => removeLine(i)}><Ico n="x" size={12} /></button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div style={{ background: 'hsl(var(--surface2))', borderRadius: 7, padding: '10px 12px', fontSize: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>Sous-total HT<strong>{subtotal.toLocaleString('fr-FR')} FCFA</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>TVA {form.tax_rate}%<span style={{ color: 'hsl(var(--text2))' }}>{taxAmount.toLocaleString('fr-FR')} FCFA</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'hsl(var(--primary))' }}>TOTAL TTC<span>{total.toLocaleString('fr-FR')} FCFA</span></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setCreateModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={save}><Ico n="check" size={13} /> Créer le document</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentsPage;
