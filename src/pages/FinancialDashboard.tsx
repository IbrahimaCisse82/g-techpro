import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC } from '@/lib/formatters';
import Loader from '@/components/Loader';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid, AreaChart, Area, PieChart, Pie, Cell, LineChart, Line } from 'recharts';

const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const PIE = ['hsl(220 90% 64%)', 'hsl(158 84% 35%)', 'hsl(38 97% 50%)', 'hsl(349 89% 60%)', 'hsl(191 92% 36%)', 'hsl(280 70% 60%)', 'hsl(20 90% 60%)'];

interface DocRow { id: string; type: string; total: number | null; issue_date: string; due_date: string | null; payment_status: string | null; status: string | null; client_id: string | null; clients: { raison_sociale: string } | null }
interface ExpRow { id: string; amount_ttc: number; expense_date: string; due_date: string | null; status: string; category_id: string | null }
interface CatRow { id: string; name: string; color: string }
interface AcctRow { id: string; name: string; current_balance: number }

const KPI: React.FC<{ label: string; value: string; sub?: string; color?: string; icon?: string }> = ({ label, value, sub, color, icon }) => (
  <div className="g-card" style={{ padding: 18 }}>
    <div style={{ fontSize: 11, color: 'hsl(var(--text3))', textTransform: 'uppercase', letterSpacing: 0.5, display: 'flex', justifyContent: 'space-between' }}>
      <span>{label}</span><span>{icon}</span>
    </div>
    <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6, color: color || 'hsl(var(--text1))' }}>{value}</div>
    {sub && <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>{sub}</div>}
  </div>
);

