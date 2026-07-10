import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fDT } from '@/lib/formatters';
import { toast } from '@/lib/toast';

interface Props { user: AppUser }

interface Rule {
  id: string;
  company_id: string;
  name: string;
  days_after_due: number;
  subject: string;
  body: string;
  is_active: boolean;
  created_at: string;
}

interface LogRow {
  id: string;
  document_id: string;
  rule_id: string | null;
  recipient_email: string;
  subject: string;
  status: 'sent' | 'failed' | 'skipped';
  error_message: string | null;
  sent_at: string;
}

const DEFAULT_BODY = `Bonjour,

Sauf erreur de notre part, la facture {{number}} d'un montant de {{amount}} émise le {{issue_date}} et échue le {{due_date}} demeure impayée à ce jour ({{days_late}} jours de retard).

Nous vous remercions de bien vouloir procéder à son règlement dans les meilleurs délais.

Cordialement,`;

const RemindersAdmin: React.FC<Props> = ({ user }) => {
  const [tab, setTab] = useState<'rules' | 'logs'>('rules');
  const [rules, setRules] = useState<Rule[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Rule> | null>(null);

  const load = async () => {
    setLoading(true);
    const [r, l] = await Promise.all([
      supabase.from('reminder_rules').select('*').order('days_after_due', { ascending: true }),
      supabase.from('reminder_logs').select('*').order('sent_at', { ascending: false }).limit(200),
    ]);
    setRules((r.data || []) as Rule[]);
    setLogs((l.data || []) as LogRow[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing || !editing.name || editing.days_after_due == null || !editing.subject || !editing.body) {
      toast.error('Tous les champs sont requis');
      return;
    }
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    const payload = {
      company_id: user.company_id,
      name: editing.name,
      days_after_due: editing.days_after_due,
      subject: editing.subject,
      body: editing.body,
      is_active: editing.is_active ?? true,
      created_by: user.user_id,
    };
    const { error } = editing.id
      ? await supabase.from('reminder_rules').update(payload).eq('id', editing.id)
      : await supabase.from('reminder_rules').insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success(editing.id ? 'Règle mise à jour' : 'Règle créée');
    setEditing(null);
    load();
  };

  const toggle = async (r: Rule) => {
    const { error } = await supabase.from('reminder_rules').update({ is_active: !r.is_active }).eq('id', r.id);
    if (error) { toast.error(error.message); return; }
    load();
  };

  const remove = async (r: Rule) => {
    if (!confirm(`Supprimer la règle "${r.name}" ?`)) return;
    const { error } = await supabase.from('reminder_rules').delete().eq('id', r.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Règle supprimée');
    load();
  };

  const seedDefaults = async () => {
    if (!user.company_id) return;
    if (!confirm('Créer 3 règles par défaut (J+7, J+15, J+30) ?')) return;
    const defaults = [
      { name: 'Rappel courtois', days_after_due: 7, subject: 'Rappel — Facture {{number}}', body: DEFAULT_BODY },
      { name: 'Relance ferme', days_after_due: 15, subject: 'Relance — Facture {{number}} en retard', body: DEFAULT_BODY },
      { name: 'Mise en demeure', days_after_due: 30, subject: 'Mise en demeure — Facture {{number}}', body: DEFAULT_BODY },
    ].map(d => ({ ...d, company_id: user.company_id!, is_active: true, created_by: user.user_id }));
    const { error } = await supabase.from('reminder_rules').insert(defaults);
    if (error) { toast.error(error.message); return; }
    toast.success('Règles créées');
    load();
  };

  const stats = {
    sent: logs.filter(l => l.status === 'sent').length,
    failed: logs.filter(l => l.status === 'failed').length,
    skipped: logs.filter(l => l.status === 'skipped').length,
  };

  return (
    <div className="fade-up">
      <div style={{ background: 'rgba(245,158,11,.08)', border: '1px solid hsl(var(--warning) / .35)', borderRadius: 12, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: 'hsl(var(--text2))', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ fontSize: 16, lineHeight: 1 }}>⚠️</div>
        <div>
          <strong style={{ color: 'hsl(var(--warning))' }}>Worker d'envoi non configuré.</strong> Les règles sont enregistrées mais aucune relance ne sera envoyée tant que la fonction <code>send-overdue-reminders</code> et sa tâche cron quotidienne ne sont pas activées (nécessite la clé <code>RESEND_API_KEY</code>).
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700 }}>📮 Relances impayés</h1>
          <div style={{ color: 'hsl(var(--text2))', fontSize: 13, marginTop: 4 }}>
            Règles automatiques d'envoi (J+X après échéance) et historique
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {rules.length === 0 && (
            <button className="btn btn-ghost" onClick={seedDefaults}>✨ Règles par défaut</button>
          )}
          <button className="btn btn-primary" onClick={() => setEditing({ days_after_due: 7, is_active: true, body: DEFAULT_BODY, subject: 'Rappel — Facture {{number}}' })}>
            + Nouvelle règle
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-label">Règles actives</div><div className="metric-value">{rules.filter(r => r.is_active).length}/{rules.length}</div></div>
        <div className="metric-card"><div className="metric-label">Envoyées</div><div className="metric-value" style={{ color: 'hsl(var(--success))' }}>{stats.sent}</div></div>
        <div className="metric-card"><div className="metric-label">Échecs</div><div className="metric-value" style={{ color: 'hsl(var(--destructive))' }}>{stats.failed}</div></div>
        <div className="metric-card"><div className="metric-label">Ignorées</div><div className="metric-value" style={{ color: 'hsl(var(--text3))' }}>{stats.skipped}</div></div>
      </div>

      <div style={{ display: 'flex', gap: 4, marginBottom: 14, borderBottom: '1px solid hsl(var(--border))' }}>
        <button className={`filter-btn${tab === 'rules' ? ' active' : ''}`} style={{ borderRadius: '8px 8px 0 0', marginBottom: -1 }} onClick={() => setTab('rules')}>
          📋 Règles ({rules.length})
        </button>
        <button className={`filter-btn${tab === 'logs' ? ' active' : ''}`} style={{ borderRadius: '8px 8px 0 0', marginBottom: -1 }} onClick={() => setTab('logs')}>
          📜 Historique ({logs.length})
        </button>
      </div>

      {tab === 'rules' && (
        <div className="g-card">
          {loading ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))' }}>Chargement…</div>
            : rules.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune règle. Créez-en une ou utilisez les valeurs par défaut.</div>
            : <div className="table-wrap"><table>
                <thead><tr>{['Nom', 'Déclencheur', 'Sujet', 'Statut', 'Actions'].map(c => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{rules.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.name}</td>
                    <td><span className="badge b-yellow">J+{r.days_after_due}</span></td>
                    <td style={{ fontSize: 12, maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.subject}</td>
                    <td>
                      <span className={`badge ${r.is_active ? 'b-green' : 'b-red'}`}>
                        {r.is_active ? '✅ Actif' : '⏸ Inactif'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setEditing(r)}>✏️</button>
                        <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => toggle(r)}>{r.is_active ? '⏸' : '▶️'}</button>
                        <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 8px', color: 'hsl(var(--destructive))' }} onClick={() => remove(r)}>🗑</button>
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </table></div>}
        </div>
      )}

      {tab === 'logs' && (
        <div className="g-card">
          {logs.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune relance envoyée pour l'instant.</div>
            : <div className="table-wrap"><table>
                <thead><tr>{['Date', 'Destinataire', 'Sujet', 'Statut', 'Erreur'].map(c => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>{logs.map(l => (
                  <tr key={l.id}>
                    <td style={{ fontSize: 12 }}>{fDT(l.sent_at)}</td>
                    <td style={{ fontSize: 12, fontFamily: 'monospace' }}>{l.recipient_email}</td>
                    <td style={{ fontSize: 12, maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.subject}</td>
                    <td>
                      <span className={`badge ${l.status === 'sent' ? 'b-green' : l.status === 'failed' ? 'b-red' : 'b-yellow'}`}>
                        {l.status === 'sent' ? '✅ Envoyée' : l.status === 'failed' ? '❌ Échec' : '⏭ Ignorée'}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: 'hsl(var(--destructive))', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.error_message || '—'}</td>
                  </tr>
                ))}</tbody>
              </table></div>}
        </div>
      )}

      {editing && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }} onClick={() => setEditing(null)}>
          <div style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', borderRadius: 16, padding: 24, width: 640, maxWidth: '90vw', maxHeight: '90vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>{editing.id ? 'Modifier la règle' : 'Nouvelle règle'}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Nom</label>
                <input className="input" value={editing.name || ''} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="Rappel courtois" />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Déclencher X jours après échéance</label>
                <input className="input" type="number" min={0} max={365} value={editing.days_after_due ?? 7} onChange={e => setEditing({ ...editing, days_after_due: parseInt(e.target.value) || 0 })} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Sujet</label>
                <input className="input" value={editing.subject || ''} onChange={e => setEditing({ ...editing, subject: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'block' }}>Corps du message</label>
                <textarea className="input" rows={10} value={editing.body || ''} onChange={e => setEditing({ ...editing, body: e.target.value })} />
                <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginTop: 4 }}>
                  Variables : <code>{'{{client}}'}</code> <code>{'{{number}}'}</code> <code>{'{{amount}}'}</code> <code>{'{{issue_date}}'}</code> <code>{'{{due_date}}'}</code> <code>{'{{days_late}}'}</code>
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={editing.is_active ?? true} onChange={e => setEditing({ ...editing, is_active: e.target.checked })} />
                Règle active
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <button className="btn btn-ghost" onClick={() => setEditing(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={save}>Enregistrer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RemindersAdmin;
