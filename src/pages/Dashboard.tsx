import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fDT, fD } from '@/lib/formatters';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
  AreaChart, Area, CartesianGrid,
} from 'recharts';

interface DashboardProps { user: AppUser; }

type InterventionRow = Tables<'interventions'> & {
  clients: { raison_sociale: string } | null;
};
type DocumentRow = Tables<'documents'>;
type CompanyRow = Tables<'companies'>;
type ProfileRow = Tables<'profiles'>;

interface TechPerf {
  name: string;
  total: number;
  done: number;
  enCours: number;
  avgHours: number | null;
}

const COLORS = {
  primary: 'hsl(220 90% 64%)',
  accent: 'hsl(239 84% 67%)',
  success: 'hsl(158 84% 35%)',
  warning: 'hsl(38 97% 50%)',
  destructive: 'hsl(349 89% 60%)',
  info: 'hsl(191 92% 36%)',
};

const PIE_COLORS = [COLORS.primary, COLORS.success, COLORS.warning, COLORS.destructive, COLORS.accent];
const MONTH_NAMES = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

interface TooltipEntry { name?: string | number; value?: string | number; color?: string }
interface TooltipProps { active?: boolean; payload?: TooltipEntry[]; label?: string | number }

const CustomTooltip = ({ active, payload, label }: TooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'hsl(225 25% 8%)', border: '1px solid hsl(225 25% 17%)', borderRadius: 10, padding: '8px 12px', fontSize: 12 }}>
      <div style={{ fontWeight: 700, marginBottom: 4, color: 'hsl(222 71% 93%)' }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          <span>{p.name}</span>
          <strong>{typeof p.value === 'number' && p.value > 1000 ? fC(p.value) : p.value}</strong>
        </div>
      ))}
    </div>
  );
};

interface ChartEntry { name: string; [key: string]: string | number; }
interface PieEntry { name: string; value: number; color: string; }

