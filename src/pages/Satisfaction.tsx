import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fD } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser }

interface RatingRow {
  id: string;
  rating: number | null;
  comment: string;
  submitted_at: string | null;
  created_at: string;
  intervention_id: string;
  client_id: string;
  interventions: { title: string; assigned_to: string | null; completed_at: string | null } | null;
  clients: { raison_sociale: string } | null;
}

interface ProfileRow { user_id: string; first_name: string; last_name: string }

const Stars: React.FC<{ value: number; size?: number; onPick?: (n: number) => void }> = ({ value, size = 14, onPick }) => (
  <span style={{ whiteSpace: 'nowrap' }}>
    {[1, 2, 3, 4, 5].map(n => (
      <span
        key={n}
        onClick={onPick ? () => onPick(n) : undefined}
        style={{ fontSize: size, cursor: onPick ? 'pointer' : 'default', color: n <= value ? '#f5b301' : 'hsl(var(--text3))' }}
      >★</span>
    ))}
  </span>
);

const Satisfaction: React.FC<Props> = ({ user }) => {
  const [rows, setRows] = useState<RatingRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'answered' | 'pending'>('all');
  const [edit, setEdit] = useState<RatingRow | null>(null);
  const [note, setNote] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, p] = await Promise.all([
      supabase
        .from('intervention_ratings')
        .select('id, rating, comment, submitted_at, created_at, intervention_id, client_id, interventions(title, assigned_to, completed_at), clients(raison_sociale)')
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('profiles').select('user_id, first_name, last_name'),
    ]);
    setRows((r.data as unknown as RatingRow[]) || []);
    setProfiles((p.data as ProfileRow[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const answered = useMemo(() => rows.filter(r => r.rating != null), [rows]);
  const average = answered.length ? answered.reduce((s, r) => s + (r.rating || 0), 0) / answered.length : 0;
  const responseRate = rows.length ? Math.round((answered.length / rows.length) * 100) : 0;
  const promoters = answered.filter(r => (r.rating || 0) >= 4).length;
  const detractors = answered.filter(r => (r.rating || 0) <= 2).length;

  const distribution = useMemo(() => {
    const d = [0, 0, 0, 0, 0];
    answered.forEach(r => { if (r.rating) d[r.rating - 1]++; });
    return d;
  }, [answered]);

  const byTech = useMemo(() => {
    const m = new Map<string, { sum: number; count: number }>();
    answered.forEach(r => {
      const t = r.interventions?.assigned_to;
      if (!t) return;
      const e = m.get(t) || { sum: 0, count: 0 };
      e.sum += r.rating || 0; e.count++;
      m.set(t, e);
    });
    return [...m.entries()]
      .map(([userId, e]) => {
        const p = profiles.find(x => x.user_id === userId);
        return { name: p ? `${p.first_name} ${p.last_name}` : 'Technicien', avg: e.sum / e.count, count: e.count };
      })
      .sort((a, b) => b.avg - a.avg);
  }, [answered, profiles]);

  const filtered = rows.filter(r =>
    filter === 'all' ? true : filter === 'answered' ? r.rating != null : r.rating == null);

  const openEdit = (r: RatingRow) => {
    setEdit(r);
    setNote(r.rating || 5);
    setComment(r.comment || '');
  };

  const saveRating = async () => {
    if (!edit) return;
    setBusy(true);
    const { error } = await supabase
      .from('intervention_ratings')
      .update({ rating: note, comment, submitted_at: new Date().toISOString() })
      .eq('id', edit.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Évaluation enregistrée');
    setEdit(null);
    load();
  };

  const exportCsv = () => {
    const head = [['Client', 'Intervention', 'Note', 'Commentaire', 'Date reponse']];
    rows.forEach(r => head.push([
      r.clients?.raison_sociale || '',
      r.interventions?.title || '',
      r.rating ? String(r.rating) : '',
      r.comment || '',
      r.submitted_at || '',
    ]));
    const csv = head.map(l => l.map(v => `"${v.replace(/"/g, '""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `satisfaction-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const canEdit = user.role !== 'technicien';

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Satisfaction client</div>
          <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>
            Une demande d’avis est créée automatiquement à chaque intervention terminée
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select className="form-select" style={{ height: 34, width: 180 }} value={filter} onChange={e => setFilter(e.target.value as typeof filter)}>
            <option value="all">Toutes</option>
            <option value="answered">Avec avis</option>
            <option value="pending">En attente d’avis</option>
          </select>
          <button className="btn btn-ghost btn-sm" onClick={exportCsv}>⬇️ Export CSV</button>
          <button className="btn btn-ghost btn-sm" onClick={load}><Ico n="refresh" size={13} /> Actualiser</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-label">Note moyenne</div><div className="metric-value">{average ? average.toFixed(2) : '—'} <span style={{ fontSize: 13 }}>/5</span></div></div>
        <div className="metric-card"><div className="metric-label">Avis reçus</div><div className="metric-value">{answered.length}</div></div>
        <div className="metric-card"><div className="metric-label">Taux de réponse</div><div className="metric-value">{responseRate}%</div></div>
        <div className="metric-card"><div className="metric-label">Clients satisfaits</div><div className="metric-value" style={{ color: 'hsl(var(--success))' }}>{promoters}</div></div>
        <div className="metric-card"><div className="metric-label">Clients mécontents</div><div className="metric-value" style={{ color: detractors ? 'hsl(var(--destructive))' : undefined }}>{detractors}</div></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 18 }}>
        <div className="g-card" style={{ padding: 16 }}>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 12 }}>Répartition des notes</div>
          {[5, 4, 3, 2, 1].map(n => {
            const c = distribution[n - 1];
            const pct = answered.length ? (c / answered.length) * 100 : 0;
            return (
              <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{ width: 58 }}><Stars value={n} size={11} /></span>
                <div style={{ flex: 1, height: 8, background: 'hsl(var(--surface2))', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: n >= 4 ? 'hsl(var(--success))' : n === 3 ? '#f5b301' : 'hsl(var(--destructive))' }} />
                </div>
                <span style={{ fontSize: 12, width: 28, textAlign: 'right', color: 'hsl(var(--text3))' }}>{c}</span>
              </div>
            );
          })}
        </div>

        <div className="g-card" style={{ padding: 16 }}>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 12 }}>Classement des techniciens</div>
          {byTech.length === 0 ? (
            <div style={{ fontSize: 13, color: 'hsl(var(--text3))' }}>Pas encore d’avis attribué à un technicien.</div>
          ) : byTech.map(t => (
            <div key={t.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', fontSize: 13 }}>
              <span>{t.name}</span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Stars value={Math.round(t.avg)} size={12} />
                <b>{t.avg.toFixed(1)}</b>
                <span style={{ color: 'hsl(var(--text3))', fontSize: 12 }}>({t.count})</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="g-card">
        <div style={{ padding: '14px 16px', fontWeight: 600, fontSize: 14 }}>Avis ({filtered.length})</div>
        <div className="table-wrap"><table>
          <thead><tr>{['Client', 'Intervention', 'Note', 'Commentaire', 'Date', 'Actions'].map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {filtered.map(r => (
              <tr key={r.id}>
                <td style={{ fontWeight: 600, fontSize: 13 }}>{r.clients?.raison_sociale || '—'}</td>
                <td style={{ fontSize: 13 }}>{r.interventions?.title || '—'}</td>
                <td>{r.rating ? <Stars value={r.rating} /> : <span className="badge b-gray">En attente</span>}</td>
                <td style={{ fontSize: 12, color: 'hsl(var(--text2))', maxWidth: 320 }}>{r.comment || '—'}</td>
                <td style={{ fontSize: 12 }}>{r.submitted_at ? fD(r.submitted_at) : fD(r.created_at)}</td>
                <td>
                  {canEdit && (
                    <button className="btn btn-ghost" style={{ height: 28, fontSize: 12 }} onClick={() => openEdit(r)}>
                      {r.rating ? '✏️ Modifier' : '➕ Saisir l’avis'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'hsl(var(--text3))' }}>Aucun avis pour ce filtre.</td></tr>
            )}
          </tbody>
        </table></div>
      </div>

      {edit && (
        <div className="overlay" onClick={() => setEdit(null)}>
          <div className="modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Avis client</div>
              <button className="icon-btn" onClick={() => setEdit(null)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ padding: '4px 0 12px', fontSize: 13, color: 'hsl(var(--text3))' }}>
              {edit.clients?.raison_sociale} — {edit.interventions?.title}
            </div>
            <div className="form-group">
              <label className="form-label">Note</label>
              <div><Stars value={note} size={26} onPick={setNote} /></div>
            </div>
            <div className="form-group">
              <label className="form-label">Commentaire</label>
              <textarea className="form-input" rows={4} value={comment} onChange={e => setComment(e.target.value)} placeholder="Retour du client..." />
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setEdit(null)}>Annuler</button>
              <button className="btn btn-primary" disabled={busy} onClick={saveRating}><Ico n="check" size={13} /> Enregistrer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Satisfaction;
