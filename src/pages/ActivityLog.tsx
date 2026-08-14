import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fDT } from '@/lib/formatters';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface ActivityLogProps { user: AppUser; }

interface LogEntry {
  id: string;
  user_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

const ACTION_LABELS: Record<string, { label: string; color: string; icon: string }> = {
  create: { label: 'Création', color: 'hsl(var(--success))', icon: 'plus' },
  update: { label: 'Modification', color: 'hsl(var(--warning))', icon: 'pen' },
  delete: { label: 'Suppression', color: 'hsl(var(--destructive))', icon: 'trash' },
};

const TABLE_LABELS: Record<string, string> = {
  clients: 'Client',
  interventions: 'Intervention',
  documents: 'Document',
};

const ActivityLog: React.FC<ActivityLogProps> = ({ user }) => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [filterTable, setFilterTable] = useState('all');
  const [filterAction, setFilterAction] = useState('all');

  useEffect(() => {
    const load = async () => {
      const [{ data: logsData }, { data: profilesData }] = await Promise.all([
        supabase
          .from('activity_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase.from('profiles').select('user_id, first_name, last_name'),
      ]);

      setLogs((logsData || []) as LogEntry[]);
      const pMap: Record<string, string> = {};
      (profilesData || []).forEach(p => {
        pMap[p.user_id] = `${p.first_name} ${p.last_name}`.trim() || p.user_id;
      });
      setProfiles(pMap);
      setLoading(false);
    };
    load();
  }, []);

  if (loading) return <Loader />;

  const filtered = logs.filter(l => {
    if (filterTable !== 'all' && l.table_name !== filterTable) return false;
    if (filterAction !== 'all' && l.action !== filterAction) return false;
    return true;
  });

  const getDescription = (log: LogEntry) => {
    const d = log.details || {};
    const table = TABLE_LABELS[log.table_name] || log.table_name;
    const name = d.name || d.title || d.number || '';

    if (log.action === 'update' && d.old_status) {
      return `${table} "${name}" : statut ${d.old_status} → ${d.status}`;
    }
    return name ? `${table} : ${name}` : table;
  };

  return (
    <div className="fade-up">
      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <select
          value={filterTable}
          onChange={e => setFilterTable(e.target.value)}
          style={{
            background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border))',
            borderRadius: 8, padding: '7px 12px', fontSize: 13, color: 'hsl(var(--text1))',
          }}
        >
          <option value="all">Toutes les tables</option>
          <option value="clients">Clients</option>
          <option value="interventions">Interventions</option>
          <option value="documents">Documents</option>
        </select>
        <select
          value={filterAction}
          onChange={e => setFilterAction(e.target.value)}
          style={{
            background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border))',
            borderRadius: 8, padding: '7px 12px', fontSize: 13, color: 'hsl(var(--text1))',
          }}
        >
          <option value="all">Toutes les actions</option>
          <option value="create">Créations</option>
          <option value="update">Modifications</option>
          <option value="delete">Suppressions</option>
        </select>
        <span style={{ fontSize: 12, color: 'hsl(var(--text3))', marginLeft: 'auto' }}>
          {filtered.length} entrée{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Timeline */}
      <div className="g-card" style={{ padding: 0 }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>
            Aucune activité enregistrée
          </div>
        ) : (
          filtered.map((log, idx) => {
            const meta = ACTION_LABELS[log.action] || ACTION_LABELS.create;
            const userName = log.user_id ? (profiles[log.user_id] || 'Utilisateur') : 'Système';
            return (
              <div
                key={log.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: '12px 16px',
                  borderBottom: idx < filtered.length - 1 ? '1px solid hsl(var(--border))' : undefined,
                }}
              >
                {/* Icon */}
                <div
                  style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: meta.color + '18',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, marginTop: 2,
                  }}
                >
                  <Ico n={meta.icon} size={14} col={meta.color} />
                </div>

                {/* Content */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                        padding: '2px 6px', borderRadius: 4,
                        background: meta.color + '18', color: meta.color,
                      }}
                    >
                      {meta.label}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--text1))' }}>
                      {getDescription(log)}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 3, display: 'flex', gap: 12 }}>
                    <span>{userName}</span>
                    <span>•</span>
                    <span>{fDT(log.created_at)}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ActivityLog;
