import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fDT } from '@/lib/formatters';

interface Props { user: AppUser }

interface Row {
  id: string;
  job_name: string;
  status: 'success' | 'failure' | 'running';
  started_at: string;
  finished_at: string | null;
  duration_ms: number | null;
  http_status: number | null;
  error_message: string | null;
}

const CronLogsAdmin: React.FC<Props> = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('cron_run_logs')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(200);
    setRows((data || []) as Row[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = filter === 'all' ? rows : rows.filter(r => r.status === filter);
  const successCount = rows.filter(r => r.status === 'success').length;
  const failureCount = rows.filter(r => r.status === 'failure').length;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700 }}>⏱ Journaux des tâches automatiques</h1>
          <div style={{ color: 'hsl(var(--text2))', fontSize: 13, marginTop: 4 }}>
            Historique d'exécution des jobs cron (200 dernières entrées)
          </div>
        </div>
        <button className="btn btn-ghost" onClick={load}>🔄 Actualiser</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-label">Total</div><div className="metric-value">{rows.length}</div></div>
        <div className="metric-card"><div className="metric-label">Succès</div><div className="metric-value" style={{ color: 'hsl(var(--success))' }}>{successCount}</div></div>
        <div className="metric-card"><div className="metric-label">Échecs</div><div className="metric-value" style={{ color: 'hsl(var(--destructive))' }}>{failureCount}</div></div>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {[['all', 'Tous'], ['success', 'Succès'], ['failure', 'Échecs'], ['running', 'En cours']].map(([k, l]) => (
          <button key={k} className={`filter-btn${filter === k ? ' active' : ''}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>

      <div className="g-card">
        {loading ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))' }}>Chargement…</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune entrée</div>
        ) : (
          <div className="table-wrap"><table>
            <thead><tr>{['Tâche', 'Statut', 'Démarré', 'Durée', 'HTTP', 'Erreur'].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{filtered.map(r => (
              <tr key={r.id}>
                <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{r.job_name}</td>
                <td>
                  <span className={`badge ${r.status === 'success' ? 'b-green' : r.status === 'failure' ? 'b-red' : 'b-yellow'}`}>
                    {r.status === 'success' ? '✅ OK' : r.status === 'failure' ? '❌ Échec' : '⏳ En cours'}
                  </span>
                </td>
                <td style={{ fontSize: 12 }}>{fDT(r.started_at)}</td>
                <td style={{ fontSize: 12 }}>{r.duration_ms != null ? `${r.duration_ms} ms` : '—'}</td>
                <td style={{ fontSize: 12 }}>{r.http_status ?? '—'}</td>
                <td style={{ fontSize: 12, color: 'hsl(var(--destructive))', maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.error_message || '—'}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  );
};

export default CronLogsAdmin;
