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

type DocumentRow = Tables<'documents'> & { clients: { raison_sociale: string; email?: string } | null };

const COLORS = { primary: 'hsl(220 90% 64%)', success: 'hsl(158 84% 35%)', warning: 'hsl(38 97% 50%)', destructive: 'hsl(349 89% 60%)', info: 'hsl(191 92% 36%)' };
const PIE_COLORS = [COLORS.success, COLORS.warning, COLORS.destructive, COLORS.info];
const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

interface TooltipEntry { name?: string | number; value?: string | number; color?: string }
interface TooltipProps { active?: boolean; payload?: TooltipEntry[]; label?: string | number }

const CustomTooltip = ({ active, payload, label }: TooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'hsl(225 25% 8%)', border: '1px solid hsl(225 25% 17%)', borderRadius: 10, padding: '8px 12px', fontSize: 12 }}>
      <div style={{ fontWeight: 700, marginBottom: 4, color: 'hsl(222 71% 93%)' }}>{label}</div>
      {payload.map((p, i) => (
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
  const [activeTab, setActiveTab] = useState<'overview' | 'relances'>('overview');
  const [relanceSending, setRelanceSending] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('documents').select('*, clients(raison_sociale, email)').order('issue_date', { ascending: false }).then(({ data }) => {
      setDocs((data || []) as DocumentRow[]);
      setLoading(false);
    });
  }, []);

  const yearDocs = useMemo(() => docs.filter(d => d.issue_date && new Date(d.issue_date).getFullYear() === year), [docs, year]);
  const invoices = yearDocs.filter(d => d.type === 'facture');
  const devis = yearDocs.filter(d => d.type === 'devis');
  const paid = invoices.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
  const pending = invoices.filter(d => d.payment_status === 'en_attente').reduce((s, d) => s + (d.total || 0), 0);
  const overdue = invoices.filter(d => d.payment_status === 'retard').reduce((s, d) => s + (d.total || 0), 0);
  const totalBilled = invoices.reduce((s, d) => s + (d.total || 0), 0);
  const txRecouvrement = totalBilled > 0 ? Math.round(paid / totalBilled * 100) : 0;

  // Overdue invoices for relance
  const overdueInvoices = useMemo(() => {
    return docs.filter(d => d.type === 'facture' && (d.payment_status === 'en_attente' || d.payment_status === 'retard'))
      .map(d => {
        const daysSince = Math.floor((Date.now() - new Date(d.issue_date).getTime()) / 86400000);
        return { ...d, daysSince };
      })
      .sort((a, b) => b.daysSince - a.daysSince);
  }, [docs]);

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
    const retard = invoices.filter(d => d.payment_status === 'retard').length;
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

  const markOverdue = async (doc: DocumentRow) => {
    await supabase.from('documents').update({ payment_status: 'retard' }).eq('id', doc.id);
    setDocs(p => p.map(d => d.id === doc.id ? { ...d, payment_status: 'retard' } : d));
    toast.success('Marqué en retard');
  };

  const markPaid = async (doc: DocumentRow) => {
    await supabase.from('documents').update({ payment_status: 'paye' }).eq('id', doc.id);
    setDocs(p => p.map(d => d.id === doc.id ? { ...d, payment_status: 'paye' } : d));
    toast.success('Marqué comme payé ✅');
  };

  const sendRelance = async (doc: DocumentRow) => {
    if (!doc.clients?.email) { toast.error('Pas d\'email client'); return; }
    setRelanceSending(doc.id);
    // Create notification for tracking
    if (user.company_id) {
      await supabase.from('notifications').insert({
        company_id: user.company_id,
        title: `Relance envoyée — ${doc.number}`,
        body: `Relance pour la facture ${doc.number} (${fC(doc.total)}) envoyée à ${doc.clients.raison_sociale}`,
        type: 'financier',
      });
      // Mark as overdue if still pending
      if (doc.payment_status === 'en_attente') {
        await supabase.from('documents').update({ payment_status: 'retard' }).eq('id', doc.id);
        setDocs(p => p.map(d => d.id === doc.id ? { ...d, payment_status: 'retard' } : d));
      }
    }
    toast.success(`📧 Relance enregistrée pour ${doc.clients.raison_sociale}`);
    setRelanceSending(null);
  };

  const exportCSV = () => {
    const headers = ['N°', 'Type', 'Client', 'Total TTC', 'Statut paiement', 'Date'];
    const rows = filtered.map(d => [d.number, d.type, d.clients?.raison_sociale || '', d.total, d.payment_status, d.issue_date]);
    const csv = [headers, ...rows].map(r => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `finances_${year}.csv`; a.click();
    toast.success('Export téléchargé');
  };

  const exportFEC = async () => {
    const from = `${year}-01-01`;
    const to = `${year}-12-31`;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { toast.error('Session expirée'); return; }
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/export-fec?from=${from}&to=${to}`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${session.access_token}` } });
    if (!r.ok) { toast.error('Échec export FEC'); return; }
    const blob = await r.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `FEC_${year}.txt`; a.click();
    toast.success('Export FEC téléchargé');
  };

  const years = [...new Set(docs.map(d => new Date(d.issue_date).getFullYear()))].sort((a, b) => b - a);
  if (years.length === 0) years.push(new Date().getFullYear());

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Finances</div>
          <div style={{ display: 'flex', gap: 3 }}>
            <button className={`filter-btn${activeTab === 'overview' ? ' active' : ''}`} onClick={() => setActiveTab('overview')}>📊 Vue d'ensemble</button>
            <button className={`filter-btn${activeTab === 'relances' ? ' active' : ''}`} onClick={() => setActiveTab('relances')}>
              ⚠️ Relances {overdueInvoices.length > 0 && <span style={{ marginLeft: 4, background: 'hsl(var(--destructive))', color: 'white', borderRadius: 8, padding: '0 6px', fontSize: 10, fontWeight: 700 }}>{overdueInvoices.length}</span>}
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 3 }}>
            {years.map(y => (
              <button key={y} className={`filter-btn${year === y ? ' active' : ''}`} onClick={() => setYear(y)}>{y}</button>
            ))}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={exportCSV}><Ico n="download" size={13} /> Export</button>
          <button className="btn btn-ghost btn-sm" onClick={exportFEC} title="Format comptable FEC (Sage / EBP / Cegid)"><Ico n="download" size={13} /> FEC</button>
        </div>
      </div>

      {activeTab === 'overview' && (
        <>
          <div className="g4-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 14, marginBottom: 18 }}>
            <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(99,102,241,.12)' }}><Ico n="finance" size={18} col="#6366F1" /></div><div className="metric-label">CA Facturé</div><div className="metric-value" style={{ fontSize: 20 }}>{fC(totalBilled)}</div></div>
            <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(16,185,129,.12)' }}><Ico n="check" size={18} col="hsl(var(--success))" /></div><div className="metric-label">Encaissé</div><div className="metric-value" style={{ fontSize: 20, color: 'hsl(var(--success))' }}>{fC(paid)}</div></div>
            <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(245,158,11,.12)' }}><Ico n="clock" size={18} col="hsl(var(--warning))" /></div><div className="metric-label">En attente</div><div className="metric-value" style={{ fontSize: 20, color: 'hsl(var(--warning))' }}>{fC(pending)}</div></div>
            <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(239,68,68,.12)' }}><Ico n="alert" size={18} col="hsl(var(--destructive))" /></div><div className="metric-label">En retard</div><div className="metric-value" style={{ fontSize: 20, color: 'hsl(var(--destructive))' }}>{fC(overdue)}</div></div>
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
                {['all', 'paye', 'en_attente', 'retard'].map(t => (
                  <button key={t} className={`filter-btn${payFilter === t ? ' active' : ''}`} onClick={() => setPayFilter(t)}>
                    {{ all: 'Tout statut', paye: 'Payé', en_attente: 'En attente', retard: 'En retard' }[t]}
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
        </>
      )}

      {activeTab === 'relances' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 14, marginBottom: 18 }}>
            <div className="metric-card">
              <div className="metric-icon" style={{ background: 'rgba(239,68,68,.12)' }}><Ico n="alert" size={18} col="hsl(var(--destructive))" /></div>
              <div className="metric-label">Factures impayées</div>
              <div className="metric-value" style={{ fontSize: 22, color: 'hsl(var(--destructive))' }}>{overdueInvoices.length}</div>
            </div>
            <div className="metric-card">
              <div className="metric-icon" style={{ background: 'rgba(245,158,11,.12)' }}><Ico n="finance" size={18} col="hsl(var(--warning))" /></div>
              <div className="metric-label">Montant total impayé</div>
              <div className="metric-value" style={{ fontSize: 22, color: 'hsl(var(--warning))' }}>{fC(overdueInvoices.reduce((s, d) => s + (d.total || 0), 0))}</div>
            </div>
            <div className="metric-card">
              <div className="metric-icon" style={{ background: 'rgba(239,68,68,.12)' }}><Ico n="clock" size={18} col="hsl(var(--destructive))" /></div>
              <div className="metric-label">+ de 30 jours</div>
              <div className="metric-value" style={{ fontSize: 22, color: 'hsl(var(--destructive))' }}>{overdueInvoices.filter(d => d.daysSince > 30).length}</div>
            </div>
          </div>

          <div className="g-card">
            <div style={{ padding: '14px 16px', borderBottom: '1px solid hsl(var(--border))', fontWeight: 700, fontSize: 14 }}>
              ⚠️ Factures en attente de paiement
            </div>
            {overdueInvoices.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'hsl(var(--text3))' }}>
                <div style={{ fontSize: 32, marginBottom: 8 }}>🎉</div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Aucune facture impayée !</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>Tous les paiements sont à jour.</div>
              </div>
            ) : (
              <div className="table-wrap"><table>
                <thead><tr>{['N°', 'Client', 'Montant TTC', 'Émise le', 'Jours', 'Urgence', 'Statut', 'Actions'].map(c => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{overdueInvoices.map(d => {
                  const urgency = d.daysSince > 60 ? 'critique' : d.daysSince > 30 ? 'élevée' : d.daysSince > 15 ? 'moyenne' : 'faible';
                  const urgencyColor = d.daysSince > 60 ? 'hsl(var(--destructive))' : d.daysSince > 30 ? 'hsl(var(--warning))' : 'hsl(var(--text2))';
                  return (
                    <tr key={d.id}>
                      <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--primary))' }}>{d.number}</td>
                      <td>{d.clients?.raison_sociale || '—'}</td>
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fC(d.total)}</td>
                      <td style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{fD(d.issue_date)}</td>
                      <td style={{ fontWeight: 700, color: urgencyColor }}>{d.daysSince}j</td>
                      <td><span className={`badge ${d.daysSince > 60 ? 'b-red' : d.daysSince > 30 ? 'b-yellow' : 'b-gray'}`}>{urgency}</span></td>
                      <td><StatusBadge status={d.payment_status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--warning))' }} onClick={() => sendRelance(d)} disabled={relanceSending === d.id}>
                            {relanceSending === d.id ? '...' : '📧 Relancer'}
                          </button>
                          {d.payment_status !== 'retard' && (
                            <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--destructive))' }} onClick={() => markOverdue(d)}>⚠️ Retard</button>
                          )}
                          <button className="btn btn-ghost btn-xs" style={{ color: 'hsl(var(--success))' }} onClick={() => markPaid(d)}>✅ Payé</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
export default FinancePage;
