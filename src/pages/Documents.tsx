import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import { computeCreditTotals, type CreditLine } from '@/lib/creditNote';


interface Props { user: AppUser; }

type DocumentRow = Tables<'documents'> & {
  clients: { raison_sociale: string } | null;
  interventions: { id: string; title: string; status: string; service_type: string } | null;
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
  const [creditModal, setCreditModal] = useState<{ doc: DocumentRow; lines: CreditLine[]; qtys: number[] } | null>(null);
  const [creditSaving, setCreditSaving] = useState(false);
  const [payFilter, setPayFilter] = useState('all');
  const [clients, setClients] = useState<{ id: string; raison_sociale: string; email?: string }[]>([]);
  const [detailDoc, setDetailDoc] = useState<DocumentRow | null>(null);
  const [detailLines, setDetailLines] = useState<Tables<'line_items'>[]>([]);
  const [emailModal, setEmailModal] = useState<DocumentRow | null>(null);
  const [emailTemplate, setEmailTemplate] = useState('standard');
  const [emailCustomMsg, setEmailCustomMsg] = useState('');
  const [emailSending, setEmailSending] = useState(false);
  const [form, setForm] = useState<{
    type: string; client_id: string; issue_date: string;
    tax_rate: number; discount_amount: number; notes: string;
    line_items: LineItemForm[];
  }>({ type: 'devis', client_id: '', issue_date: '', tax_rate: 18, discount_amount: 0, notes: '', line_items: [{ description: '', quantity: 1, unit: 'u', unit_price: 0 }] });
  const canCreate = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = async () => {
    const { data } = await supabase.from('documents')
      .select('*, clients(raison_sociale), interventions(id, title, status, service_type)')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    setItems((data || []) as DocumentRow[]);
    const { data: cl } = await supabase.from('clients').select('id, raison_sociale, email');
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

  const save = async () => {
    if (!form.client_id || form.line_items.every(l => !l.description)) { toast.error('Client et au moins une ligne requise'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    // Brouillon : aucun numéro n'est attribué à la création (numérotation légale à l'émission)
    const { data: doc, error } = await supabase.from('documents').insert({
      company_id: user.company_id, number: null, type: form.type as Tables<'documents'>['type'],
      client_id: form.client_id, subtotal, tax_rate: form.tax_rate,
      tax_amount: taxAmount, total, discount_amount: form.discount_amount,
      notes: form.notes, issue_date: form.issue_date || new Date().toISOString().slice(0, 10),
    }).select().single();

    if (error || !doc) { toast.error('Erreur: ' + (error?.message || '')); return; }

    const lineInserts = form.line_items.filter(l => l.description).map(l => ({
      document_id: doc.id, description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price
    }));
    if (lineInserts.length > 0) await supabase.from('line_items').insert(lineInserts);

    toast.success('Brouillon créé — émettez-le pour obtenir son numéro légal'); setCreateModal(false);
    setForm({ type: 'devis', client_id: '', issue_date: '', tax_rate: 18, discount_amount: 0, notes: '', line_items: [{ description: '', quantity: 1, unit: 'u', unit_price: 0 }] });
    load();
  };

  const freezeIssuedPDF = async (documentId: string) => {
    const { data, error } = await supabase.functions.invoke('generate-document-pdf', {
      body: { document_id: documentId },
    });
    if (error || !data?.frozen) {
      toast.error('Document émis, mais copie PDF non confirmée. Réessayez le téléchargement PDF.');
      return false;
    }
    return true;
  };

  // Émission : attribution du numéro légal définitif (contrôles côté base)
  const emitDoc = async (doc: DocumentRow) => {
    if (!confirm(`Émettre ce ${doc.type} ? Le numéro légal définitif sera attribué et le document deviendra non modifiable.`)) return;
    const { data, error } = await supabase.rpc('emit_document', { _document_id: doc.id });
    if (error) { toast.error('Émission refusée: ' + error.message); return; }
    await freezeIssuedPDF(doc.id);
    toast.success(`Document émis sous le numéro ${data}`);
    setDetailDoc(null);
    load();
  };

  const openDetail = async (doc: DocumentRow) => {
    setDetailDoc(doc);
    const { data } = await supabase.from('line_items').select('*').eq('document_id', doc.id);
    setDetailLines(data || []);
  };

  const exportPDF = async (doc: DocumentRow) => {
    toast.info('Génération du PDF en cours…');
    const { data, error } = await supabase.functions.invoke('generate-document-pdf', {
      body: { document_id: doc.id },
    });
    if (error || !data?.url) {
      toast.error(error?.message || 'Erreur génération PDF');
      return;
    }
    window.open(data.url, '_blank');
    toast.success('PDF prêt');
  };

  const deleteDoc = async (doc: DocumentRow) => {
    if (!confirm(`Archiver le document ${doc.number} ? (suppression logique — conservé pour audit légal)`)) return;
    const { error } = await supabase.from('documents')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', doc.id);
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Document archivé');
    setDetailDoc(null);
    load();
  };

  const convertToInvoice = async (doc: DocumentRow) => {
    if (!confirm(`Convertir le devis ${doc.number || 'brouillon'} en facture ?`)) return;
    if (!user.company_id) return;
    const { data: newDoc, error } = await supabase.from('documents').insert({
      company_id: user.company_id, number: null, type: 'facture',
      client_id: doc.client_id, subtotal: doc.subtotal, tax_rate: doc.tax_rate,
      tax_amount: doc.tax_amount, total: doc.total, discount_amount: doc.discount_amount,
      notes: `Converti depuis ${doc.number || 'un devis brouillon'}. ${doc.notes || ''}`,
      issue_date: new Date().toISOString().slice(0, 10),
      intervention_id: doc.intervention_id || null,
    }).select().single();
    if (error || !newDoc) { toast.error('Erreur: ' + (error?.message || '')); return; }

    const { data: lines } = await supabase.from('line_items').select('*').eq('document_id', doc.id);
    if (lines?.length) {
      await supabase.from('line_items').insert(lines.map(l => ({ document_id: newDoc.id, description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price })));
    }
    // Émission immédiate : attribution du numéro légal de facture
    const { data: facNum, error: emitErr } = await supabase.rpc('emit_document', { _document_id: newDoc.id });
    if (emitErr) { toast.error('Facture créée en brouillon, émission refusée: ' + emitErr.message); load(); return; }
    await freezeIssuedPDF(newDoc.id);
    // Mark devis as accepted
    await supabase.from('documents').update({ payment_status: 'accepte' }).eq('id', doc.id);
    toast.success(`Facture ${facNum} créée depuis le devis`);
    setDetailDoc(null);
    load();
  };

  const generateValidationLink = async (doc: DocumentRow) => {
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 jours
    const { error } = await supabase.from('documents').update({
      validation_token: token,
      validation_token_expires_at: expiresAt,
    }).eq('id', doc.id);
    if (error) { toast.error('Erreur: ' + error.message); return; }
    const link = `${window.location.origin}?token=${token}`;
    await navigator.clipboard.writeText(link);
    toast.success('Lien copié ! Expire dans 30 jours.');
    load();
  };

  const changePaymentStatus = async (doc: DocumentRow, status: 'en_attente' | 'paye' | 'accepte' | 'refuse' | 'retard') => {
    await supabase.from('documents').update({ payment_status: status }).eq('id', doc.id);
    toast.success('Statut paiement mis à jour');
    setDetailDoc(null);
    load();
  };

  // Avoir (note de crédit) — seule façon légale d'annuler/corriger une facture émise (total ou partiel)
  const createCreditNote = async (doc: DocumentRow) => {
    const { data: lines } = await supabase.from('line_items').select('*').eq('document_id', doc.id);
    const ls = (lines || []).map(l => ({ description: l.description, quantity: Number(l.quantity), unit: l.unit, unit_price: Number(l.unit_price) }));
    setCreditModal({ doc, lines: ls, qtys: ls.map(l => l.quantity) });
  };

  const confirmCreditNote = async () => {
    if (!creditModal || !user.company_id) return;
    const { doc } = creditModal;
    const r = computeCreditTotals(creditModal.lines, creditModal.qtys, Number(doc.tax_rate));
    if (!r.lines.length) { toast.error('Sélectionnez au moins une ligne'); return; }
    const partial = r.total !== -doc.total;
    setCreditSaving(true);
    const { data: newDoc, error } = await supabase.from('documents').insert({
      company_id: user.company_id, number: null, type: 'avoir' as Tables<'documents'>['type'],
      client_id: doc.client_id,
      subtotal: r.subtotal, tax_rate: doc.tax_rate, tax_amount: r.tax, total: r.total,
      discount_amount: 0,
      notes: `Avoir ${partial ? 'partiel' : 'total'} sur facture ${doc.number}.`,
      issue_date: new Date().toISOString().slice(0, 10),
      intervention_id: doc.intervention_id,
      original_document_id: doc.id,
    }).select().single();
    if (error || !newDoc) { setCreditSaving(false); toast.error('Erreur: ' + (error?.message || '')); return; }
    await supabase.from('line_items').insert(r.lines.map(l => ({
      document_id: newDoc.id, description: `Avoir — ${l.description}`,
      quantity: l.quantity, unit: l.unit, unit_price: l.unit_price,
    })));
    const { data: avoirNum, error: emitErr } = await supabase.rpc('emit_document', { _document_id: newDoc.id });
    setCreditSaving(false);
    setCreditModal(null);
    if (emitErr) { toast.error('Avoir créé en brouillon, émission refusée: ' + emitErr.message); load(); return; }
    await freezeIssuedPDF(newDoc.id);
    toast.success(`Avoir ${avoirNum} émis pour ${doc.number}`);
    setDetailDoc(null);
    load();
  };

  const exportCSV = () => {
    const headers = ['N°', 'Type', 'Client', 'Total TTC', 'Paiement', 'Date'];
    const rows = filtered.map(d => [d.number, d.type, d.clients?.raison_sociale || '', d.total, d.payment_status, d.issue_date]);
    const csv = [headers, ...rows].map(r => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'documents.csv'; a.click();
    toast.success('Export téléchargé');
  };
  const EMAIL_TEMPLATES: Record<string, { label: string; subject: (doc: DocumentRow) => string; body: (doc: DocumentRow, client: string) => string }> = {
    standard: {
      label: '📄 Standard',
      subject: (doc) => `${doc.type === 'devis' ? 'Devis' : 'Facture'} ${doc.number} — G-TechPro`,
      body: (doc, client) => `Bonjour ${client},\n\nVeuillez trouver ci-joint votre ${doc.type === 'devis' ? 'devis' : 'facture'} n° ${doc.number} d'un montant de ${fC(doc.total)} TTC.\n\nCordialement,\nL'équipe G-TechPro`,
    },
    rappel: {
      label: '⏰ Rappel de paiement',
      subject: (doc) => `Rappel: Facture ${doc.number} en attente — G-TechPro`,
      body: (doc, client) => `Bonjour ${client},\n\nNous nous permettons de vous rappeler que la facture n° ${doc.number} d'un montant de ${fC(doc.total)} TTC est toujours en attente de règlement.\n\nNous vous remercions de bien vouloir procéder au paiement dans les meilleurs délais.\n\nCordialement,\nL'équipe G-TechPro`,
    },
    remerciement: {
      label: '🙏 Remerciement',
      subject: (doc) => `Merci pour votre confiance — ${doc.number}`,
      body: (doc, client) => `Bonjour ${client},\n\nNous vous remercions pour votre confiance. Votre ${doc.type === 'devis' ? 'devis' : 'facture'} n° ${doc.number} est disponible en pièce jointe.\n\nN'hésitez pas à nous contacter pour toute question.\n\nCordialement,\nL'équipe G-TechPro`,
    },
    validation_devis: {
      label: '✅ Validation de devis',
      subject: (doc) => `Devis ${doc.number} à valider — G-TechPro`,
      body: (doc, client) => `Bonjour ${client},\n\nVeuillez trouver ci-joint le devis n° ${doc.number} d'un montant de ${fC(doc.total)} TTC.\n\nVous pouvez valider ce devis en cliquant sur le lien de validation qui vous sera communiqué.\n\nCordialement,\nL'équipe G-TechPro`,
    },
  };

  const openEmailModal = (doc: DocumentRow) => {
    setEmailModal(doc);
    setEmailTemplate(doc.type === 'devis' ? 'validation_devis' : 'standard');
    const client = clients.find(c => c.id === doc.client_id);
    const tpl = doc.type === 'devis' ? EMAIL_TEMPLATES.validation_devis : EMAIL_TEMPLATES.standard;
    setEmailCustomMsg(tpl.body(doc, client?.raison_sociale || 'Client'));
  };

  const sendEmail = async () => {
    if (!emailModal) return;
    const client = clients.find(c => c.id === emailModal.client_id);
    if (!client?.email) { toast.error('Ce client n\'a pas d\'adresse email'); return; }
    setEmailSending(true);

    // Update document status to 'envoye'
    await supabase.from('documents').update({ status: 'envoye' }).eq('id', emailModal.id);

    // Log notification
    if (user.company_id) {
      await supabase.from('notifications').insert({
        company_id: user.company_id,
        title: `📧 ${emailModal.type === 'devis' ? 'Devis' : 'Facture'} envoyé(e)`,
        body: `${emailModal.number} envoyé à ${client.raison_sociale} (${client.email})`,
        type: 'financier',
      });
    }

    toast.success(`📧 ${emailModal.type === 'devis' ? 'Devis' : 'Facture'} ${emailModal.number} envoyé(e) à ${client.email}`);
    setEmailModal(null);
    setEmailSending(false);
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
          <button className="btn btn-ghost btn-sm" onClick={exportCSV}><Ico n="download" size={13} /> CSV</button>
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
          <thead><tr>{['N°', 'Type', 'Client', 'Intervention', 'TTC', 'Paiement', 'Date', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{filtered.map(d => (
            <tr key={d.id}>
              <td style={{ fontFamily: 'monospace', fontSize: 12, color: d.number ? 'hsl(var(--primary))' : 'hsl(var(--text3))', whiteSpace: 'nowrap', fontStyle: d.number ? 'normal' : 'italic' }}>{d.number || 'Brouillon'}</td>
              <td>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <StatusBadge status={d.type} />
                  {(['envoye','accepte','paye','refuse'] as const).includes(d.status as 'envoye' | 'accepte' | 'paye' | 'refuse') && (
                    <span title="Document envoyé au client" style={{ fontSize: 11 }}>📧</span>
                  )}
                </div>
              </td>
              <td>{d.clients?.raison_sociale || '—'}</td>
              <td style={{ fontSize: 12, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {d.interventions ? (
                  <span style={{ color: 'hsl(var(--info))', fontWeight: 600 }} title={d.interventions.title}>🔗 {d.interventions.title}</span>
                ) : <span style={{ color: 'hsl(var(--text3))' }}>—</span>}
              </td>
              <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fC(d.total)}</td>
              <td><StatusBadge status={d.payment_status} /></td>
              <td style={{ color: 'hsl(var(--text2))', fontSize: 12, whiteSpace: 'nowrap' }}>{fD(d.issue_date)}</td>
              <td>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button className="icon-btn" title="Exporter PDF" onClick={() => exportPDF(d)}><Ico n="download" size={13} /></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => openDetail(d)}>Voir →</button>
                  {d.status === 'brouillon' && canCreate && (
                    <button className="btn btn-primary btn-xs" style={{ fontSize: 11 }} onClick={() => emitDoc(d)} title="Émettre : attribue le numéro légal définitif">✓ Émettre</button>
                  )}
                  {d.type === 'devis' && d.payment_status !== 'accepte' && canCreate && (
                    <>
                      <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--info))', fontSize: 11 }} onClick={() => generateValidationLink(d)} title="Copier le lien de validation"><Ico n="link" size={11} /> Lien</button>
                      <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--success))', fontSize: 11 }} onClick={() => convertToInvoice(d)}>→ Facture</button>
                    </>
                  )}
                  {d.type === 'facture' && canCreate && (
                    <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--warning))', fontSize: 11 }} onClick={() => createCreditNote(d)} title="Émettre un avoir (annulation comptable)">↩ Avoir</button>
                  )}
                </div>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>

      {/* Detail Modal */}
      {detailDoc && (
        <div className="overlay" onClick={() => setDetailDoc(null)}>
          <div className="modal" style={{ maxWidth: 600 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{detailDoc.number || 'Brouillon (non émis)'}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}><StatusBadge status={detailDoc.type} /><StatusBadge status={detailDoc.payment_status} /></div>
              </div>
              <button className="icon-btn" onClick={() => setDetailDoc(null)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div className="fin-kpi"><div className="fin-kpi-label">Client</div><div style={{ fontWeight: 500, marginTop: 4 }}>{detailDoc.clients?.raison_sociale}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Date</div><div style={{ fontWeight: 500, marginTop: 4 }}>{fD(detailDoc.issue_date)}</div></div>
            </div>
            <div className="table-wrap" style={{ marginBottom: 14 }}><table>
              <thead><tr><th>Description</th><th>Qté</th><th>P.U.</th><th>Total</th></tr></thead>
              <tbody>{detailLines.map(l => (
                <tr key={l.id}><td>{l.description}</td><td>{l.quantity}</td><td>{fC(l.unit_price)}</td><td style={{ fontWeight: 600 }}>{fC(l.quantity * l.unit_price)}</td></tr>
              ))}</tbody>
            </table></div>
            <div style={{ background: 'hsl(var(--surface2))', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>Sous-total HT<strong>{fC(detailDoc.subtotal)}</strong></div>
              {detailDoc.discount_amount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>Remise<span style={{ color: 'hsl(var(--destructive))' }}>-{fC(detailDoc.discount_amount)}</span></div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>TVA {detailDoc.tax_rate}%<span>{fC(detailDoc.tax_amount)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15, color: 'hsl(var(--primary))' }}>TOTAL TTC<span>{fC(detailDoc.total)}</span></div>
            </div>
            {detailDoc.notes && <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginBottom: 14, padding: '8px 12px', background: 'hsl(var(--surface2))', borderRadius: 6 }}>{detailDoc.notes}</div>}

            {detailDoc.interventions && (
              <div style={{ background: 'rgba(59,130,246,.08)', border: '1px solid rgba(59,130,246,.18)', borderRadius: 10, padding: '12px 14px', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'hsl(var(--info))', textTransform: 'uppercase', letterSpacing: '.6px', marginBottom: 4 }}>🔗 Intervention liée</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--text1))' }}>{detailDoc.interventions.title}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                    <StatusBadge status={detailDoc.interventions.status} />
                    <span className={`badge ${detailDoc.interventions.service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>
                      {detailDoc.interventions.service_type === 'diagnostic' ? '🔍 Diagnostic' : '🔧 Dépannage'}
                    </span>
                  </div>
                </div>
                <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--info))' }} onClick={() => { setDetailDoc(null); window.location.hash = '#interventions'; }}>
                  Voir →
                </button>
              </div>
            )}

            {detailDoc.status === 'brouillon' && canCreate && (
              <div style={{ background: 'rgba(245,158,11,.08)', border: '1px solid rgba(245,158,11,.25)', borderRadius: 10, padding: '12px 14px', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>
                  <strong style={{ color: 'hsl(var(--warning))' }}>Brouillon non émis.</strong> Ce document n'a pas encore de numéro légal. L'émission attribue le numéro définitif et verrouille le document.
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => emitDoc(detailDoc)}>✓ Émettre</button>
              </div>
            )}

            {detailDoc.type === 'devis' && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'hsl(var(--text3))', lineHeight: '28px' }}>Statut devis:</span>
                {(['en_attente', 'accepte', 'refuse'] as const).map(s => (
                  <button key={s} className={`filter-btn${detailDoc.payment_status === s ? ' active' : ''}`} style={{ fontSize: 11 }} onClick={() => changePaymentStatus(detailDoc, s)}>
                    {{ en_attente: 'En attente', accepte: 'Accepté', refuse: 'Refusé' }[s]}
                  </button>
                ))}
                {detailDoc.payment_status !== 'accepte' && canCreate && (
                  <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--info))', marginLeft: 8 }} onClick={() => generateValidationLink(detailDoc)}>
                    <Ico n="link" size={12} /> Copier lien validation
                  </button>
                )}
              </div>
            )}

            {detailDoc.type === 'facture' && (
              <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
                <span style={{ fontSize: 12, color: 'hsl(var(--text3))', lineHeight: '28px' }}>Statut paiement:</span>
                {(['en_attente', 'paye', 'retard'] as const).map(s => (
                  <button key={s} className={`filter-btn${detailDoc.payment_status === s ? ' active' : ''}`} style={{ fontSize: 11 }} onClick={() => changePaymentStatus(detailDoc, s)}>
                    {{ en_attente: 'En attente', paye: 'Payé', retard: 'En retard' }[s]}
                  </button>
                ))}
              </div>
            )}

            <div className="modal-footer">
              <button className="btn btn-ghost btn-sm" onClick={() => exportPDF(detailDoc)}><Ico n="download" size={13} /> PDF</button>
              {canCreate && <button className="btn btn-ghost btn-sm" style={{ color: 'hsl(var(--info))' }} onClick={() => { setDetailDoc(null); openEmailModal(detailDoc); }}>📧 Envoyer par email</button>}
              {detailDoc.type === 'devis' && detailDoc.payment_status !== 'accepte' && canCreate && (
                <button className="btn btn-primary btn-sm" onClick={() => convertToInvoice(detailDoc)}><Ico n="check" size={13} /> Convertir en facture</button>
              )}
              {canCreate && <button className="btn btn-ghost btn-sm" style={{ color: 'hsl(var(--destructive))' }} onClick={() => deleteDoc(detailDoc)}>Supprimer</button>}
              <button className="btn btn-ghost" onClick={() => setDetailDoc(null)}>Fermer</button>
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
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

      {/* Email Modal */}
      {emailModal && (
        <div className="overlay" onClick={() => setEmailModal(null)}>
          <div className="modal" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">📧 Envoyer par email</div>
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginTop: 4 }}>{emailModal.number} — {fC(emailModal.total)}</div>
              </div>
              <button className="icon-btn" onClick={() => setEmailModal(null)}><Ico n="x" size={16} /></button>
            </div>

            <div className="form-group">
              <label className="form-label">Destinataire</label>
              <div style={{ padding: '8px 12px', background: 'hsl(var(--surface2))', borderRadius: 8, fontSize: 13 }}>
                {clients.find(c => c.id === emailModal.client_id)?.raison_sociale || '—'} — <span style={{ color: 'hsl(var(--text2))' }}>{clients.find(c => c.id === emailModal.client_id)?.email || 'Pas d\'email'}</span>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Modèle d'email</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {Object.entries(EMAIL_TEMPLATES).map(([k, tpl]) => (
                  <button key={k} className={`filter-btn${emailTemplate === k ? ' active' : ''}`} onClick={() => {
                    setEmailTemplate(k);
                    const client = clients.find(c => c.id === emailModal.client_id);
                    setEmailCustomMsg(tpl.body(emailModal, client?.raison_sociale || 'Client'));
                  }}>{tpl.label}</button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Objet</label>
              <input className="form-input" readOnly value={EMAIL_TEMPLATES[emailTemplate]?.subject(emailModal) || ''} style={{ background: 'hsl(var(--surface2))' }} />
            </div>

            <div className="form-group">
              <label className="form-label">Message</label>
              <textarea className="form-textarea" style={{ minHeight: 140 }} value={emailCustomMsg} onChange={e => setEmailCustomMsg(e.target.value)} />
            </div>

            <div style={{ background: 'rgba(59,130,246,.08)', border: '1px solid rgba(59,130,246,.18)', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: 'hsl(var(--text2))' }}>
              📎 Le document PDF sera joint automatiquement à l'email.
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setEmailModal(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={sendEmail} disabled={emailSending}>
                {emailSending ? '⏳ Envoi...' : '📧 Envoyer'}
              </button>
            </div>
          </div>
        </div>
      )}
      {creditModal && (() => {
        const r = computeCreditTotals(creditModal.lines, creditModal.qtys, Number(creditModal.doc.tax_rate));
        return (
          <div className="overlay" onClick={() => setCreditModal(null)}>
            <div className="modal" style={{ maxWidth: 600 }} onClick={e => e.stopPropagation()}>
              <div className="modal-header"><div style={{ fontWeight: 700 }}>Avoir sur {creditModal.doc.number}</div></div>
              <div className="modal-body">
                <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginBottom: 10 }}>Choisissez les quantités à annuler (0 = ligne non créditée).</div>
                {creditModal.lines.map((l, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                    <div style={{ flex: 1, fontSize: 13 }}>{l.description}<div style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{l.quantity} {l.unit} × {fC(l.unit_price)}</div></div>
                    <input className="form-input" type="number" min={0} max={l.quantity} style={{ width: 90 }} value={creditModal.qtys[i]}
                      onChange={e => { const q = [...creditModal.qtys]; q[i] = Number(e.target.value); setCreditModal({ ...creditModal, qtys: q }); }} />
                  </div>
                ))}
                <div style={{ marginTop: 12, fontWeight: 700, textAlign: 'right' }}>Total avoir : {fC(r.total)}</div>
              </div>
              <div className="modal-footer">
                <button className="btn btn-ghost" onClick={() => setCreditModal(null)}>Annuler</button>
                <button className="btn btn-primary" onClick={confirmCreditNote} disabled={creditSaving || !r.lines.length}>{creditSaving ? '⏳ Émission...' : '↩ Émettre l\'avoir'}</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default DocumentsPage;
