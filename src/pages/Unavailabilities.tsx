import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { useUnavailabilities } from '@/hooks/useUnavailabilities';
import { toast } from '@/lib/toast';
import Loader from '@/components/Loader';

const TYPES = [
  { v: 'conge', l: 'Congé' },
  { v: 'maladie', l: 'Maladie' },
  { v: 'formation', l: 'Formation' },
  { v: 'autre', l: 'Autre' },
];

const UnavailabilitiesPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const { items, loading, create, remove } = useUnavailabilities(user.company_id);
  const [techs, setTechs] = useState<{ user_id: string; first_name: string; last_name: string }[]>([]);
  const [form, setForm] = useState({ user_id: user.user_id, start_at: '', end_at: '', type: 'conge', reason: '' });
  const isAdmin = user.role === 'admin_entreprise' || user.role === 'super_admin';

  useEffect(() => {
    if (!user.company_id) return;
    supabase.from('profiles').select('user_id, first_name, last_name').eq('company_id', user.company_id)
      .then(({ data }) => setTechs(data || []));
  }, [user.company_id]);

  const submit = async () => {
    if (!form.start_at || !form.end_at || !user.company_id) { toast.error('Dates requises'); return; }
    const { error } = await create({
      user_id: form.user_id,
      company_id: user.company_id,
      start_at: new Date(form.start_at).toISOString(),
      end_at: new Date(form.end_at).toISOString(),
      type: form.type,
      reason: form.reason,
    });
    if (error) toast.error(error.message); else { toast.success('Indisponibilité enregistrée'); setForm({ ...form, start_at: '', end_at: '', reason: '' }); }
  };

  if (loading) return <Loader />;
  return (
    <div className="fade-up">
      <div style={{ fontSize: 22, fontWeight: 800, marginBottom: 18 }}>🌴 Indisponibilités techniciens</div>
      <div className="g-card" style={{ padding: 18, marginBottom: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Ajouter</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr) auto', gap: 8 }}>
          {isAdmin ? (
            <select className="input" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}>
              {techs.map((t) => <option key={t.user_id} value={t.user_id}>{t.first_name} {t.last_name}</option>)}
            </select>
          ) : <input className="input" value="Moi" disabled />}
          <input className="input" type="datetime-local" value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} />
          <input className="input" type="datetime-local" value={form.end_at} onChange={(e) => setForm({ ...form, end_at: e.target.value })} />
          <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
          </select>
          <input className="input" placeholder="Motif" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <button className="btn btn-primary btn-sm" onClick={submit}>Ajouter</button>
        </div>
      </div>
      <div className="g-card" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="g-table">
          <thead><tr><th>Technicien</th><th>Du</th><th>Au</th><th>Type</th><th>Motif</th><th></th></tr></thead>
          <tbody>
            {items.map((u) => {
              const t = techs.find((x) => x.user_id === u.user_id);
              return (
                <tr key={u.id}>
                  <td>{t ? `${t.first_name} ${t.last_name}` : '—'}</td>
                  <td>{new Date(u.start_at).toLocaleString('fr-FR')}</td>
                  <td>{new Date(u.end_at).toLocaleString('fr-FR')}</td>
                  <td>{TYPES.find((x) => x.v === u.type)?.l || u.type}</td>
                  <td>{u.reason}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => remove(u.id)}>🗑</button></td>
                </tr>
              );
            })}
            {items.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'hsl(var(--text3))' }}>Aucune indisponibilité</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default UnavailabilitiesPage;