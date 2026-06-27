import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fDT } from '@/lib/formatters';

interface SigRow {
  id: string;
  document_id: string | null;
  contract_id: string | null;
  signer_name: string;
  signer_email: string | null;
  signature_data: string;
  signed_at: string;
  ip_address: string | null;
  user_agent: string | null;
}

const SignaturesAdmin: React.FC<{ user: AppUser }> = ({ user }) => {
  const [rows, setRows] = useState<SigRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<SigRow | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('signatures')
        .select('*')
        .order('signed_at', { ascending: false })
        .limit(200);
      setRows((data as SigRow[]) || []);
      setLoading(false);
    })();
  }, [user.company_id]);

  if (loading) return <div style={{ padding: 40, textAlign: 'center', color: 'hsl(var(--text3))' }}>Chargement…</div>;

  return (
    <div className="fade-up">
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700 }}>✍️ Signatures électroniques</h2>
        <p style={{ color: 'hsl(var(--text2))', fontSize: 13, marginTop: 4 }}>
          {rows.length} signature{rows.length > 1 ? 's' : ''} collectée{rows.length > 1 ? 's' : ''} via le portail client.
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="g-card" style={{ padding: 40, textAlign: 'center', color: 'hsl(var(--text3))' }}>
          Aucune signature pour le moment.
        </div>
      ) : (
        <div className="g-card table-wrap">
          <table>
            <thead><tr>{['Signataire', 'Email', 'Document', 'Date', 'IP', 'Aperçu'].map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.signer_name}</td>
                  <td style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{r.signer_email || '—'}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: 11 }}>
                    {r.document_id ? `DOC ${r.document_id.slice(0, 8)}` : r.contract_id ? `CTR ${r.contract_id.slice(0, 8)}` : '—'}
                  </td>
                  <td style={{ fontSize: 12 }}>{fDT(r.signed_at)}</td>
                  <td style={{ fontSize: 11, fontFamily: 'monospace', color: 'hsl(var(--text3))' }}>{r.ip_address || '—'}</td>
                  <td>
                    <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 10px' }} onClick={() => setPreview(r)}>
                      👁️ Voir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {preview && (
        <div
          onClick={() => setPreview(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
        >
          <div onClick={e => e.stopPropagation()} style={{ background: 'hsl(var(--surface))', padding: 24, borderRadius: 14, maxWidth: 560, width: '90%', border: '1px solid hsl(var(--border))' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>{preview.signer_name}</div>
            <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginBottom: 14 }}>
              Signée le {fDT(preview.signed_at)} {preview.ip_address && `· IP ${preview.ip_address}`}
            </div>
            <div style={{ background: 'white', padding: 12, borderRadius: 8 }}>
              <img src={preview.signature_data} alt="Signature" style={{ width: '100%', display: 'block' }} />
            </div>
            {preview.user_agent && (
              <div style={{ marginTop: 12, fontSize: 11, color: 'hsl(var(--text3))', wordBreak: 'break-all' }}>
                UA : {preview.user_agent}
              </div>
            )}
            <div style={{ marginTop: 16, textAlign: 'right' }}>
              <button className="btn btn-primary" onClick={() => setPreview(null)}>Fermer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SignaturesAdmin;