const FinancialDashboard: React.FC<{ user: AppUser }> = () => {
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [expenses, setExpenses] = useState<ExpRow[]>([]);
  const [cats, setCats] = useState<CatRow[]>([]);
  const [accounts, setAccounts] = useState<AcctRow[]>([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [d, e, c, a] = await Promise.all([
        supabase.from('documents').select('id, type, total, issue_date, due_date, payment_status, status, client_id, clients(raison_sociale)'),
        (supabase.from('expenses' as never) as never as { select: (s: string) => Promise<{ data: ExpRow[] | null }> }).select('id, amount_ttc, expense_date, due_date, status, category_id'),
        (supabase.from('expense_categories' as never) as never as { select: (s: string) => Promise<{ data: CatRow[] | null }> }).select('id, name, color'),
        (supabase.from('treasury_accounts' as never) as never as { select: (s: string) => Promise<{ data: AcctRow[] | null }> }).select('id, name, current_balance'),
      ]);
      setDocs((d.data as unknown as DocRow[]) || []);
      setExpenses((e.data as ExpRow[]) || []);
      setCats((c.data as CatRow[]) || []);
      setAccounts((a.data as AcctRow[]) || []);
      setLoading(false);
    })();
  }, []);

  const yearInvoices = useMemo(() => docs.filter(d => d.type === 'facture' && d.issue_date && new Date(d.issue_date).getFullYear() === year), [docs, year]);
  const yearExpenses = useMemo(() => expenses.filter(e => new Date(e.expense_date).getFullYear() === year), [expenses, year]);

  const revenue = yearInvoices.reduce((s, d) => s + (d.total || 0), 0);
  const paidRevenue = yearInvoices.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
  const expenseTotal = yearExpenses.reduce((s, e) => s + e.amount_ttc, 0);
  const paidExpenses = yearExpenses.filter(e => e.status === 'paye').reduce((s, e) => s + e.amount_ttc, 0);
  const margin = revenue - expenseTotal;
  const cashedMargin = paidRevenue - paidExpenses;
  const marginPct = revenue > 0 ? Math.round((margin / revenue) * 100) : 0;

  const encours = yearInvoices.filter(d => d.payment_status !== 'paye').reduce((s, d) => s + (d.total || 0), 0);
  const dettes = yearExpenses.filter(e => e.status === 'a_payer').reduce((s, e) => s + e.amount_ttc, 0);
  const treasuryTotal = accounts.reduce((s, a) => s + a.current_balance, 0);

  const monthlyData = useMemo(() => {
    const data = MONTHS.map(m => ({ name: m, CA: 0, Dépenses: 0, Marge: 0 }));
    yearInvoices.forEach(d => { const m = new Date(d.issue_date).getMonth(); data[m].CA += d.total || 0; });
    yearExpenses.forEach(e => { const m = new Date(e.expense_date).getMonth(); data[m].Dépenses += e.amount_ttc; });
    data.forEach(d => { d.Marge = d.CA - d.Dépenses; });
    return data;
  }, [yearInvoices, yearExpenses]);

  const topClients = useMemo(() => {
    const map = new Map<string, { name: string; total: number; paid: number; count: number }>();
    for (const d of yearInvoices) {
      const name = d.clients?.raison_sociale || 'Inconnu';
      const k = d.client_id || name;
      const v = map.get(k) || { name, total: 0, paid: 0, count: 0 };
      v.total += d.total || 0;
      if (d.payment_status === 'paye') v.paid += d.total || 0;
      v.count += 1;
      map.set(k, v);
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 8);
  }, [yearInvoices]);

  const expByCat = useMemo(() => {
    const map = new Map<string, { name: string; value: number; color: string }>();
    for (const e of yearExpenses) {
      const cat = cats.find(c => c.id === e.category_id);
      const k = cat?.id || 'autre';
      const v = map.get(k) || { name: cat?.name || 'Non catégorisé', value: 0, color: cat?.color || '#94a3b8' };
      v.value += e.amount_ttc;
      map.set(k, v);
    }
    return [...map.values()].sort((a, b) => b.value - a.value);
  }, [yearExpenses, cats]);

  // Cashflow prévisionnel : trésorerie actuelle + encours futur - dettes futures, mois par mois
  const cashflow = useMemo(() => {
    const today = new Date();
    const months: { name: string; treasury: number; expected: number }[] = [];
    let runningTreasury = treasuryTotal;
    for (let i = 0; i < 6; i++) {
      const target = new Date(today.getFullYear(), today.getMonth() + i, 1);
      const monthEnd = new Date(target.getFullYear(), target.getMonth() + 1, 0);
      const inflows = docs.filter(d => d.type === 'facture' && d.payment_status !== 'paye' && d.due_date && new Date(d.due_date) <= monthEnd && new Date(d.due_date) >= new Date(target.getFullYear(), target.getMonth(), 1)).reduce((s, d) => s + (d.total || 0), 0);
      const outflows = expenses.filter(e => e.status === 'a_payer' && e.due_date && new Date(e.due_date) <= monthEnd && new Date(e.due_date) >= new Date(target.getFullYear(), target.getMonth(), 1)).reduce((s, e) => s + e.amount_ttc, 0);
      runningTreasury = runningTreasury + inflows - outflows;
      months.push({ name: MONTHS[target.getMonth()], treasury: runningTreasury, expected: inflows - outflows });
    }
    return months;
  }, [docs, expenses, treasuryTotal]);

  if (loading) return <Loader />;

  const years = [...new Set([new Date().getFullYear(), new Date().getFullYear() - 1, ...docs.map(d => new Date(d.issue_date).getFullYear())])].sort((a, b) => b - a);

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>📊 Tableau de bord financier</div>
          <div style={{ fontSize: 13, color: 'hsl(var(--text3))', marginTop: 4 }}>Vue consolidée CA / dépenses / marge / trésorerie</div>
        </div>
        <select className="form-select" style={{ maxWidth: 130 }} value={year} onChange={e => setYear(+e.target.value)}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12, marginBottom: 18 }}>
        <KPI label="Chiffre d'affaires" value={fC(revenue)} sub={`${yearInvoices.length} factures`} color="hsl(var(--primary))" icon="💰" />
        <KPI label="Dépenses" value={fC(expenseTotal)} sub={`${yearExpenses.length} dépenses`} color="hsl(var(--warning))" icon="📉" />
        <KPI label="Marge" value={fC(margin)} sub={`${marginPct}% du CA`} color={margin >= 0 ? 'hsl(var(--success))' : 'hsl(var(--danger))'} icon="📈" />
        <KPI label="Marge encaissée" value={fC(cashedMargin)} sub="Cash réel" color={cashedMargin >= 0 ? 'hsl(var(--success))' : 'hsl(var(--danger))'} icon="💵" />
        <KPI label="Encours clients" value={fC(encours)} sub="Factures non payées" color="hsl(var(--info))" icon="⏳" />
        <KPI label="Dettes fournisseurs" value={fC(dettes)} sub="Dépenses à payer" color="hsl(var(--danger))" icon="📋" />
        <KPI label="Trésorerie globale" value={fC(treasuryTotal)} sub={`${accounts.length} compte(s)`} color={treasuryTotal >= 0 ? 'hsl(var(--success))' : 'hsl(var(--danger))'} icon="🏦" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 14 }}>
        <div className="g-card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>CA vs Dépenses ({year})</div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 17%)" />
              <XAxis dataKey="name" stroke="hsl(225 12% 60%)" fontSize={11} />
              <YAxis stroke="hsl(225 12% 60%)" fontSize={11} tickFormatter={v => (v / 1000) + 'k'} />
              <Tooltip contentStyle={{ background: 'hsl(225 25% 8%)', border: '1px solid hsl(225 25% 17%)' }} formatter={(v: number) => fC(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="CA" fill="hsl(220 90% 64%)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Dépenses" fill="hsl(38 97% 50%)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Marge" fill="hsl(158 84% 35%)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="g-card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Dépenses par catégorie</div>
          {expByCat.length === 0
            ? <div style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune dépense</div>
            : <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={expByCat} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} innerRadius={45}>
                  {expByCat.map((entry, i) => <Cell key={i} fill={entry.color || PIE[i % PIE.length]} />)}
                </Pie>
                <Tooltip formatter={(v: number) => fC(v)} contentStyle={{ background: 'hsl(225 25% 8%)', border: '1px solid hsl(225 25% 17%)' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
        <div className="g-card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>🔮 Prévisionnel trésorerie (6 mois)</div>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={cashflow}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 17%)" />
              <XAxis dataKey="name" stroke="hsl(225 12% 60%)" fontSize={11} />
              <YAxis stroke="hsl(225 12% 60%)" fontSize={11} tickFormatter={v => (v / 1000) + 'k'} />
              <Tooltip formatter={(v: number) => fC(v)} contentStyle={{ background: 'hsl(225 25% 8%)', border: '1px solid hsl(225 25% 17%)' }} />
              <Area type="monotone" dataKey="treasury" name="Trésorerie projetée" stroke="hsl(220 90% 64%)" fill="hsl(220 90% 64% / 0.2)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="g-card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>🏆 Top clients ({year})</div>
          {topClients.length === 0
            ? <div style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune facture</div>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {topClients.map((c, i) => {
                const pct = revenue > 0 ? (c.total / revenue) * 100 : 0;
                const paidPct = c.total > 0 ? (c.paid / c.total) * 100 : 0;
                return (
                  <div key={i} style={{ fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                      <span style={{ fontWeight: 600 }}>{i + 1}. {c.name}</span>
                      <span><strong>{fC(c.total)}</strong> <span style={{ color: 'hsl(var(--text3))' }}>({c.count} fact.)</span></span>
                    </div>
                    <div style={{ height: 6, background: 'hsl(var(--bg3))', borderRadius: 3, overflow: 'hidden', display: 'flex' }}>
                      <div style={{ width: paidPct + '%', background: 'hsl(var(--success))' }} />
                      <div style={{ width: (pct - paidPct * pct / 100) + '%', background: 'hsl(var(--warning))' }} />
                    </div>
                  </div>
                );
              })}
            </div>}
        </div>
      </div>

      <div className="g-card" style={{ padding: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>📈 Evolution marge cumulée</div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={monthlyData.reduce<{ name: string; Marge: number }[]>((acc, m, i) => {
            const prev = i > 0 ? acc[i - 1].Marge : 0;
            acc.push({ name: m.name, Marge: prev + m.Marge });
            return acc;
          }, [])}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 17%)" />
            <XAxis dataKey="name" stroke="hsl(225 12% 60%)" fontSize={11} />
            <YAxis stroke="hsl(225 12% 60%)" fontSize={11} tickFormatter={v => (v / 1000) + 'k'} />
            <Tooltip formatter={(v: number) => fC(v)} contentStyle={{ background: 'hsl(225 25% 8%)', border: '1px solid hsl(225 25% 17%)' }} />
            <Line type="monotone" dataKey="Marge" stroke="hsl(158 84% 35%)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default FinancialDashboard;