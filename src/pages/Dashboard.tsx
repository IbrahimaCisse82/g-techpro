import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC, fDT, fD } from '@/lib/formatters';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';

interface DashboardProps { user: AppUser; }

const Dashboard: React.FC<DashboardProps> = ({ user }) => {
  const [s, setS] = useState({ companies: 0, clients: 0, interventions: 0, revenue: 0, pending: 0, enCours: 0 });
  const [recent, setRecent] = useState<any[]>([]);
  const [companiesList, setCompaniesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const isSuper = user.role === 'super_admin';
  const CID = user.company_id;

  useEffect(() => {
    const load = async () => {
      if (isSuper) {
        const [{ count: compCount }, { count: clientCount }, { data: ints }, { data: docs }, { data: comps }] = await Promise.all([
          supabase.from('companies').select('*', { count: 'exact', head: true }),
          supabase.from('clients').select('*', { count: 'exact', head: true }),
          supabase.from('interventions').select('*, clients(raison_sociale), profiles!interventions_assigned_to_fkey(first_name, last_name)').order('scheduled_at', { ascending: false }).limit(5),
          supabase.from('documents').select('total, payment_status'),
          supabase.from('companies').select('*'),
        ]);
        const revenue = docs?.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0) || 0;
        const allInts = ints || [];
        setS({
          companies: compCount || 0, clients: clientCount || 0, interventions: allInts.length,
          revenue, pending: allInts.filter(i => i.status === 'planifiee').length, enCours: allInts.filter(i => i.status === 'en_cours').length
        });
        setRecent(allInts);
        setCompaniesList(comps || []);
      } else {
        const [{ data: myClients }, { data: myInts }, { data: myDocs }] = await Promise.all([
          supabase.from('clients').select('id'),
          supabase.from('interventions').select('*, clients(raison_sociale), profiles!interventions_assigned_to_fkey(first_name, last_name)')
            .order('scheduled_at', { ascending: false })
            .limit(5)
            .then(res => {
              if (user.role === 'technicien') {
                return { data: res.data?.filter(i => i.assigned_to === user.user_id) || [] };
              }
              return res;
            }),
          supabase.from('documents').select('total, payment_status'),
        ]);
        const revenue = myDocs?.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0) || 0;
        const allInts = myInts || [];
        setS({
          companies: 0, clients: myClients?.length || 0, interventions: allInts.length,
          revenue, pending: allInts.filter(i => i.status === 'planifiee').length, enCours: allInts.filter(i => i.status === 'en_cours').length
        });
        setRecent(allInts);
      }
      setLoading(false);
    };
    load();
  }, [CID, isSuper, user.role, user.user_id]);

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

      <div className="g4-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 18 }}>
        {METRICS.map(m => (
          <div key={m.label} className="metric-card">
            <div className="metric-icon" style={{ background: m.bg }}><Ico n={m.icon} size={18} col={m.color} /></div>
            <div className="metric-label">{m.label}</div>
            <div className="metric-value">{m.value}</div>
          </div>
        ))}
      </div>

      {isSuper && companiesList.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Entreprises sur la plateforme</div>
          <div className="g-card"><div className="table-wrap"><table>
            <thead><tr>{['Entreprise', 'Plan', 'Clients', 'Utilisateurs', 'CA Mensuel', 'Licence', 'Statut'].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{companiesList.map(co => (
              <tr key={co.id}>
                <td style={{ fontWeight: 500 }}>{co.name}</td>
                <td><span className={`badge ${co.plan === 'enterprise' ? 'b-purple' : co.plan === 'pro' ? 'b-blue' : 'b-gray'}`}>{co.plan}</span></td>
                <td>{co.client_count}</td><td>{co.user_count}</td>
                <td style={{ fontWeight: 600 }}>{fC(co.monthly_revenue)}</td>
                <td style={{ fontSize: 12, color: new Date(co.licence_expires_at) < new Date(Date.now() + 30 * 86400000) ? 'hsl(var(--warning))' : 'hsl(var(--text2))' }}>{fD(co.licence_expires_at)}</td>
                <td><StatusBadge status="active" /></td>
              </tr>
            ))}</tbody>
          </table></div></div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, alignItems: 'start' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Interventions récentes</div>
          <div className="g-card">
            {recent.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention</div>
              : recent.map(i => (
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
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Résumé financier</div>
          <div className="g-card" style={{ padding: 20 }}>
            <div style={{ fontSize: 13, color: 'hsl(var(--text2))' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>CA encaissé <strong style={{ color: 'hsl(var(--success))' }}>{fC(s.revenue)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>Interventions planifiées <strong>{s.pending}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>Interventions en cours <strong style={{ color: 'hsl(var(--warning))' }}>{s.enCours}</strong></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
