import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fC, fD } from '@/lib/formatters';
import Loader from '@/components/Loader';

const ValidateDevisPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [doc, setDoc] = useState<any>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [client, setClient] = useState<any>(null);
  const [status, setStatus] = useState<'pending' | 'accepted' | 'refused' | 'already' | 'error'>('pending');
  const [submitting, setSubmitting] = useState(false);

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
      payment_status: newStatus as any,
      validated_at: new Date().toISOString(),
    }).eq('validation_token', token);
    if (error) { setStatus('error'); setSubmitting(false); return; }
    setStatus(accept ? 'accepted' : 'refused');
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
            onMouseEnter={e => { (e.target as any).style.background = '#fef2f2'; }}
            onMouseLeave={e => { (e.target as any).style.background = '#fff'; }}
          >
            ❌ Refuser le devis
          </button>
          <button
            disabled={submitting}
            onClick={() => handleValidation(true)}
            style={{ padding: '12px 32px', fontSize: 14, fontWeight: 700, borderRadius: 10, border: 'none', background: 'linear-gradient(135deg, #059669, #10b981)', color: '#fff', cursor: 'pointer', boxShadow: '0 4px 14px rgba(5,150,105,.25)', transition: 'all .2s' }}
            onMouseEnter={e => { (e.target as any).style.transform = 'translateY(-1px)'; }}
            onMouseLeave={e => { (e.target as any).style.transform = 'translateY(0)'; }}
          >
            ✅ Accepter le devis
          </button>
        </div>
      </div>
    </div>
  );
};

export default ValidateDevisPage;
