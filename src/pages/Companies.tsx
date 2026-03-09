import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import StatusBadge from '@/components/StatusBadge';

type CompanyRow = Tables<'companies'>;

const CompaniesPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const [items, setItems] = useState<CompanyRow[]>([]);

  useEffect(() => {
    supabase.from('companies').select('*').order('name').then(({ data }) => setItems(data || []));
  }, []);

  const toggleSuspend = async (co: CompanyRow) => {
    const newStatus = co.status === 'suspended' ? 'active' : 'suspended';
    await supabase.from('companies').update({ status: newStatus }).eq('id', co.id);
    setItems(p => p.map(x => x.id === co.id ? { ...x, status: newStatus } : x));
    toast.success(newStatus === 'suspended' ? 'Entreprise suspendue' : 'Entreprise réactivée');
  };

  return (
    <div className="fade-up">
      <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px', marginBottom: 20 }}>Entreprises ({items.length})</div>
      <div className="g-card"><div className="table-wrap"><table>
        <thead><tr>{['Entreprise', 'Plan', 'Clients', 'Utilisateurs', 'CA Mensuel', 'Licence', 'Statut', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{items.map(co => (
          <tr key={co.id}>
            <td style={{ fontWeight: 500 }}>{co.name}</td>
            <td><span className={`badge ${co.plan === 'enterprise' ? 'b-purple' : co.plan === 'pro' ? 'b-blue' : 'b-gray'}`}>{co.plan}</span></td>
            <td>{co.client_count || '—'}</td>
            <td>{co.user_count || '—'}</td>
            <td style={{ fontWeight: 600 }}>{co.monthly_revenue ? fC(co.monthly_revenue) : '—'}</td>
            <td style={{ fontSize: 12, color: co.licence_expires_at && new Date(co.licence_expires_at) < new Date(Date.now() + 30 * 86400000) ? 'hsl(var(--warning))' : 'hsl(var(--text2))' }}>{fD(co.licence_expires_at)}</td>
            <td><StatusBadge status={co.status || 'active'} /></td>
            <td><button className="btn btn-ghost btn-xs" style={{ color: co.status === 'suspended' ? 'hsl(var(--success))' : 'hsl(var(--warning))', fontSize: 11, padding: '3px 10px' }} onClick={() => toggleSuspend(co)}>{co.status === 'suspended' ? 'Réactiver' : 'Suspendre'}</button></td>
          </tr>
        ))}</tbody>
      </table></div></div>
    </div>
  );
};
export default CompaniesPage;
