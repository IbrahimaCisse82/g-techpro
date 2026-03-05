import React, { useState } from 'react';
import { MOCK, type User } from '@/data/mock';
import { fC, fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';

const CompaniesPage: React.FC<{ user: User }> = ({ user }) => {
  const [items, setItems] = useState([...MOCK.companies]);

  const toggleSuspend = (co: typeof MOCK.companies[0]) => {
    const newStatus = co.status === 'suspended' ? 'active' : 'suspended';
    const mi = MOCK.companies.findIndex(x => x.id === co.id);
    if (mi >= 0) MOCK.companies[mi].status = newStatus;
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