const Dashboard: React.FC<DashboardProps> = ({ user }) => {
  const [s, setS] = useState({ companies: 0, clients: 0, interventions: 0, revenue: 0, pending: 0, enCours: 0, terminee: 0, urgentes: 0 });
  const [recent, setRecent] = useState<InterventionRow[]>([]);
  const [companiesList, setCompaniesList] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [monthlyData, setMonthlyData] = useState<ChartEntry[]>([]);
  const [intStatusData, setIntStatusData] = useState<PieEntry[]>([]);
  const [docTypeData, setDocTypeData] = useState<PieEntry[]>([]);
  const [todayInts, setTodayInts] = useState<InterventionRow[]>([]);
  const [weekInts, setWeekInts] = useState<InterventionRow[]>([]);
  const [techPerfs, setTechPerfs] = useState<TechPerf[]>([]);
  const [flowData, setFlowData] = useState<{
    demandes: number; diagDemandes: number; depDemandes: number;
    diagEnCours: number; depEnCours: number;
    diagTerminees: number; depTerminees: number;
    devisEnAttente: number; devisAcceptes: number; devisRefuses: number;
    facturesPendantes: number; facturesPayees: number;
    tauxConversion: number; delaiMoyen: number;
    recentFlow: { title: string; service_type: string; status: string; client: string; hasDevis: boolean; hasFacture: boolean; facturePayee: boolean }[];
  }>({
    demandes: 0, diagDemandes: 0, depDemandes: 0,
    diagEnCours: 0, depEnCours: 0,
    diagTerminees: 0, depTerminees: 0,
    devisEnAttente: 0, devisAcceptes: 0, devisRefuses: 0,
    facturesPendantes: 0, facturesPayees: 0,
    tauxConversion: 0, delaiMoyen: 0, recentFlow: [],
  });
  const isSuper = user.role === 'super_admin';
  const isTech = user.role === 'technicien';
  const isAdmin = user.role === 'admin_entreprise';

  useEffect(() => {
    const load = async () => {
      const [
        { count: compCount },
        { data: allClients },
        { data: allInts },
        { data: allDocs },
        { data: comps },
        { data: profiles },
      ] = await Promise.all([
        supabase.from('companies').select('*', { count: 'exact', head: true }),
        supabase.from('clients').select('id'),
        supabase.from('interventions').select('*, clients(raison_sociale)').order('scheduled_at', { ascending: false }),
        supabase.from('documents').select('*'),
        isSuper ? supabase.from('companies').select('*') : Promise.resolve({ data: [] as CompanyRow[] }),
        supabase.from('profiles').select('user_id, first_name, last_name'),
      ]);

      const ints: InterventionRow[] = (isTech
        ? (allInts || []).filter(i => i.assigned_to === user.user_id)
        : allInts) as InterventionRow[] || [];
      const docs: DocumentRow[] = (allDocs || []) as DocumentRow[];
      const revenue = docs.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);

      // ── Business Flow Data ──
      const demandes = ints.filter(i => i.status === 'demande');
      const diagInts = ints.filter(i => i.service_type === 'diagnostic');
      const depInts = ints.filter(i => i.service_type === 'depannage');
      const devis = docs.filter(d => d.type === 'devis');
      const factures = docs.filter(d => d.type === 'facture');
      const intIds = new Set(ints.map(i => i.id));

      // Compute avg days from demande creation to terminee
      const terminedInts = ints.filter(i => i.status === 'terminee' && i.completed_at);
      const durations = terminedInts.map(i => (new Date(i.completed_at!).getTime() - new Date(i.created_at).getTime()) / 86400000).filter(d => d > 0);
      const avgDays = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length * 10) / 10 : 0;

      // Taux conversion devis → facture
      const devisAcceptes = devis.filter(d => d.payment_status === 'accepte').length;
      const tauxConv = devis.length > 0 ? Math.round(devisAcceptes / devis.length * 100) : 0;

      // Recent flow items (last 8 interventions with linked docs)
      const recentFlow = ints.slice(0, 8).map(i => {
        const linkedDevis = devis.find(d => d.intervention_id === i.id);
        const linkedFacture = factures.find(d => d.intervention_id === i.id);
        return {
          title: i.title,
          service_type: i.service_type || 'depannage',
          status: i.status,
          client: i.clients?.raison_sociale || '—',
          hasDevis: !!linkedDevis,
          hasFacture: !!linkedFacture,
          facturePayee: linkedFacture?.payment_status === 'paye',
        };
      });

      setFlowData({
        demandes: demandes.length,
        diagDemandes: demandes.filter(i => i.service_type === 'diagnostic').length,
        depDemandes: demandes.filter(i => i.service_type === 'depannage').length,
        diagEnCours: diagInts.filter(i => i.status === 'en_cours').length,
        depEnCours: depInts.filter(i => i.status === 'en_cours').length,
        diagTerminees: diagInts.filter(i => i.status === 'terminee').length,
        depTerminees: depInts.filter(i => i.status === 'terminee').length,
        devisEnAttente: devis.filter(d => d.payment_status === 'en_attente').length,
        devisAcceptes,
        devisRefuses: devis.filter(d => d.payment_status === 'refuse').length,
        facturesPendantes: factures.filter(d => d.payment_status === 'en_attente' || d.payment_status === 'retard').length,
        facturesPayees: factures.filter(d => d.payment_status === 'paye').length,
        tauxConversion: tauxConv,
        delaiMoyen: avgDays,
        recentFlow,
      });

      // Today and this week interventions
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      const weekStart = new Date(now); weekStart.setDate(now.getDate() - now.getDay() + 1);
      const weekEnd = new Date(weekStart); weekEnd.setDate(weekStart.getDate() + 7);

      const todayList = ints.filter(i => i.scheduled_at?.startsWith(todayStr));
      const weekList = ints.filter(i => {
        if (!i.scheduled_at) return false;
        const d = new Date(i.scheduled_at);
        return d >= weekStart && d < weekEnd;
      });

      setTodayInts(todayList);
      setWeekInts(weekList);

      setS({
        companies: compCount || 0,
        clients: allClients?.length || 0,
        interventions: ints.length,
        revenue,
        pending: ints.filter(i => i.status === 'planifiee').length,
        enCours: ints.filter(i => i.status === 'en_cours').length,
        terminee: ints.filter(i => i.status === 'terminee').length,
        urgentes: ints.filter(i => i.priority === 'urgente' && i.status !== 'terminee' && i.status !== 'annulee').length,
      });
      setRecent(ints.slice(0, 5));
      setCompaniesList((comps || []) as CompanyRow[]);

      // Monthly revenue chart (last 6 months)
      const monthly: ChartEntry[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const paid = docs.filter(doc => doc.payment_status === 'paye' && doc.issue_date?.startsWith(monthKey)).reduce((s, doc) => s + (doc.total || 0), 0);
        const unpaid = docs.filter(doc => doc.payment_status !== 'paye' && doc.issue_date?.startsWith(monthKey)).reduce((s, doc) => s + (doc.total || 0), 0);
        monthly.push({ name: MONTH_NAMES[d.getMonth()], Encaissé: paid, 'En attente': unpaid });
      }
      setMonthlyData(monthly);

      // Interventions by status
      const statusMap: Record<string, { label: string; color: string }> = {
        planifiee: { label: 'Planifiées', color: COLORS.primary },
        en_cours: { label: 'En cours', color: COLORS.warning },
        terminee: { label: 'Terminées', color: COLORS.success },
        annulee: { label: 'Annulées', color: COLORS.destructive },
      };
      const statusCounts: Record<string, number> = {};
      ints.forEach(i => { statusCounts[i.status] = (statusCounts[i.status] || 0) + 1; });
      setIntStatusData(Object.entries(statusCounts).map(([k, v]) => ({
        name: statusMap[k]?.label || k, value: v, color: statusMap[k]?.color || COLORS.info,
      })));

      // Documents by type
      const typeMap: Record<string, { label: string; color: string }> = {
        facture: { label: 'Factures', color: COLORS.primary },
        devis: { label: 'Devis', color: COLORS.accent },
        avoir: { label: 'Avoirs', color: COLORS.warning },
      };
      const typeCounts: Record<string, number> = {};
      docs.forEach(d => { typeCounts[d.type] = (typeCounts[d.type] || 0) + 1; });
      setDocTypeData(Object.entries(typeCounts).map(([k, v]) => ({
        name: typeMap[k]?.label || k, value: v, color: typeMap[k]?.color || COLORS.info,
      })));

      // Technician performance stats
      const profileMap = new Map((profiles || []).map(p => [p.user_id, `${p.first_name} ${p.last_name}`.trim() || p.user_id]));
      const techMap = new Map<string, { total: number; done: number; enCours: number; durations: number[] }>();
      ints.forEach(i => {
        if (!i.assigned_to) return;
        if (!techMap.has(i.assigned_to)) techMap.set(i.assigned_to, { total: 0, done: 0, enCours: 0, durations: [] });
        const t = techMap.get(i.assigned_to)!;
        t.total++;
        if (i.status === 'terminee') {
          t.done++;
          if (i.scheduled_at && i.completed_at) {
            const hrs = (new Date(i.completed_at).getTime() - new Date(i.scheduled_at).getTime()) / 3600000;
            if (hrs > 0) t.durations.push(hrs);
          }
        }
        if (i.status === 'en_cours') t.enCours++;
      });
      const perfs: TechPerf[] = Array.from(techMap.entries()).map(([uid, d]) => ({
        name: profileMap.get(uid) || 'Inconnu',
        total: d.total,
        done: d.done,
        enCours: d.enCours,
        avgHours: d.durations.length ? Math.round(d.durations.reduce((a, b) => a + b, 0) / d.durations.length * 10) / 10 : null,
      })).sort((a, b) => b.done - a.done);
      setTechPerfs(perfs);

      setLoading(false);
    };
    load();
  }, [isSuper, isTech, user.user_id]);

  if (loading) return <Loader />;

  const ROLE_INFO: Record<string, { icon: string; label: string; desc: string; color: string; bg: string; border: string }> = {
    technicien: { icon: '🔧', label: 'Vue Technicien', desc: 'Vos interventions assignées et votre planning', color: 'hsl(var(--warning))', bg: 'rgba(245,158,11,.06)', border: 'rgba(245,158,11,.12)' },
    assistant: { icon: '📋', label: 'Vue Assistant', desc: 'Gestion clients, interventions et planning', color: 'hsl(var(--info))', bg: 'rgba(8,145,178,.06)', border: 'rgba(8,145,178,.12)' },
    admin_entreprise: { icon: '👔', label: 'Vue Admin Entreprise', desc: 'Accès complet — finances, utilisateurs, clients', color: 'hsl(var(--primary))', bg: 'rgba(79,142,247,.06)', border: 'rgba(79,142,247,.12)' },
  };
  const roleInfo = !isSuper ? ROLE_INFO[user.role] : null;

  // ──── Technicien-specific metrics ────
  const TECH_METRICS = [
    { label: "Aujourd'hui", value: todayInts.length, icon: 'calendar', color: '#4F8EF7', bg: 'rgba(79,142,247,.12)' },
    { label: 'En cours', value: s.enCours, icon: 'clock', color: '#F59E0B', bg: 'rgba(245,158,11,.12)' },
    { label: 'Terminées', value: s.terminee, icon: 'check', color: '#10B981', bg: 'rgba(16,185,129,.12)' },
    { label: 'Urgentes', value: s.urgentes, icon: 'interventions', color: '#EF4444', bg: 'rgba(239,68,68,.12)' },
  ];

  const ADMIN_METRICS = [
    { label: 'Clients actifs', value: s.clients, icon: 'clients', color: '#10B981', bg: 'rgba(16,185,129,.12)' },
    { label: 'CA encaissé', value: fC(s.revenue), icon: 'finance', color: '#6366F1', bg: 'rgba(99,102,241,.12)' },
    { label: 'Interventions', value: s.interventions, icon: 'interventions', color: '#F59E0B', bg: 'rgba(245,158,11,.12)' },
    { label: 'En cours', value: s.enCours, icon: 'clock', color: '#4F8EF7', bg: 'rgba(79,142,247,.12)' },
  ];

  const SUPER_METRICS = [
    { label: 'Entreprises', value: s.companies, icon: 'companies', color: '#4F8EF7', bg: 'rgba(79,142,247,.12)' },
    { label: 'Clients total', value: s.clients, icon: 'clients', color: '#10B981', bg: 'rgba(16,185,129,.12)' },
    { label: 'Interventions', value: s.interventions, icon: 'interventions', color: '#F59E0B', bg: 'rgba(245,158,11,.12)' },
    { label: 'CA encaissé', value: fC(s.revenue), icon: 'finance', color: '#6366F1', bg: 'rgba(99,102,241,.12)' },
  ];

  const METRICS = isSuper ? SUPER_METRICS : isTech ? TECH_METRICS : ADMIN_METRICS;

  const priorityColor = (p: string) => p === 'urgente' ? 'hsl(var(--destructive))' : p === 'haute' ? 'hsl(var(--warning))' : 'hsl(var(--text3))';

  return (
    <div className="fade-up">
      {isSuper && (
        <div style={{ background: 'linear-gradient(135deg,rgba(99,102,241,.1),rgba(79,142,247,.1))', border: '1px solid rgba(99,102,241,.2)', borderRadius: 10, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 18 }}>⚡</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--accent))' }}>Vue Super Admin — Données consolidées</div>
            <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>{s.companies} entreprises actives sur la plateforme</div>
          </div>
        </div>
      )}
      {roleInfo && (
        <div style={{ background: roleInfo.bg, border: `1px solid ${roleInfo.border}`, borderRadius: 12, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20 }}>{roleInfo.icon}</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: roleInfo.color }}>{roleInfo.label}</div>
            <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 2 }}>{roleInfo.desc}</div>
          </div>
        </div>
      )}

      {/* Metric Cards */}
      <div className="dash-metrics">
        {METRICS.map(m => (
          <div key={m.label} className="metric-card">
            <div className="metric-icon" style={{ background: m.bg }}><Ico n={m.icon} size={18} col={m.color} /></div>
            <div className="metric-label">{m.label}</div>
            <div className="metric-value">{m.value}</div>
          </div>
        ))}
      </div>

      {/* ──── Technicien Dashboard ──── */}
      {isTech && (
        <>
          {/* Today's schedule */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>📅 Planning du jour</div>
            <div className="g-card">
              {todayInts.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention prévue aujourd'hui</div>
              ) : todayInts.map(i => (
                <div key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid hsl(var(--border))' }}>
                  <div style={{ width: 4, height: 36, borderRadius: 3, flexShrink: 0, background: priorityColor(i.priority) }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{i.title}</div>
                    <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginTop: 1 }}>{i.clients?.raison_sociale || '—'} • {i.type}</div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <StatusBadge status={i.status} />
                    <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginTop: 3 }}>{fDT(i.scheduled_at)}</div>
                  </div>
                  {i.priority === 'urgente' && <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(239,68,68,.12)', color: 'hsl(var(--destructive))', fontWeight: 700 }}>URGENT</span>}
                </div>
              ))}
            </div>
          </div>

          {/* Weekly overview */}
          <div className="dash-charts-row">
            <div className="g-card" style={{ padding: '16px 16px 8px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 14 }}>Mes interventions par statut</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={intStatusData} barCategoryGap="20%">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 12%)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="value" name="Nombre" radius={[6, 6, 0, 0]}>
                    {intStatusData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Cette semaine ({weekInts.length})</div>
              <div className="g-card">
                {weekInts.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention cette semaine</div>
                ) : weekInts.slice(0, 6).map(i => (
                  <div key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', borderBottom: '1px solid hsl(var(--border))' }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: i.status === 'en_cours' ? 'hsl(var(--warning))' : i.status === 'terminee' ? 'hsl(var(--success))' : 'hsl(var(--primary))' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.title}</div>
                      <div style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{i.clients?.raison_sociale}</div>
                    </div>
                    <StatusBadge status={i.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ──── Admin / Super Admin Dashboard ──── */}
      {!isTech && (
        <>
          {/* Charts Row */}
          <div className="dash-charts-row">
            <div className="g-card" style={{ padding: '16px 16px 8px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 14 }}>CA mensuel</div>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={monthlyData}>
                  <defs>
                    <linearGradient id="gradEncaisse" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.success} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={COLORS.success} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradAttente" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.warning} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={COLORS.warning} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 12%)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} tickFormatter={v => v >= 1000000 ? (v / 1000000).toFixed(1) + 'M' : v >= 1000 ? (v / 1000).toFixed(0) + 'K' : v} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="Encaissé" stroke={COLORS.success} fill="url(#gradEncaisse)" strokeWidth={2} />
                  <Area type="monotone" dataKey="En attente" stroke={COLORS.warning} fill="url(#gradAttente)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="g-card" style={{ padding: '16px 16px 8px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 14 }}>Interventions par statut</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={intStatusData} barCategoryGap="20%">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 12%)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="value" name="Nombre" radius={[6, 6, 0, 0]}>
                    {intStatusData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Second Charts Row + Recent */}
          <div className="dash-charts-row2">
            <div className="g-card" style={{ padding: '16px 16px 8px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Répartition documents</div>
              {docTypeData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={docTypeData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value" stroke="none">
                      {docTypeData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend iconType="circle" iconSize={8} formatter={(v: string) => <span style={{ fontSize: 12, color: 'hsl(222 24% 51%)' }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucun document</div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Interventions récentes</div>
              <div className="g-card">
                {recent.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention</div>
                ) : recent.map(i => (
                  <div key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid hsl(var(--border))' }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: i.status === 'en_cours' ? 'hsl(var(--warning))' : i.status === 'terminee' ? 'hsl(var(--success))' : 'hsl(var(--primary))' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.title}</div>
                      <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginTop: 1 }}>{i.clients?.raison_sociale || '—'}</div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <StatusBadge status={i.status} />
                      <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginTop: 3 }}>{fDT(i.scheduled_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Business Flow Pipeline ── */}
          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>🔄 Suivi des flux métier</div>

            {/* Pipeline KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 14 }}>
              {[
                { label: 'Demandes en attente', value: flowData.demandes, color: '#0891B2', bg: 'rgba(8,145,178,.1)', icon: '📥' },
                { label: 'Diagnostics en cours', value: flowData.diagEnCours, color: '#06B6D4', bg: 'rgba(6,182,212,.1)', icon: '🔍' },
                { label: 'Dépannages en cours', value: flowData.depEnCours, color: '#8B5CF6', bg: 'rgba(139,92,246,.1)', icon: '🔧' },
                { label: 'Devis en attente', value: flowData.devisEnAttente, color: '#F59E0B', bg: 'rgba(245,158,11,.1)', icon: '📄' },
                { label: 'Factures à encaisser', value: flowData.facturesPendantes, color: '#EF4444', bg: 'rgba(239,68,68,.1)', icon: '💳' },
                { label: 'Taux conversion devis', value: `${flowData.tauxConversion}%`, color: '#10B981', bg: 'rgba(16,185,129,.1)', icon: '📈' },
              ].map(kpi => (
                <div key={kpi.label} style={{ background: kpi.bg, border: `1px solid ${kpi.color}22`, borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
                  <div style={{ fontSize: 18, marginBottom: 4 }}>{kpi.icon}</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: kpi.color }}>{kpi.value}</div>
                  <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginTop: 2 }}>{kpi.label}</div>
                </div>
              ))}
            </div>

            {/* Visual Pipeline */}
            <div className="g-card" style={{ padding: '16px 18px', marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14, color: 'hsl(var(--text2))' }}>Pipeline visuel</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 0, overflowX: 'auto', paddingBottom: 8 }}>
                {[
                  { label: 'Demandes', count: flowData.demandes, sub: `${flowData.diagDemandes} diag · ${flowData.depDemandes} dép.`, color: '#0891B2', bg: 'rgba(8,145,178,.12)' },
                  { label: 'Devis', count: flowData.devisEnAttente + flowData.devisAcceptes + flowData.devisRefuses, sub: `${flowData.devisAcceptes} ✓ · ${flowData.devisEnAttente} ⏳ · ${flowData.devisRefuses} ✗`, color: '#F59E0B', bg: 'rgba(245,158,11,.12)' },
                  { label: 'En cours', count: flowData.diagEnCours + flowData.depEnCours, sub: `${flowData.diagEnCours} diag · ${flowData.depEnCours} dép.`, color: '#4F8EF7', bg: 'rgba(79,142,247,.12)' },
                  { label: 'Terminées', count: flowData.diagTerminees + flowData.depTerminees, sub: `${flowData.diagTerminees} diag · ${flowData.depTerminees} dép.`, color: '#10B981', bg: 'rgba(16,185,129,.12)' },
                  { label: 'Facturées', count: flowData.facturesPayees + flowData.facturesPendantes, sub: `${flowData.facturesPayees} payées · ${flowData.facturesPendantes} en att.`, color: '#6366F1', bg: 'rgba(99,102,241,.12)' },
                ].map((stage, idx, arr) => (
                  <React.Fragment key={stage.label}>
                    <div style={{ minWidth: 130, flex: 1, background: stage.bg, border: `1px solid ${stage.color}25`, borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: stage.color, textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 4 }}>{stage.label}</div>
                      <div style={{ fontSize: 22, fontWeight: 800, color: stage.color }}>{stage.count}</div>
                      <div style={{ fontSize: 10, color: 'hsl(var(--text3))', marginTop: 4 }}>{stage.sub}</div>
                    </div>
                    {idx < arr.length - 1 && (
                      <div style={{ padding: '0 4px', color: 'hsl(var(--text3))', fontSize: 16, flexShrink: 0 }}>→</div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Recent flow items */}
            {flowData.recentFlow.length > 0 && (
              <div className="g-card">
                <div style={{ padding: '12px 16px 8px', fontSize: 13, fontWeight: 700, color: 'hsl(var(--text2))' }}>Suivi récent des interventions</div>
                <div className="table-wrap"><table>
                  <thead><tr>{['Intervention', 'Client', 'Service', 'Statut', 'Devis', 'Facture', 'Payé'].map(c => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>{flowData.recentFlow.map((f, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 600, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.title}</td>
                      <td style={{ color: 'hsl(var(--text2))', fontSize: 12 }}>{f.client}</td>
                      <td><span className={`badge ${f.service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>{f.service_type === 'diagnostic' ? '🔍' : '🔧'} {f.service_type === 'diagnostic' ? 'Diag.' : 'Dép.'}</span></td>
                      <td><StatusBadge status={f.status} /></td>
                      <td style={{ textAlign: 'center' }}>{f.hasDevis ? <span style={{ color: 'hsl(var(--success))' }}>✓</span> : <span style={{ color: 'hsl(var(--text3))' }}>—</span>}</td>
                      <td style={{ textAlign: 'center' }}>{f.hasFacture ? <span style={{ color: 'hsl(var(--success))' }}>✓</span> : <span style={{ color: 'hsl(var(--text3))' }}>—</span>}</td>
                      <td style={{ textAlign: 'center' }}>{f.facturePayee ? <span className="badge b-green">✓ Payé</span> : f.hasFacture ? <span className="badge b-yellow">En att.</span> : <span style={{ color: 'hsl(var(--text3))' }}>—</span>}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              </div>
            )}

            {/* Flow summary bar */}
            <div style={{ display: 'flex', gap: 14, marginTop: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>
                ⏱ Délai moyen demande→clôture : <strong style={{ color: 'hsl(var(--text1))' }}>{flowData.delaiMoyen} jours</strong>
              </div>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>
                📊 Conversion devis→facture : <strong style={{ color: flowData.tauxConversion >= 50 ? 'hsl(var(--success))' : 'hsl(var(--warning))' }}>{flowData.tauxConversion}%</strong>
              </div>
            </div>
          </div>

          {/* Technician Performance */}
          {techPerfs.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>📊 Performance par technicien</div>
              <div className="dash-charts-row">
                <div className="g-card" style={{ padding: '16px 16px 8px' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'hsl(var(--text2))' }}>Interventions réalisées</div>
                  <ResponsiveContainer width="100%" height={Math.max(180, techPerfs.length * 40)}>
                    <BarChart data={techPerfs} layout="vertical" barCategoryGap="20%">
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(225 25% 12%)" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: 'hsl(222 24% 51%)' }} axisLine={false} tickLine={false} width={100} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="done" name="Terminées" fill={COLORS.success} radius={[0, 6, 6, 0]} />
                      <Bar dataKey="enCours" name="En cours" fill={COLORS.warning} radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="g-card">
                  <div style={{ padding: '14px 16px 8px', fontSize: 13, fontWeight: 600, color: 'hsl(var(--text2))' }}>Détail par technicien</div>
                  <div className="table-wrap"><table>
                    <thead><tr>{['Technicien', 'Total', 'Terminées', 'En cours', 'Temps moy.'].map(c => <th key={c}>{c}</th>)}</tr></thead>
                    <tbody>{techPerfs.map(t => (
                      <tr key={t.name}>
                        <td style={{ fontWeight: 500 }}>{t.name}</td>
                        <td>{t.total}</td>
                        <td><span style={{ color: COLORS.success, fontWeight: 600 }}>{t.done}</span></td>
                        <td><span style={{ color: COLORS.warning, fontWeight: 600 }}>{t.enCours}</span></td>
                        <td>{t.avgHours != null ? `${t.avgHours}h` : '—'}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Companies table (super admin only) */}
      {isSuper && companiesList.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Entreprises sur la plateforme</div>
          <div className="g-card"><div className="table-wrap"><table>
            <thead><tr>{['Entreprise', 'Plan', 'Clients', 'Utilisateurs', 'CA Mensuel', 'Licence', 'Statut'].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{companiesList.map(co => (
              <tr key={co.id}>
                <td style={{ fontWeight: 500 }}>{co.name}</td>
                <td><span className={`badge ${co.plan === 'enterprise' ? 'b-purple' : co.plan === 'pro' ? 'b-blue' : 'b-gray'}`}>{co.plan}</span></td>
                <td>{co.client_count}</td><td>{co.user_count}</td>
                <td style={{ fontWeight: 600 }}>{fC(co.monthly_revenue)}</td>
                <td style={{ fontSize: 12, color: co.licence_expires_at && new Date(co.licence_expires_at) < new Date(Date.now() + 30 * 86400000) ? 'hsl(var(--warning))' : 'hsl(var(--text2))' }}>{fD(co.licence_expires_at)}</td>
                <td><StatusBadge status={co.status || 'active'} /></td>
              </tr>
            ))}</tbody>
          </table></div></div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;