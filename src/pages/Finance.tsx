import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, AreaChart, Area, CartesianGrid } from 'recharts';

type DocumentRow = Tables<'documents'> & { clients: { raison_sociale: string } | null };

const COLORS = { primary: 'hsl(220 90% 64%)', success: 'hsl(158 84% 35%)', warning: 'hsl(38 97% 50%)', destructive: 'hsl(349 89% 60%)', info: 'hsl(191 92% 36%)' };
const PIE_COLORS = [COLORS.success, COLORS.warning, COLORS.destructive, COLORS.info];
const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'hsl(225 25% 8%)', border: '1px solid hsl(225 25% 17%)', borderRadius: 10, padding: '8px 12px', fontSize: 12 }}>
      <div style={{ fontWeight: 700, marginBottom: 4, color: 'hsl(222 71% 93%)' }}>{label}</div>
      {payload.map((p: any, i: number) => (
        <div key={i} style={{ color: p.color, display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          <span>{p.name}</span><strong>{typeof p.value === 'number' && p.value > 1000 ? fC(p.value) : p.value}</strong>
        </div>
      ))}
    </div>
  );
};

const FinancePage: React.FC<{ user: AppUser }> = ({ user }) => {
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());
  const [typeFilter, setTypeFilter] = useState('all');
  const [payFilter, setPayFilter] = useState('all');

  useEffect(() => {
    supabase.from('documents').select('*, clients(raison_sociale)').order('issue_date', { ascending: false }).then(({ data }) => {
      setDocs((data || []) as DocumentRow[]);
      setLoading(false);
    });
  }, []);

  const yearDocs = useMemo(() => docs.filter(d => d.issue_date && new Date(d.issue_date).getFullYear() === year), [docs, year]);
  const invoices = yearDocs.filter(d => d.type === 'facture');
  const devis = yearDocs.filter(d => d.type === 'devis');
  const paid = invoices.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
  const pending = invoices.filter(d => d.payment_status === 'en_attente').reduce((s, d) => s + (d.total || 0), 0);
  const totalBilled = invoices.reduce((s, d) => s + (d.total || 0), 0);
  const totalDevis = devis.reduce((s, d) => s + (d.total || 0), 0);
  const txRecouvrement = totalBilled > 0 ? Math.round(paid / totalBilled * 100) : 0;

  const monthlyCA = useMemo(() => {
    const data = Array.from({ length: 12 }, (_, i) => ({ name: MONTHS[i], factures: 0, devis: 0 }));
    yearDocs.forEach(d => {
      const m = new Date(d.issue_date).getMonth();
      if (d.type === 'facture') data[m].factures += d.total || 0;
      else if (d.type === 'devis') data[m].devis += d.total || 0;
    });
    return data;
  }, [yearDocs]);

  const paymentPie = useMemo(() => {
    const paye = invoices.filter(d => d.payment_status === 'paye').length;
    const attente = invoices.filter(d => d.payment_status === 'en_attente').length;
    const retard = invoices.filter(d => d.payment_status === 'en_retard').length;
    const other = invoices.length - paye - attente - retard;
    return [
      { name: 'Payé', value: paye },
      { name: 'En attente', value: attente },
      { name: 'En retard', value: retard },
      { name: 'Autre', value: other },
    ].filter(d => d.value > 0);
  }, [invoices]);

  const caEvolution = useMemo(() => {
    const data = Array.from({ length: 12 }, (_, i) => ({ name: MONTHS[i], ca: 0 }));
    let cumul = 0;
    invoices.filter(d => d.payment_status === 'paye').forEach(d => {
      const m = new Date(d.issue_date).getMonth();
      data[m].ca += d.total || 0;
    });
    data.forEach((d, i) => { cumul += d.ca; data[i].ca = cumul; });
    return data;
  }, [invoices]);

  const filtered = yearDocs.filter(d => {
    if (typeFilter !== 'all' && d.type !== typeFilter) return false;
    if (payFilter !== 'all' && d.payment_status !== payFilter) return false;
    return true;
  });

  const exportCSV = () => {
    const headers = ['N°', 'Type', 'Client', 'Total TTC', 'Statut paiement', 'Date'];
    const rows = filtered.map(d => [d.number, d.type, d.clients?.raison_sociale || '', d.total, d.payment_status, d.issue_date]);
    const csv = [headers, ...rows].map(r => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `finances_${year}.csv`; a.click();
    toast.success('Export téléchargé');
  };

  const years = [...new Set(docs.map(d => new Date(d.issue_date).getFullYear()))].sort((a, b) => b - a);
  if (years.length === 0) years.push(new Date().getFullYear());

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Finances</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 3 }}>
            {years.map(y => (
              <button key={y} className={`filter-btn${year === y ? ' active' : ''}`} onClick={() => setYear(y)}>{y}</button>
            ))}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={exportCSV}><Ico n="download" size={13} /> Export</button>
        </div>
      </div>

      <div className="g4-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(99,102,241,.12)' }}><Ico n="finance" size={18} col="#6366F1" /></div><div className="metric-label">CA Facturé</div><div className="metric-value" style={{ fontSize: 20 }}>{fC(totalBilled)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(16,185,129,.12)' }}><Ico n="check" size={18} col="hsl(var(--success))" /></div><div className="metric-label">Encaissé</div><div className="metric-value" style={{ fontSize: 20, color: 'hsl(var(--success))' }}>{fC(paid)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(245,158,11,.12)' }}><Ico n="clock" size={18} col="hsl(var(--warning))" /></div><div className="metric-label">En attente</div><div className="metric-value" style={{ fontSize: 20, color: 'hsl(var(--warning))' }}>{fC(pending)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(79,142,247,.12)' }}><Ico n="documents" size={18} col="hsl(var(--primary))" /></div><div className="metric-label">Taux recouvrement</div><div className="metric-value" style={{ fontSize: 20, color: txRecouvrement >= 80 ? 'hsl(var(--success))' : 'hsl(var(--warning))' }}>{txRecouvrement}%</div></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 18 }}>
        <div className="g-card" style={{ padding: 18 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 14 }}>📊 CA mensuel — Factures vs Devis</div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={monthlyCA}><CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 15%)" />
              <XAxis dataKey="name" tick={{ fill: 'hsl(222 20% 60%)', fontSize: 11 }} /><YAxis tick={{ fill: 'hsl(222 20% 60%)', fontSize: 11 }} tickFormatter={v => v >= 1000 ? (v/1000)+'k' : v} />
              <Tooltip content={<CustomTooltip />} /><Legend />
              <Bar dataKey="factures" name="Factures" fill={COLORS.primary} radius={[4,4,0,0]} />
              <Bar dataKey="devis" name="Devis" fill={COLORS.info} radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="g-card" style={{ padding: 18 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 14 }}>💳 Répartition paiements</div>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={paymentPie} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${(percent*100).toFixed(0)}%`}>
                {paymentPie.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="g-card" style={{ padding: 18, marginBottom: 18 }}>
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 14 }}>📈 Évolution CA cumulé</div>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={caEvolution}><CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 15%)" />
            <XAxis dataKey="name" tick={{ fill: 'hsl(222 20% 60%)', fontSize: 11 }} /><YAxis tick={{ fill: 'hsl(222 20% 60%)', fontSize: 11 }} tickFormatter={v => v >= 1000 ? (v/1000)+'k' : v} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="ca" name="CA cumulé" stroke={COLORS.success} fill={COLORS.success} fillOpacity={0.15} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="g-card">
        <div style={{ padding: '12px 16px', borderBottom: '1px solid hsl(var(--border))', display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['all', 'facture', 'devis'].map(t => (
              <button key={t} className={`filter-btn${typeFilter === t ? ' active' : ''}`} onClick={() => setTypeFilter(t)}>
                {{ all: 'Tous', facture: 'Factures', devis: 'Devis' }[t]}
              </button>
            ))}
            <div style={{ width: 1, background: 'hsl(var(--border))', margin: '0 4px' }} />
            {['all', 'paye', 'en_attente', 'en_retard'].map(t => (
              <button key={t} className={`filter-btn${payFilter === t ? ' active' : ''}`} onClick={() => setPayFilter(t)}>
                {{ all: 'Tout statut', paye: 'Payé', en_attente: 'En attente', en_retard: 'En retard' }[t]}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{filtered.length} documents · Total: {fC(filtered.reduce((s,d) => s + (d.total||0), 0))}</div>
        </div>
        <div className="table-wrap"><table>
          <thead><tr>{['N°', 'Type', 'Client', 'TTC', 'Paiement', 'Date'].map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{filtered.map(d => (
            <tr key={d.id}>
              <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--primary))' }}>{d.number}</td>
              <td><StatusBadge status={d.type} /></td>
              <td>{d.clients?.raison_sociale || '—'}</td>
              <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fC(d.total)}</td>
              <td><StatusBadge status={d.payment_status} /></td>
              <td style={{ color: 'hsl(var(--text2))', fontSize: 12 }}>{fD(d.issue_date)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>
    </div>
  );
};
export default FinancePage;
