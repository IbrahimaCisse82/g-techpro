import React, { useState, useEffect } from 'react';
import { MOCK, type User } from '@/data/mock';
import { fC, fDT, fD } from '@/lib/formatters';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';

interface DashboardProps { user: User; }

const Dashboard: React.FC<DashboardProps> = ({ user }) => {
  const [s, setS] = useState({ companies: 0, clients: 0, interventions: 0, revenue: 0, pending: 0, enCours: 0 });
  const [recent, setRecent] = useState<typeof MOCK.interventions>([]);
  const [allInts, setAllInts] = useState<typeof MOCK.interventions>([]);
  const [loading, setLoading] = useState(true);
  const isSuper = user.role === 'super_admin';
  const CID = user.company_id;

  useEffect(() => {
    if (isSuper) {
      const docs = MOCK.documents;
      const revenue = docs.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
      setS({ companies: MOCK.companies.length, clients: MOCK.clients.length, interventions: MOCK.interventions.length, revenue, pending: MOCK.interventions.filter(i => i.status === 'planifiee').length, enCours: MOCK.interventions.filter(i => i.status === 'en_cours').length });
      setRecent(MOCK.interventions.slice(0, 5));
    } else {
      const myClients = MOCK.clients.filter(c => c.company_id === CID);
      const myInts = MOCK.interventions.filter(i => i.company_id === CID && (user.role !== 'technicien' || i.assigned_to === user.id));
      const myDocs = MOCK.documents.filter(d => d.company_id === CID);
      const revenue = myDocs.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
      setS({ companies: 0, clients: myClients.length, interventions: myInts.length, revenue, pending: myInts.filter(i => i.status === 'planifiee').length, enCours: myInts.filter(i => i.status === 'en_cours').length });
      setAllInts(myInts);
      setRecent(myInts.slice(0, 5));
    }
    setLoading(false);
  }, [CID, isSuper, user.role, user.id]);

  if (loading) return <Loader />;

  const ROLE_INFO: Record<string, { icon: string; label: string; desc: string; color: string; bg: string; border: string }> = {
    technicien: { icon: '🔧', label: 'Vue Technicien', desc: 'Vous voyez uniquement vos interventions assignées', color: 'hsl(var(--warning))', bg: 'rgba(245,158,11,.06)', border: 'rgba(245,158,11,.12)' },
    assistant: { icon: '📋', label: 'Vue Assistant', desc: 'Accès gestion clients, interventions et planning', color: 'hsl(var(--info))', bg: 'rgba(8,145,178,.06)', border: 'rgba(8,145,178,.12)' },
    admin_entreprise: { icon: '👔', label: 'Vue Admin Entreprise', desc: 'Accès complet à votre entreprise', color: 'hsl(var(--primary))', bg: 'rgba(79,142,247,.06)', border: 'rgba(79,142,247,.12)' },
  };
  const roleInfo = !isSuper ? ROLE_INFO[user.role] : null;

  const METRICS = isSuper ? [
    { label: 'Entreprises', value: s.companies, icon: 'companies', color: '#4F8EF7', bg: 'rgba(79,142,247,.12)' },
    { label: 'Clients total', value: s.clients, icon: 'clients', color: '#10B981', bg: 'rgba(16,185,129,.12)' },
    { label: 'Interventions', value: s.interventions, icon: 'interventions', color: '#F59E0B', bg: 'rgba(245,158,11,.12)' },
    { label: 'CA encaissé', value: fC(s.revenue), icon: 'finance', color: '#6366F1', bg: 'rgba(99,102,241,.12)' },
  ] : [
    { label: 'Clients actifs', value: s.clients, icon: 'clients', color: '#10B981', bg: 'rgba(16,185,129,.12)' },
    { label: 'CA encaissé', value: fC(s.revenue), icon: 'finance', color: '#6366F1', bg: 'rgba(99,102,241,.12)' },
    { label: 'Planifiées', value: s.pending, icon: 'calendar', color: '#4F8EF7', bg: 'rgba(79,142,247,.12)' },
    { label: 'En cours', value: s.enCours, icon: 'interventions', color: '#F59E0B', bg: 'rgba(245,158,11,.12)' },
  ];

  // Activity chart data
  const months: { label: string; count: number }[] = [];
  const now = new Date();
  const sourceInts = isSuper ? MOCK.interventions : allInts;
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'][d.getMonth()];
    const mo = d.getMonth(), yr = d.getFullYear();
    const count = sourceInts.filter(x => { const dd = new Date(x.scheduled_at); return dd.getMonth() === mo && dd.getFullYear() === yr; }).length;
    months.push({ label, count });
  }
  const maxCount = Math.max(...months.map(m => m.count), 1);

  return (
    <div className="fade-up">
      {isSuper && (
        <div style={{ background: 'linear-gradient(135deg,rgba(99,102,241,.1),rgba(79,142,247,.1))', border: '1px solid rgba(99,102,241,.2)', borderRadius: 10, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 18 }}>⚡</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--accent))' }}>Vue Super Admin — Données consolidées</div>
            <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>{MOCK.companies.length} entreprises actives sur la plateforme</div>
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

      <div className="g4-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 18 }}>
        {METRICS.map(m => (
          <div key={m.label} className="metric-card">
            <div className="metric-icon" style={{ background: m.bg }}>
              <Ico n={m.icon} size={18} col={m.color} />
            </div>
            <div className="metric-label">{m.label}</div>
            <div className="metric-value">{m.value}</div>
          </div>
        ))}
      </div>

      {isSuper && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Entreprises sur la plateforme</div>
          <div className="g-card">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {['Entreprise', 'Plan', 'Clients', 'Utilisateurs', 'CA Mensuel', 'Licence', 'Statut'].map(c => <th key={c}>{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {MOCK.companies.map(co => (
                    <tr key={co.id}>
                      <td style={{ fontWeight: 500 }}>{co.name}</td>
                      <td><span className={`badge ${co.plan === 'enterprise' ? 'b-purple' : co.plan === 'pro' ? 'b-blue' : 'b-gray'}`}>{co.plan}</span></td>
                      <td>{co.client_count}</td>
                      <td>{co.user_count}</td>
                      <td style={{ fontWeight: 600 }}>{fC(co.monthly_revenue)}</td>
                      <td style={{ fontSize: 12, color: new Date(co.licence_expires_at) < new Date(Date.now() + 30 * 86400000) ? 'hsl(var(--warning))' : 'hsl(var(--text2))' }}>{fD(co.licence_expires_at)}</td>
                      <td><StatusBadge status="active" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, alignItems: 'start' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Activité — 6 derniers mois</div>
          <div className="g-card" style={{ padding: '16px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 120, padding: '0 4px' }}>
              {months.map((m, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  {m.count > 0 && <div style={{ fontSize: 10, color: 'hsl(var(--text3))', fontWeight: 700 }}>{m.count}</div>}
                  <div style={{
                    width: '100%',
                    background: i === 5 ? 'hsl(var(--primary))' : 'rgba(79,142,247,.25)',
                    borderRadius: '4px 4px 0 0',
                    height: Math.max((m.count / maxCount) * 96, m.count ? 4 : 0),
                    transition: 'height .4s cubic-bezier(.4,0,.2,1)'
                  }} />
                  <div style={{ fontSize: 10, color: 'hsl(var(--text3))', marginTop: 2 }}>{m.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Interventions récentes</div>
          <div className="g-card">
            {recent.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention</div>
            ) : recent.map(i => (
              <div key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid hsl(var(--border))', cursor: 'pointer' }}>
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
    </div>
  );
};

export default Dashboard;
