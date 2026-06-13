import React, { useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';
import { useExpenses, type Expense } from '@/hooks/useExpenses';
import { useTreasury } from '@/hooks/useTreasury';

interface Props { user: AppUser; }

const STATUS_LABEL: Record<Expense['status'], string> = {
  brouillon: '📝 Brouillon', a_payer: '⏳ À payer', paye: '✅ Payée', rejete: '❌ Rejetée',
};
const STATUS_COLOR: Record<Expense['status'], string> = {
  brouillon: 'hsl(var(--text3))', a_payer: 'hsl(var(--warning))', paye: 'hsl(var(--success))', rejete: 'hsl(var(--danger))',
};
const RECUR_LABEL: Record<Expense['recurrence'], string> = {
  aucune: 'Aucune', mensuelle: 'Mensuelle', trimestrielle: 'Trimestrielle', annuelle: 'Annuelle',
};

const blankForm = () => ({
  category_id: '', supplier_id: '', treasury_account_id: '',
  number: '', title: '', description: '',
  expense_date: new Date().toISOString().slice(0, 10),
  due_date: '', paid_date: '',
  amount_ht: 0, tax_rate: 20, tax_amount: 0, amount_ttc: 0,
  status: 'brouillon' as Expense['status'],
  payment_method: 'virement',
  recurrence: 'aucune' as Expense['recurrence'],
  receipt_url: '' as string | null,
});

const ExpensesPage: React.FC<Props> = ({ user }) => {
  const { expenses, categories, suppliers, loading, reload } = useExpenses();
  const { accounts } = useTreasury();
  const [tab, setTab] = useState<'list' | 'categories' | 'suppliers'>('list');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState(blankForm());
  const [uploading, setUploading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [supModal, setSupModal] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', color: '#6366f1', icon: 'tag' });
  const [supForm, setSupForm] = useState({ name: '', contact_name: '', email: '', phone: '', siret: '', iban: '', notes: '' });

  const canEdit = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const filtered = useMemo(() => filterStatus ? expenses.filter(e => e.status === filterStatus) : expenses, [expenses, filterStatus]);
  const totals = useMemo(() => {
    const t = { total: 0, paid: 0, due: 0, count: filtered.length };
    for (const e of filtered) {
      t.total += e.amount_ttc;
      if (e.status === 'paye') t.paid += e.amount_ttc;
      if (e.status === 'a_payer') t.due += e.amount_ttc;
    }
    return t;
  }, [filtered]);

  const recompute = (ht: number, rate: number) => {
    const tax = Math.round((ht * rate) / 100);
    return { tax, ttc: ht + tax };
  };

  const openCreate = () => {
    setEditing(null); setForm(blankForm()); setModal(true);
  };
  const openEdit = (e: Expense) => {
    setEditing(e);
    setForm({
      category_id: e.category_id || '', supplier_id: e.supplier_id || '', treasury_account_id: e.treasury_account_id || '',
      number: e.number || '', title: e.title, description: e.description || '',
      expense_date: e.expense_date, due_date: e.due_date || '', paid_date: e.paid_date || '',
      amount_ht: e.amount_ht, tax_rate: e.tax_rate, tax_amount: e.tax_amount, amount_ttc: e.amount_ttc,
      status: e.status, payment_method: e.payment_method || 'virement',
      recurrence: e.recurrence, receipt_url: e.receipt_url,
    });
    setModal(true);
  };

  const uploadReceipt = async (file: File): Promise<string | null> => {
    if (!user.company_id) { toast.error('Aucune entreprise'); return null; }
    setUploading(true);
    const ext = file.name.split('.').pop() || 'bin';
    const path = `${user.company_id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('receipts').upload(path, file, { upsert: false, contentType: file.type });
    setUploading(false);
    if (error) { toast.error(error.message); return null; }
    return path;
  };

  const handleReceiptInput = async (file: File) => {
    const path = await uploadReceipt(file);
    if (!path) return;
    setForm(p => ({ ...p, receipt_url: path }));
    toast.success('Justificatif uploadé');

    // OCR via Lovable AI
    if (!file.type.startsWith('image/')) return;
    setOcrLoading(true);
    try {
      const dataUrl: string = await new Promise((res, rej) => {
        const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(file);
      });
      const { data, error } = await supabase.functions.invoke('ocr-receipt', { body: { image: dataUrl } });
      if (error) throw error;
      const d = (data?.data ?? {}) as Record<string, unknown>;
      const ht = typeof d.amount_ht === 'number' ? d.amount_ht : 0;
      const rate = typeof d.tax_rate === 'number' ? d.tax_rate : 20;
      const { tax, ttc } = recompute(ht, rate);
      setForm(p => ({
        ...p,
        title: (d.title as string) || (d.supplier_name as string) || p.title,
        number: (d.number as string) || p.number,
        expense_date: (d.expense_date as string) || p.expense_date,
        amount_ht: ht || p.amount_ht,
        tax_rate: rate,
        tax_amount: (typeof d.tax_amount === 'number' ? d.tax_amount : tax) || p.tax_amount,
        amount_ttc: (typeof d.amount_ttc === 'number' ? d.amount_ttc : ttc) || p.amount_ttc,
        payment_method: (d.payment_method as string) || p.payment_method,
      }));
      toast.success('Données extraites ✨');
    } catch (err) {
      toast.error('OCR indisponible — saisis manuellement');
      console.error(err);
    } finally {
      setOcrLoading(false);
    }
  };

  const save = async () => {
    if (!form.title) { toast.error('Titre requis'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise'); return; }
    const payload = {
      company_id: user.company_id,
      category_id: form.category_id || null,
      supplier_id: form.supplier_id || null,
      treasury_account_id: form.treasury_account_id || null,
      number: form.number || null,
      title: form.title,
      description: form.description || null,
      expense_date: form.expense_date,
      due_date: form.due_date || null,
      paid_date: form.status === 'paye' ? (form.paid_date || new Date().toISOString().slice(0, 10)) : null,
      amount_ht: form.amount_ht,
      tax_rate: form.tax_rate,
      tax_amount: form.tax_amount,
      amount_ttc: form.amount_ttc,
      status: form.status,
      payment_method: form.payment_method,
      recurrence: form.recurrence,
      receipt_url: form.receipt_url || null,
      created_by: user.user_id,
    };
    if (editing) {
      const { error } = await (supabase.from('expenses' as never) as any).update(payload).eq('id', editing.id);
      if (error) { toast.error(error.message); return; }
      toast.success('Dépense mise à jour');
    } else {
      const { error } = await (supabase.from('expenses' as never) as any).insert(payload);
      if (error) { toast.error(error.message); return; }
      toast.success('Dépense créée ✅');
    }
    setModal(false); setEditing(null); reload();
  };

  const remove = async (e: Expense) => {
    if (!confirm(`Supprimer la dépense "${e.title}" ?`)) return;
    const { error } = await (supabase.from('expenses' as never) as any).delete().eq('id', e.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Supprimée'); reload();
  };

  const viewReceipt = async (path: string) => {
    const { data, error } = await supabase.storage.from('receipts').createSignedUrl(path, 60);
    if (error) { toast.error(error.message); return; }
    window.open(data.signedUrl, '_blank');
  };

  const saveCat = async () => {
    if (!catForm.name || !user.company_id) return;
    const { error } = await (supabase.from('expense_categories' as never) as any).insert({ ...catForm, company_id: user.company_id });
    if (error) { toast.error(error.message); return; }
    toast.success('Catégorie créée'); setCatModal(false); setCatForm({ name: '', color: '#6366f1', icon: 'tag' }); reload();
  };
  const saveSup = async () => {
    if (!supForm.name || !user.company_id) return;
    const { error } = await (supabase.from('suppliers' as never) as any).insert({ ...supForm, company_id: user.company_id });
    if (error) { toast.error(error.message); return; }
    toast.success('Fournisseur créé'); setSupModal(false); setSupForm({ name: '', contact_name: '', email: '', phone: '', siret: '', iban: '', notes: '' }); reload();
  };

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Dépenses</div>
          <div style={{ fontSize: 13, color: 'hsl(var(--text3))', marginTop: 4 }}>
            {totals.count} dépense(s) • Total TTC : <strong>{fC(totals.total)}</strong>
            <span style={{ marginLeft: 10, color: 'hsl(var(--success))' }}>Payé : {fC(totals.paid)}</span>
            <span style={{ marginLeft: 10, color: 'hsl(var(--warning))' }}>À payer : {fC(totals.due)}</span>
          </div>
        </div>
        {canEdit && tab === 'list' && <button className="btn btn-primary btn-sm" onClick={openCreate}><Ico n="plus" size={13} /> Nouvelle dépense</button>}
        {canEdit && tab === 'categories' && <button className="btn btn-primary btn-sm" onClick={() => setCatModal(true)}><Ico n="plus" size={13} /> Catégorie</button>}
        {canEdit && tab === 'suppliers' && <button className="btn btn-primary btn-sm" onClick={() => setSupModal(true)}><Ico n="plus" size={13} /> Fournisseur</button>}
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 16, borderBottom: '1px solid hsl(var(--border2))' }}>
        {([['list', 'Dépenses'], ['categories', 'Catégories'], ['suppliers', 'Fournisseurs']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className="btn btn-ghost btn-sm"
            style={{ borderBottom: tab === id ? '2px solid hsl(var(--primary))' : '2px solid transparent', borderRadius: 0 }}>{label}</button>
        ))}
      </div>

      {tab === 'list' && (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <select className="form-select" style={{ maxWidth: 200 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="">Tous statuts</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="g-card"><div className="table-wrap"><table>
            <thead><tr>{['Date', 'N°', 'Titre', 'Fournisseur', 'Catégorie', 'TTC', 'Statut', 'Récurrence', 'Justif.', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{filtered.length === 0
              ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: 30, color: 'hsl(var(--text3))' }}>Aucune dépense</td></tr>
              : filtered.map(e => {
                const cat = categories.find(c => c.id === e.category_id);
                const sup = suppliers.find(s => s.id === e.supplier_id);
                return (
                  <tr key={e.id}>
                    <td style={{ fontSize: 12 }}>{fD(e.expense_date)}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{e.number || '—'}</td>
                    <td><div style={{ fontWeight: 600 }}>{e.title}</div>{e.description && <div style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{e.description.slice(0, 50)}</div>}</td>
                    <td style={{ fontSize: 12 }}>{sup?.name || '—'}</td>
                    <td>{cat ? <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 4, background: cat.color + '22', color: cat.color, fontSize: 11, fontWeight: 600 }}>{cat.name}</span> : '—'}</td>
                    <td style={{ fontWeight: 700 }}>{fC(e.amount_ttc)}</td>
                    <td><span style={{ color: STATUS_COLOR[e.status], fontSize: 12, fontWeight: 600 }}>{STATUS_LABEL[e.status]}</span></td>
                    <td style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{RECUR_LABEL[e.recurrence]}</td>
                    <td>{e.receipt_url ? <button className="icon-btn" onClick={() => viewReceipt(e.receipt_url!)} title="Voir"><Ico n="documents" size={13} /></button> : '—'}</td>
                    <td style={{ display: 'flex', gap: 4 }}>
                      {canEdit && <button className="icon-btn" onClick={() => openEdit(e)}><Ico n="edit" size={12} /></button>}
                      {canEdit && <button className="icon-btn" onClick={() => remove(e)}><Ico n="trash" size={12} /></button>}
                    </td>
                  </tr>
                );
              })}</tbody>
          </table></div></div>
        </>
      )}

      {tab === 'categories' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 12 }}>
          {categories.length === 0 && <div className="g-card" style={{ gridColumn: '1/-1', textAlign: 'center', padding: 30, color: 'hsl(var(--text3))' }}>Aucune catégorie</div>}
          {categories.map(c => (
            <div key={c.id} className="g-card" style={{ padding: 14, borderLeft: `3px solid ${c.color}` }}>
              <div style={{ fontWeight: 700 }}>{c.name}</div>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>
                {expenses.filter(e => e.category_id === c.id).length} dépense(s)
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="g-card"><div className="table-wrap"><table>
          <thead><tr>{['Nom', 'Contact', 'Email', 'Téléphone', 'SIRET', 'Total dépenses'].map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{suppliers.length === 0
            ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: 30, color: 'hsl(var(--text3))' }}>Aucun fournisseur</td></tr>
            : suppliers.map(s => {
              const tot = expenses.filter(e => e.supplier_id === s.id).reduce((a, e) => a + e.amount_ttc, 0);
              return (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.name}</td>
                  <td>{s.contact_name || '—'}</td>
                  <td style={{ fontSize: 12 }}>{s.email || '—'}</td>
                  <td style={{ fontSize: 12 }}>{s.phone || '—'}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.siret || '—'}</td>
                  <td style={{ fontWeight: 700 }}>{fC(tot)}</td>
                </tr>
              );
            })}</tbody>
        </table></div></div>
      )}

      {/* Expense modal */}
      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 700 }}>
            <div className="modal-header">
              <div className="modal-title">{editing ? 'Modifier la dépense' : 'Nouvelle dépense'}</div>
              <button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button>
            </div>

            <div className="form-group">
              <label className="form-label">📎 Justificatif (photo/PDF) — OCR auto sur image</label>
              <input type="file" accept="image/*,application/pdf" className="form-input" onChange={e => { const f = e.target.files?.[0]; if (f) handleReceiptInput(f); }} />
              {uploading && <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>⏳ Upload…</div>}
              {ocrLoading && <div style={{ fontSize: 12, color: 'hsl(var(--primary))', marginTop: 4 }}>✨ Analyse IA en cours…</div>}
              {form.receipt_url && !uploading && <div style={{ fontSize: 12, color: 'hsl(var(--success))', marginTop: 4 }}>✅ Justificatif attaché</div>}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Titre *</label><input className="form-input" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">N° facture</label><input className="form-input" value={form.number} onChange={e => setForm(p => ({ ...p, number: e.target.value }))} /></div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Catégorie</label>
                <select className="form-select" value={form.category_id} onChange={e => setForm(p => ({ ...p, category_id: e.target.value }))}>
                  <option value="">—</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Fournisseur</label>
                <select className="form-select" value={form.supplier_id} onChange={e => setForm(p => ({ ...p, supplier_id: e.target.value }))}>
                  <option value="">—</option>
                  {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Date</label><input type="date" className="form-input" value={form.expense_date} onChange={e => setForm(p => ({ ...p, expense_date: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Échéance</label><input type="date" className="form-input" value={form.due_date} onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Date paiement</label><input type="date" className="form-input" value={form.paid_date} onChange={e => setForm(p => ({ ...p, paid_date: e.target.value }))} /></div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">HT</label>
                <input type="number" className="form-input" value={form.amount_ht}
                  onChange={e => { const ht = +e.target.value; const { tax, ttc } = recompute(ht, form.tax_rate); setForm(p => ({ ...p, amount_ht: ht, tax_amount: tax, amount_ttc: ttc })); }} />
              </div>
              <div className="form-group"><label className="form-label">TVA %</label>
                <input type="number" className="form-input" value={form.tax_rate}
                  onChange={e => { const r = +e.target.value; const { tax, ttc } = recompute(form.amount_ht, r); setForm(p => ({ ...p, tax_rate: r, tax_amount: tax, amount_ttc: ttc })); }} />
              </div>
              <div className="form-group"><label className="form-label">TVA</label><input type="number" className="form-input" value={form.tax_amount} onChange={e => setForm(p => ({ ...p, tax_amount: +e.target.value, amount_ttc: form.amount_ht + +e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">TTC</label><input type="number" className="form-input" value={form.amount_ttc} onChange={e => setForm(p => ({ ...p, amount_ttc: +e.target.value }))} /></div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Statut</label>
                <select className="form-select" value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value as Expense['status'] }))}>
                  {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Mode paiement</label>
                <select className="form-select" value={form.payment_method} onChange={e => setForm(p => ({ ...p, payment_method: e.target.value }))}>
                  {['especes', 'virement', 'cheque', 'carte', 'mobile_money', 'prelevement', 'autre'].map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Compte trésorerie</label>
                <select className="form-select" value={form.treasury_account_id} onChange={e => setForm(p => ({ ...p, treasury_account_id: e.target.value }))}>
                  <option value="">— (si payé)</option>
                  {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group"><label className="form-label">Récurrence</label>
              <select className="form-select" value={form.recurrence} onChange={e => setForm(p => ({ ...p, recurrence: e.target.value as Expense['recurrence'] }))}>
                {Object.entries(RECUR_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>

            <div className="form-group"><label className="form-label">Description</label><textarea className="form-input" rows={2} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} /></div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={save} disabled={uploading || ocrLoading}><Ico n="check" size={13} /> {editing ? 'Mettre à jour' : 'Créer'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Category modal */}
      {catModal && (
        <div className="overlay" onClick={() => setCatModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header"><div className="modal-title">Nouvelle catégorie</div><button className="icon-btn" onClick={() => setCatModal(false)}><Ico n="x" size={16} /></button></div>
            <div className="form-group"><label className="form-label">Nom *</label><input className="form-input" value={catForm.name} onChange={e => setCatForm(p => ({ ...p, name: e.target.value }))} /></div>
            <div className="form-group"><label className="form-label">Couleur</label><input type="color" className="form-input" value={catForm.color} onChange={e => setCatForm(p => ({ ...p, color: e.target.value }))} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setCatModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={saveCat}>Créer</button>
            </div>
          </div>
        </div>
      )}

      {/* Supplier modal */}
      {supModal && (
        <div className="overlay" onClick={() => setSupModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="modal-header"><div className="modal-title">Nouveau fournisseur</div><button className="icon-btn" onClick={() => setSupModal(false)}><Ico n="x" size={16} /></button></div>
            <div className="form-group"><label className="form-label">Nom *</label><input className="form-input" value={supForm.name} onChange={e => setSupForm(p => ({ ...p, name: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Contact</label><input className="form-input" value={supForm.contact_name} onChange={e => setSupForm(p => ({ ...p, contact_name: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Téléphone</label><input className="form-input" value={supForm.phone} onChange={e => setSupForm(p => ({ ...p, phone: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Email</label><input className="form-input" value={supForm.email} onChange={e => setSupForm(p => ({ ...p, email: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">SIRET</label><input className="form-input" value={supForm.siret} onChange={e => setSupForm(p => ({ ...p, siret: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label className="form-label">IBAN</label><input className="form-input" value={supForm.iban} onChange={e => setSupForm(p => ({ ...p, iban: e.target.value }))} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setSupModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={saveSup}>Créer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExpensesPage;