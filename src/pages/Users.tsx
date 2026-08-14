import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables, Enums } from '@/integrations/supabase/types';
import { fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import { usePlan } from '@/hooks/usePlan';
import { isUnlimited, QUOTA_USER_MSG } from '@/lib/planGuards';

const RL: Record<string, string> = { super_admin: '⚡ Super Admin', admin_entreprise: '👔 Admin', technicien: '🔧 Technicien', assistant: '📋 Assistant' };
const ROLES: Enums<'app_role'>[] = ['super_admin', 'admin_entreprise', 'technicien', 'assistant'];

interface UserWithRole extends Tables<'profiles'> {
  role: Enums<'app_role'>;
  company_name: string;
}

const UsersPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const [items, setItems] = useState<UserWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [editModal, setEditModal] = useState<UserWithRole | null>(null);
  const [editRole, setEditRole] = useState<Enums<'app_role'>>('technicien');
  const [inviteModal, setInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', first_name: '', last_name: '', role: 'technicien' as Enums<'app_role'>, company_id: '' });
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const isSuper = user.role === 'super_admin';
  const { plan, reload: reloadPlan, canCreateUser, usersNearLimit, usersLeft } = usePlan();
  const quotaBlocked = !isSuper && !canCreateUser;

  const load = useCallback(async () => {
    const { data: profiles } = await supabase.from('profiles').select('*, companies(name)').order('first_name');
    if (!profiles) { setLoading(false); return; }
    const { data: roles } = await supabase.from('user_roles').select('user_id, role');
    const roleMap = new Map(roles?.map(r => [r.user_id, r.role]) || []);
    setItems(profiles.map(p => ({ ...p, role: roleMap.get(p.user_id) || 'technicien', company_name: (p as { companies?: { name?: string } | null }).companies?.name || '—' })));
    if (isSuper) {
      const { data: cos } = await supabase.from('companies').select('id, name').order('name');
      setCompanies(cos || []);
    }
    setLoading(false);
  }, [user.role, user.company_id, isSuper]);

  useEffect(() => { load(); }, [load]);

  const changeRole = async () => {
    if (!editModal) return;
    const { error } = await supabase.from('user_roles').update({ role: editRole }).eq('user_id', editModal.user_id);
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Rôle mis à jour');
    setEditModal(null);
    load();
  };

  const toggleActive = async (u: UserWithRole) => {
    const newVal = !u.is_active;
    await supabase.from('profiles').update({ is_active: newVal }).eq('user_id', u.user_id);
    setItems(p => p.map(x => x.user_id === u.user_id ? { ...x, is_active: newVal } : x));
    toast.success(newVal ? 'Utilisateur activé' : 'Utilisateur désactivé');
  };

  const inviteUser = async () => {
    if (!inviteForm.email || !inviteForm.first_name) { toast.error('Email et prénom requis'); return; }
    const companyId = isSuper ? inviteForm.company_id : user.company_id;
    if (!companyId) { toast.error('Sélectionnez une entreprise'); return; }

    // Garde-fou API : re-vérification du quota côté base avant création
    const { data: quotaOk } = await supabase.rpc('check_user_quota', { _company_id: companyId });
    if (quotaOk === false) { toast.error(QUOTA_USER_MSG); return; }

    const { data, error } = await supabase.auth.signUp({
      email: inviteForm.email,
      password: Math.random().toString(36).slice(-12) + 'A1!',
      options: { data: { first_name: inviteForm.first_name, last_name: inviteForm.last_name } }
    });
    if (error) { toast.error('Erreur: ' + error.message); return; }
    if (data.user) {
      await supabase.from('profiles').update({ company_id: companyId }).eq('user_id', data.user.id);
      await supabase.from('user_roles').upsert({ user_id: data.user.id, role: inviteForm.role });
    }
    toast.success('Utilisateur invité ! Un email de confirmation a été envoyé.');
    setInviteModal(false);
    setInviteForm({ email: '', first_name: '', last_name: '', role: 'technicien', company_id: '' });
    load();
    reloadPlan();
  };

  const exportCSV = () => {
    const headers = ['Nom', 'Prénom', 'Email', 'Rôle', 'Entreprise', 'Statut'];
    const rows = filtered.map(u => [u.last_name, u.first_name, u.email, u.role, u.company_name, u.is_active ? 'Actif' : 'Inactif']);
    const csv = [headers, ...rows].map(r => r.join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'utilisateurs.csv'; a.click();
    toast.success('Export téléchargé');
  };

  const filtered = items.filter(u => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (search && !(`${u.first_name} ${u.last_name} ${u.email}`).toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 22, fontWeight: 800 }}>Utilisateurs ({filtered.length})</div>
          {plan && !isUnlimited(plan.max_users) && (
            <span className={`badge ${quotaBlocked ? 'b-red' : usersNearLimit ? 'b-orange' : 'b-gray'}`} title={`Offre ${plan.plan_name}`}>
              {plan.plan_name} · {plan.used_users}/{plan.max_users} utilisateurs
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 10, paddingRight: 10, height: 32, background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 7, color: 'hsl(var(--text))', fontFamily: "'Inter',sans-serif", fontSize: 13, outline: 'none', width: 180 }} />
          <button className="btn btn-ghost btn-sm" onClick={exportCSV}><Ico n="download" size={13} /> CSV</button>
          <button className="btn btn-primary btn-sm" disabled={quotaBlocked}
            title={quotaBlocked ? QUOTA_USER_MSG : usersLeft != null ? `${usersLeft} place(s) restante(s)` : undefined}
            onClick={() => { if (quotaBlocked) { toast.error(QUOTA_USER_MSG); return; } setInviteModal(true); }}>
            <Ico n="plus" size={13} /> Inviter
          </button>
        </div>
      </div>

      <div className="g-card">
        <div style={{ padding: '12px 16px', borderBottom: '1px solid hsl(var(--border))', display: 'flex', gap: 6 }}>
          {['all', ...ROLES].map(r => (
            <button key={r} className={`filter-btn${roleFilter === r ? ' active' : ''}`} onClick={() => setRoleFilter(r)}>
              {r === 'all' ? 'Tous' : RL[r] || r}
            </button>
          ))}
        </div>
        <div className="table-wrap"><table>
          <thead><tr>{['Utilisateur', 'Rôle', 'Entreprise', 'Dernière connexion', '2FA', 'Statut', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{filtered.map(u => {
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
                <td>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button className="icon-btn" title="Modifier le rôle" onClick={() => { setEditModal(u); setEditRole(u.role); }}><Ico n="edit" size={13} /></button>
                    <button className="btn btn-ghost btn-xs" style={{ color: u.is_active ? 'hsl(var(--warning))' : 'hsl(var(--success))', fontSize: 11 }} onClick={() => toggleActive(u)}>{u.is_active ? 'Désactiver' : 'Activer'}</button>
                  </div>
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
      </div>

      {editModal && (
        <div className="overlay" onClick={() => setEditModal(null)}>
          <div className="modal" style={{ maxWidth: 400 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Modifier le rôle</div>
              <button className="icon-btn" onClick={() => setEditModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ marginBottom: 14, fontSize: 14 }}>
              <strong>{editModal.first_name} {editModal.last_name}</strong>
              <div style={{ color: 'hsl(var(--text2))', fontSize: 12 }}>{editModal.email}</div>
            </div>
            <div className="form-group">
              <label className="form-label">Rôle</label>
              <select className="form-select" value={editRole} onChange={e => setEditRole(e.target.value as Enums<'app_role'>)}>
                {ROLES.map(r => <option key={r} value={r}>{RL[r]}</option>)}
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setEditModal(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={changeRole}><Ico n="check" size={13} /> Enregistrer</button>
            </div>
          </div>
        </div>
      )}

      {inviteModal && (
        <div className="overlay" onClick={() => setInviteModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Inviter un utilisateur</div>
              <button className="icon-btn" onClick={() => setInviteModal(false)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Prénom *</label><input className="form-input" value={inviteForm.first_name} onChange={e => setInviteForm(p => ({ ...p, first_name: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Nom</label><input className="form-input" value={inviteForm.last_name} onChange={e => setInviteForm(p => ({ ...p, last_name: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label className="form-label">Email *</label><input className="form-input" type="email" value={inviteForm.email} onChange={e => setInviteForm(p => ({ ...p, email: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Rôle</label>
                <select className="form-select" value={inviteForm.role} onChange={e => setInviteForm(p => ({ ...p, role: e.target.value as Enums<'app_role'> }))}>
                  {ROLES.filter(r => isSuper || r !== 'super_admin').map(r => <option key={r} value={r}>{RL[r]}</option>)}
                </select>
              </div>
              {isSuper && (
                <div className="form-group"><label className="form-label">Entreprise *</label>
                  <select className="form-select" value={inviteForm.company_id} onChange={e => setInviteForm(p => ({ ...p, company_id: e.target.value }))}>
                    <option value="">Sélectionner...</option>
                    {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setInviteModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={inviteUser} disabled={quotaBlocked}><Ico n="plus" size={13} /> Inviter</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default UsersPage;
