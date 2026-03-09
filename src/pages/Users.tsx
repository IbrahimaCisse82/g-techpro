import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables, Enums } from '@/integrations/supabase/types';
import { fD } from '@/lib/formatters';
import StatusBadge from '@/components/StatusBadge';

const RL: Record<string, string> = { super_admin: '⚡ Super Admin', admin_entreprise: '👔 Admin', technicien: '🔧 Technicien', assistant: '📋 Assistant' };

interface UserWithRole extends Tables<'profiles'> {
  role: Enums<'app_role'>;
  company_name: string;
}

const UsersPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const [items, setItems] = useState<UserWithRole[]>([]);

  useEffect(() => {
    const load = async () => {
      const { data: profiles } = await supabase.from('profiles').select('*, companies(name)').order('first_name');
      if (!profiles) return;

      const { data: roles } = await supabase.from('user_roles').select('user_id, role');
      const roleMap = new Map(roles?.map(r => [r.user_id, r.role]) || []);

      setItems(profiles.map(p => ({
        ...p,
        role: roleMap.get(p.user_id) || 'technicien',
        company_name: (p as any).companies?.name || '—',
      })));
    };
    load();
  }, []);

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div style={{ fontSize: 22, fontWeight: 800 }}>Utilisateurs ({items.length})</div>
      </div>
      <div className="g-card"><div className="table-wrap"><table>
        <thead><tr>{['Utilisateur', 'Rôle', 'Entreprise', 'Dernière connexion', '2FA', 'Statut'].map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{items.map(u => {
          const ini = ((u.first_name[0] || u.email[0] || '?') + (u.last_name[0] || '')).toUpperCase();
          return (
            <tr key={u.id}>
              <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--grad-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, color: 'white', flexShrink: 0 }}>{ini}</div>
                <div><div style={{ fontWeight: 500 }}>{u.first_name} {u.last_name}</div><div style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{u.email}</div></div>
              </div></td>
              <td><span className="tag">{RL[u.role] || u.role}</span></td>
              <td style={{ color: 'hsl(var(--text2))' }}>{u.company_name}</td>
              <td style={{ color: 'hsl(var(--text2))', fontSize: 12 }}>{u.last_login_at ? fD(u.last_login_at) : 'Jamais'}</td>
              <td><span className={`badge ${u.two_fa_enabled ? 'b-green' : 'b-gray'}`}>{u.two_fa_enabled ? '✓ Actif' : 'Inactif'}</span></td>
              <td><StatusBadge status={u.is_active ? 'active' : 'suspended'} /></td>
            </tr>
          );
        })}</tbody>
      </table></div></div>
    </div>
  );
};
export default UsersPage;
