import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';

type DocumentRow = Tables<'documents'> & {
  clients: { raison_sociale: string } | null;
};

const FinancePage: React.FC<{ user: AppUser }> = ({ user }) => {
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from('documents').select('*, clients(raison_sociale)').order('issue_date', { ascending: false }).then(({ data }) => {
      setDocs((data || []) as DocumentRow[]);
      setLoading(false);
    });
  }, []);

  if (loading) return <Loader />;

  const invoices = docs.filter(d => d.type === 'facture');
  const paid = invoices.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
  const pending = invoices.filter(d => d.payment_status === 'en_attente').reduce((s, d) => s + (d.total || 0), 0);
  const totalBilled = invoices.reduce((s, d) => s + (d.total || 0), 0);
  const txRecouvrement = totalBilled > 0 ? Math.round(paid / totalBilled * 100) : 0;

  return (
    <div className="fade-up">
      <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px', marginBottom: 20 }}>Finances</div>
      <div className="g4-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(99,102,241,.12)' }}><Ico n="finance" size={18} col="#6366F1" /></div><div className="metric-label">CA Facturé</div><div className="metric-value" style={{ fontSize: 20 }}>{fC(totalBilled)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(16,185,129,.12)' }}><Ico n="check" size={18} col="hsl(var(--success))" /></div><div className="metric-label">Encaissé</div><div className="metric-value" style={{ fontSize: 20, color: 'hsl(var(--success))' }}>{fC(paid)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(245,158,11,.12)' }}><Ico n="clock" size={18} col="hsl(var(--warning))" /></div><div className="metric-label">En attente</div><div className="metric-value" style={{ fontSize: 20, color: 'hsl(var(--warning))' }}>{fC(pending)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(79,142,247,.12)' }}><Ico n="documents" size={18} col="hsl(var(--primary))" /></div><div className="metric-label">Taux recouvrement</div><div className="metric-value" style={{ fontSize: 20, color: txRecouvrement >= 80 ? 'hsl(var(--success))' : 'hsl(var(--warning))' }}>{txRecouvrement}%</div></div>
      </div>
      <div className="g-card"><div className="table-wrap"><table>
        <thead><tr>{['N°', 'Type', 'Client', 'TTC', 'Paiement', 'Date'].map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{docs.map(d => (
          <tr key={d.id}>
            <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--primary))' }}>{d.number}</td>
            <td><StatusBadge status={d.type} /></td>
            <td>{d.clients?.raison_sociale || '—'}</td>
            <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fC(d.total)}</td>
            <td><StatusBadge status={d.payment_status} /></td>
            <td style={{ color: 'hsl(var(--text2))', fontSize: 12 }}>{fD(d.issue_date)}</td>
          </tr>
        ))}</tbody>
      </table></div></div>
    </div>
  );
};
export default FinancePage;
