import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import Loader from '@/components/Loader';

type DocRow = Tables<'documents'> & { clients?: ClientInfo | null };
type LineRow = Tables<'line_items'>;
interface ClientInfo { raison_sociale: string; email: string | null; phone: string | null; city: string | null }

const ValidateDevisPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [doc, setDoc] = useState<DocRow | null>(null);
  const [lines, setLines] = useState<LineRow[]>([]);
  const [client, setClient] = useState<ClientInfo | null>(null);
  const [status, setStatus] = useState<'pending' | 'accepted' | 'refused' | 'already' | 'error'>('pending');
  const [submitting, setSubmitting] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSent, setReviewSent] = useState(false);

  const token = new URLSearchParams(window.location.search).get('token');

  useEffect(() => {
    if (!token) { setStatus('error'); setLoading(false); return; }
    const load = async () => {
      const { data, error } = await supabase.from('documents')
        .select('*, clients(raison_sociale, email, phone, city)')
        .eq('validation_token', token)
        .eq('type', 'devis')
        .single();
      if (error || !data) { setStatus('error'); setLoading(false); return; }
      const exp = data.validation_token_expires_at;
      if (exp && new Date(exp) < new Date()) {
        setStatus('error'); setLoading(false); return;
      }
      if (data.payment_status === 'accepte') { setStatus('already'); setDoc(data); setLoading(false); return; }
      if (data.payment_status === 'refuse') { setStatus('already'); setDoc(data); setLoading(false); return; }
      setDoc(data);
      setClient(data.clients);
      const { data: li } = await supabase.from('line_items').select('*').eq('document_id', data.id);
      setLines(li || []);
      setLoading(false);
    };
    load();
  }, [token]);

  const handleValidation = async (accept: boolean) => {
    if (!doc || !token) return;
    setSubmitting(true);
    const newStatus = accept ? 'accepte' : 'refuse';
    const { error } = await supabase.from('documents').update({
      payment_status: newStatus as Tables<'documents'>['payment_status'],
      validated_at: new Date().toISOString(),
    }).eq('validation_token', token);
    if (error) { setStatus('error'); setSubmitting(false); return; }
    setStatus(accept ? 'accepted' : 'refused');
    setSubmitting(false);
  };

  const handleRequestRevision = async () => {
    if (!doc || !token || !reviewComment.trim()) return;
    setSubmitting(true);
    await supabase.from('quote_revisions').insert({
      document_id: doc.id,
      company_id: doc.company_id,
      version: doc.version || 1,
      comment: reviewComment.trim(),
      requested_by_email: client?.email || null,
    });
    await supabase.from('documents').update({
      status: 'en_revision',
      revision_comment: reviewComment.trim(),
    }).eq('validation_token', token);
    setReviewSent(true);
    setSubmitting(false);
  };

  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
      <Loader />
    </div>
  );

  if (status === 'error') return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>❌</div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: '#1f2937', marginBottom: 8 }}>Lien invalide</h2>
        <p style={{ color: '#6b7280' }}>Ce lien de validation est invalide ou a expiré.</p>
      </div>
    </div>
  );

  if (status === 'accepted') return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0fdf4' }}>
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: '#065f46', marginBottom: 8 }}>Devis accepté !</h2>
        <p style={{ color: '#047857' }}>Merci, votre validation a été enregistrée. Notre équipe vous contactera prochainement.</p>
      </div>
    </div>
  );

  if (status === 'refused') return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fef2f2' }}>
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>❌</div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: '#991b1b', marginBottom: 8 }}>Devis refusé</h2>
        <p style={{ color: '#dc2626' }}>Votre refus a été enregistré. N'hésitez pas à nous contacter pour discuter.</p>
      </div>
    </div>
  );

  if (status === 'already') return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc' }}>
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>ℹ️</div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: '#1f2937', marginBottom: 8 }}>Devis déjà traité</h2>
        <p style={{ color: '#6b7280' }}>Ce devis a déjà été {doc?.payment_status === 'accepte' ? 'accepté' : 'refusé'}.</p>
      </div>
    </div>
  );

  if (reviewSent) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff7ed' }}>
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>✏️</div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: '#9a3412', marginBottom: 8 }}>Demande envoyée</h2>
        <p style={{ color: '#c2410c' }}>Votre demande de révision a été transmise. Une nouvelle version vous sera envoyée prochainement.</p>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '40px 20px' }}>
      <div style={{ maxWidth: 700, margin: '0 auto', background: '#fff', borderRadius: 16, boxShadow: '0 4px 24px rgba(0,0,0,.06)', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ background: 'linear-gradient(135deg, #1e3a5f, #2563eb)', padding: '28px 32px', color: '#fff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>🔧 G-TechPro</div>
              <div style={{ fontSize: 12, opacity: .75, marginTop: 2 }}>Validation de devis</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{doc?.number}</div>
              <div style={{ fontSize: 12, opacity: .7 }}>Émis le {fD(doc?.issue_date)}</div>
            </div>
          </div>
        </div>

        {/* Client info */}
        <div style={{ padding: '20px 32px', borderBottom: '1px solid #e5e7eb' }}>
          <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, color: '#9ca3af', marginBottom: 6, fontWeight: 600 }}>Client</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#111827' }}>{client?.raison_sociale}</div>
          {client?.email && <div style={{ fontSize: 13, color: '#6b7280' }}>{client.email}</div>}
        </div>

        {/* Lines */}
        <div style={{ padding: '20px 32px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '8px 10px', fontSize: 11, textTransform: 'uppercase', color: '#9ca3af', borderBottom: '2px solid #e5e7eb' }}>Description</th>
                <th style={{ textAlign: 'center', padding: '8px 10px', fontSize: 11, textTransform: 'uppercase', color: '#9ca3af', borderBottom: '2px solid #e5e7eb' }}>Qté</th>
                <th style={{ textAlign: 'right', padding: '8px 10px', fontSize: 11, textTransform: 'uppercase', color: '#9ca3af', borderBottom: '2px solid #e5e7eb' }}>P.U.</th>
                <th style={{ textAlign: 'right', padding: '8px 10px', fontSize: 11, textTransform: 'uppercase', color: '#9ca3af', borderBottom: '2px solid #e5e7eb' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {lines.map(l => (
                <tr key={l.id}>
                  <td style={{ padding: '10px', borderBottom: '1px solid #f3f4f6' }}>{l.description}</td>
                  <td style={{ padding: '10px', textAlign: 'center', borderBottom: '1px solid #f3f4f6' }}>{l.quantity} {l.unit}</td>
                  <td style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid #f3f4f6' }}>{Number(l.unit_price).toLocaleString('fr-FR')} FCFA</td>
                  <td style={{ padding: '10px', textAlign: 'right', fontWeight: 600, borderBottom: '1px solid #f3f4f6' }}>{(l.quantity * l.unit_price).toLocaleString('fr-FR')} FCFA</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div style={{ padding: '0 32px 20px', display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ width: 260 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13 }}><span>Sous-total HT</span><span>{fC(doc?.subtotal)}</span></div>
            {doc?.discount_amount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13, color: '#dc2626' }}><span>Remise</span><span>-{fC(doc.discount_amount)}</span></div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13 }}><span>TVA {doc?.tax_rate}%</span><span>{fC(doc?.tax_amount)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: 18, fontWeight: 800, color: '#2563eb', borderTop: '2px solid #2563eb', marginTop: 4 }}><span>TOTAL TTC</span><span>{fC(doc?.total)}</span></div>
          </div>
        </div>

        {doc?.notes && (
          <div style={{ padding: '0 32px 20px' }}>
            <div style={{ background: '#f9fafb', borderLeft: '3px solid #2563eb', padding: '10px 14px', borderRadius: '0 6px 6px 0', fontSize: 13, color: '#4b5563' }}>
              <strong>Notes :</strong> {doc.notes}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div style={{ padding: '24px 32px', borderTop: '1px solid #e5e7eb', display: 'flex', gap: 12, justifyContent: 'center' }}>
          <button
            disabled={submitting}
            onClick={() => handleValidation(false)}
            style={{ padding: '12px 32px', fontSize: 14, fontWeight: 700, borderRadius: 10, border: '2px solid #ef4444', background: '#fff', color: '#ef4444', cursor: 'pointer', transition: 'all .2s' }}
            onMouseEnter={e => { (e.target as HTMLElement).style.background = '#fef2f2'; }}
            onMouseLeave={e => { (e.target as HTMLElement).style.background = '#fff'; }}
          >
            ❌ Refuser le devis
          </button>
          <button
            disabled={submitting}
            onClick={() => setReviewOpen(true)}
            style={{ padding: '12px 28px', fontSize: 14, fontWeight: 700, borderRadius: 10, border: '2px solid #f59e0b', background: '#fff', color: '#b45309', cursor: 'pointer' }}
          >
            ✏️ Demander une modification
          </button>
          <button
            disabled={submitting}
            onClick={() => handleValidation(true)}
            style={{ padding: '12px 32px', fontSize: 14, fontWeight: 700, borderRadius: 10, border: 'none', background: 'linear-gradient(135deg, #059669, #10b981)', color: '#fff', cursor: 'pointer', boxShadow: '0 4px 14px rgba(5,150,105,.25)', transition: 'all .2s' }}
            onMouseEnter={e => { (e.target as HTMLElement).style.transform = 'translateY(-1px)'; }}
            onMouseLeave={e => { (e.target as HTMLElement).style.transform = 'translateY(0)'; }}
          >
            ✅ Accepter le devis
          </button>
        </div>
        {reviewOpen && (
          <div style={{ padding: '0 32px 24px' }}>
            <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 10, padding: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#92400e', marginBottom: 8 }}>Vos remarques (version {doc?.version || 1})</div>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={4}
                placeholder="Ex: Pourriez-vous ajuster la quantité de la ligne 2..."
                style={{ width: '100%', padding: 10, border: '1px solid #fcd34d', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', resize: 'vertical' }}
              />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                <button onClick={() => setReviewOpen(false)} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff', cursor: 'pointer', fontSize: 13 }}>Annuler</button>
                <button onClick={handleRequestRevision} disabled={submitting || !reviewComment.trim()} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#f59e0b', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Envoyer la demande</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ValidateDevisPage;
