import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fDT } from '@/lib/formatters';

interface Props { user: AppUser }

interface Row {
  id: string;
  company_id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

interface Company { id: string; name: string }

const QuotaAlerts: React.FC<Props> = ({ user }) => {
  const isSuper = user.role === 'super_admin';
  const [rows, setRows] = useState<Row[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState<string>('all');
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  const [kind, setKind] = useState<'all' | 'users' | 'interventions'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from('notifications')
      .select('id, company_id, title, body, is_read, created_at')
      .eq('type', 'quota')
      .order('created_at', { ascending: false })
      .limit(300);
    if (companyId !== 'all') q = q.eq('company_id', companyId);
    if (from) q = q.gte('created_at', new Date(from + 'T00:00:00').toISOString());
    if (to) q = q.lte('created_at', new Date(to + 'T23:59:59').toISOString());
    const { data } = await q;
    setRows((data || []) as Row[]);
    setLoading(false);
  }, [companyId, from, to]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!isSuper) return;
    (async () => {
      const { data } = await supabase.from('companies').select('id, name').order('name');
      setCompanies((data || []) as Company[]);
    })();
  }, [isSuper]);

  const companyName = useCallback(
    (id: string) => companies.find(c => c.id === id)?.name || '—',
    [companies],
  );

  const filtered = useMemo(() => rows.filter(r => {
    if (kind === 'users') return r.title.toLowerCase().includes('utilisateurs');
    if (kind === 'interventions') return r.title.toLowerCase().includes('interventions');
    return true;
  }), [rows, kind]);

  const parsePct = (body: string) => {
    const m = body.match(/\((\d+)%\)/);
    return m ? parseInt(m[1], 10) : null;
  };

  const critical = filtered.filter(r => (parsePct(r.body) ?? 0) >= 100).length;
  const unread = filtered.filter(r => !r.is_read).length;

  const resetFilters = () => { setCompanyId('all'); setFrom(''); setTo(''); setKind('all'); };

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700 }}>📊 Alertes de quota</h1>
          <div style={{ color: 'hsl(var(--text2))', fontSize: 13, marginTop: 4 }}>
            Notifications de dépassement et seuils d'usage (80 % et plus)
          </div>
        </div>
        <button className="btn btn-ghost" onClick={load}>🔄 Actualiser</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-label">Alertes</div><div className="metric-value">{filtered.length}</div></div>
        <div className="metric-card"><div className="metric-label">Non lues</div><div className="metric-value" style={{ color: 'hsl(var(--warning))' }}>{unread}</div></div>
        <div className="metric-card"><div className="metric-label">Quota atteint</div><div className="metric-value" style={{ color: 'hsl(var(--destructive))' }}>{critical}</div></div>
      </div>

      <div className="g-card" style={{ padding: 14, marginBottom: 14, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
        {isSuper && (
          <div>
            <label className="form-label" style={{ fontSize: 12 }}>Entreprise</label>
            <select className="input" value={companyId} onChange={e => setCompanyId(e.target.value)}>
              <option value="all">Toutes les entreprises</option>
              {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="form-label" style={{ fontSize: 12 }}>Du</label>
          <input type="date" className="input" value={from} onChange={e => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="form-label" style={{ fontSize: 12 }}>Au</label>
          <input type="date" className="input" value={to} onChange={e => setTo(e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {([['all', 'Tous'], ['users', 'Utilisateurs'], ['interventions', 'Interventions']] as const).map(([k, l]) => (
            <button key={k} className={`filter-btn${kind === k ? ' active' : ''}`} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
        <button className="btn btn-ghost" onClick={resetFilters}>Réinitialiser</button>
      </div>

      <div className="g-card">
        {loading ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))' }}>Chargement…</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>🎉 Aucune alerte de quota sur cette période</div>
        ) : (
          <div className="table-wrap"><table>
            <thead><tr>{[...(isSuper ? ['Entreprise'] : []), 'Alerte', 'Détail', 'Usage', 'Date'].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{filtered.map(r => {
              const pct = parsePct(r.body);
              return (
                <tr key={r.id}>
                  {isSuper && <td style={{ fontSize: 12 }}>{companyName(r.company_id)}</td>}
                  <td style={{ fontSize: 13, fontWeight: r.is_read ? 400 : 600 }}>{r.title}</td>
                  <td style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{r.body}</td>
                  <td>
                    {pct == null ? '—' : (
                      <span className={`badge ${pct >= 100 ? 'b-red' : pct >= 90 ? 'b-yellow' : 'b-gray'}`}>{pct}%</span>
                    )}
                  </td>
                  <td style={{ fontSize: 12 }}>{fDT(r.created_at)}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
    </div>
  );
};

export default QuotaAlerts;
