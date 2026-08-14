import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables, Enums } from '@/integrations/supabase/types';
import { fDT } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

type InterventionRow = Tables<'interventions'> & {
  clients?: { raison_sociale: string } | null;
  profiles?: { first_name: string; last_name: string } | null;
};

interface TechProfile { user_id: string; first_name: string; last_name: string; }

const DemandesPage: React.FC<Props> = ({ user }) => {
  const [items, setItems] = useState<InterventionRow[]>([]);
  const [clients, setClients] = useState<{ id: string; raison_sociale: string }[]>([]);
  const [techs, setTechs] = useState<TechProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [detailModal, setDetailModal] = useState<InterventionRow | null>(null);
  const [assignModal, setAssignModal] = useState<InterventionRow | null>(null);
  const [assignTo, setAssignTo] = useState('');
  const [assignDate, setAssignDate] = useState('');
  const [form, setForm] = useState<{
    title: string; service_type: Enums<'service_type'>; priority: Enums<'intervention_priority'>;
    client_id: string; description: string;
  }>({
    title: '', service_type: 'diagnostic', priority: 'normale',
    client_id: '', description: '',
  });
  const canManage = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = useCallback(async () => {
    const { data } = await supabase.from('interventions')
      .select('*, clients(raison_sociale)')
      .order('created_at', { ascending: false });
    setItems((data as unknown as InterventionRow[]) || []);

    const { data: cl } = await supabase.from('clients').select('id, raison_sociale');
    setClients(cl || []);

    const { data: profiles } = await supabase.from('profiles').select('user_id, first_name, last_name')
      .then(async res => {
        const { data: roles } = await supabase.from('user_roles').select('user_id').eq('role', 'technicien');
        const techIds = new Set(roles?.map(r => r.user_id) || []);
        return { data: (res.data?.filter(p => techIds.has(p.user_id)) || []) as TechProfile[] };
      });
    setTechs(profiles || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Only show demandes (new requests) and planifiee (assigned but not started)
  const demandes = items.filter(i => i.status === 'demande' || i.status === 'planifiee');
  const filtered = demandes.filter(i => {
    if (filter !== 'all' && i.status !== filter) return false;
    if (serviceFilter !== 'all' && i.service_type !== serviceFilter) return false;
    return true;
  });

  const createDemande = async () => {
    if (!form.title || !form.client_id) { toast.error('Titre et client requis'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    const { error } = await supabase.from('interventions').insert({
      title: form.title,
      type: form.service_type === 'diagnostic' ? 'Diagnostic' : 'Dépannage',
      priority: form.priority,
      client_id: form.client_id,
      description: form.description,
      company_id: user.company_id,
      status: 'demande',
      service_type: form.service_type,
    });
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Demande créée avec succès');
    setModal(false);
    setForm({ title: '', service_type: 'diagnostic', priority: 'normale', client_id: '', description: '' });
    load();
  };

  const assignDemande = async () => {
    if (!assignModal || !assignTo) { toast.error('Sélectionnez un technicien'); return; }
    const { error } = await supabase.from('interventions').update({
      assigned_to: assignTo,
      scheduled_at: assignDate || null,
      status: 'planifiee',
    }).eq('id', assignModal.id);
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Demande assignée au technicien');
    setAssignModal(null);
    setAssignTo('');
    setAssignDate('');
    load();
  };

  if (loading) return <Loader />;

  const FILTERS = [
    { k: 'all', l: 'Toutes' },
    { k: 'demande', l: 'Nouvelles' },
    { k: 'planifiee', l: 'Assignées' },
  ];

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Demandes</div>
          <div className="filters">
            {FILTERS.map(f => {
              const cnt = f.k === 'all' ? demandes.length : demandes.filter(i => i.status === f.k).length;
              return <button key={f.k} className={`filter-btn${filter === f.k ? ' active' : ''}`} onClick={() => setFilter(f.k)}>
                {f.l} {cnt > 0 && <span style={{ marginLeft: 5, background: 'hsl(var(--surface3))', borderRadius: 5, padding: '0 5px', fontSize: 10, fontWeight: 700 }}>{cnt}</span>}
              </button>;
            })}
            <div style={{ width: 1, background: 'hsl(var(--border))', margin: '0 4px' }} />
            {[{ k: 'all', l: 'Tout type' }, { k: 'diagnostic', l: '🔍 Diagnostic' }, { k: 'depannage', l: '🔧 Dépannage' }].map(f => (
              <button key={f.k} className={`filter-btn${serviceFilter === f.k ? ' active' : ''}`} onClick={() => setServiceFilter(f.k)}>
                {f.l}
              </button>
            ))}
          </div>
        </div>
        {canManage && <button className="btn btn-primary btn-sm" onClick={() => setModal(true)}><Ico n="plus" size={13} /> Nouvelle demande</button>}
      </div>

      <div className="g-card">
        {filtered.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune demande en attente</div>
        ) : (
          <div className="table-wrap"><table>
            <thead><tr>{['Titre', 'Client', 'Service', 'Priorité', 'Statut', 'Date', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{filtered.map(i => (
              <tr key={i.id}>
                <td><div style={{ fontWeight: 700, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.title}</div></td>
                <td style={{ color: 'hsl(var(--text2))', whiteSpace: 'nowrap' }}>{i.clients?.raison_sociale || '—'}</td>
                <td>
                  <span className={`badge ${(i as any).service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>
                    {(i as any).service_type === 'diagnostic' ? '🔍 Diagnostic' : '🔧 Dépannage'}
                  </span>
                </td>
                <td><span className={`badge ${i.priority === 'urgente' ? 'b-red' : i.priority === 'haute' ? 'b-yellow' : 'b-gray'}`}>{i.priority}</span></td>
                <td><StatusBadge status={i.status} /></td>
                <td style={{ color: 'hsl(var(--text2))', fontSize: 12, whiteSpace: 'nowrap' }}>{fDT(i.created_at)}</td>
                <td>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {i.status === 'demande' && canManage && (
                      <button className="btn btn-primary btn-xs" onClick={() => { setAssignModal(i); setAssignTo(''); setAssignDate(''); }}>
                        <Ico n="users" size={12} /> Assigner
                      </button>
                    )}
                    <button className="btn btn-ghost btn-xs" onClick={() => setDetailModal(i)}>Détail</button>
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      {/* Detail Modal */}
      {detailModal && (
        <div className="overlay" onClick={() => setDetailModal(null)}>
          <div className="modal" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{detailModal.title}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <StatusBadge status={detailModal.status} />
                  <span className={`badge ${(detailModal as any).service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>
                    {(detailModal as any).service_type === 'diagnostic' ? '🔍 Diagnostic' : '🔧 Dépannage'}
                  </span>
                  <span className={`badge ${detailModal.priority === 'urgente' ? 'b-red' : detailModal.priority === 'haute' ? 'b-yellow' : 'b-gray'}`}>{detailModal.priority}</span>
                </div>
              </div>
              <button className="icon-btn" onClick={() => setDetailModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div className="fin-kpi"><div className="fin-kpi-label">Client</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{detailModal.clients?.raison_sociale || '—'}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Créée le</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{fDT(detailModal.created_at)}</div></div>
            </div>
            {detailModal.description && (
              <div style={{ background: 'hsl(var(--surface2))', borderRadius: 10, padding: '12px 14px', marginBottom: 14, fontSize: 13, color: 'hsl(var(--text2))', lineHeight: 1.65, borderLeft: '3px solid hsl(var(--border3))' }}>
                {detailModal.description}
              </div>
            )}

            {/* Workflow info */}
            <div style={{ background: 'rgba(99,102,241,.06)', border: '1px solid rgba(99,102,241,.12)', borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.7px', color: 'hsl(var(--primary))', marginBottom: 8 }}>
                Flux de travail — {(detailModal as any).service_type === 'diagnostic' ? 'Diagnostic' : 'Intervention'}
              </div>
              {(detailModal as any).service_type === 'diagnostic' ? (
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', lineHeight: 1.8 }}>
                  1. Demande du client ✓<br/>
                  2. Assignation au technicien {detailModal.status !== 'demande' ? '✓' : '← Étape actuelle'}<br/>
                  3. Diagnostic terrain + rapport<br/>
                  4. Facture de diagnostic
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', lineHeight: 1.8 }}>
                  1. Demande du client ✓<br/>
                  2. Création du devis<br/>
                  3. Validation du devis par le client<br/>
                  4. Assignation au technicien {detailModal.status !== 'demande' ? '✓' : ''}<br/>
                  5. Intervention + rapport<br/>
                  6. Facture d'intervention
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setDetailModal(null)}>Fermer</button>
              {detailModal.status === 'demande' && canManage && (
                <button className="btn btn-primary" onClick={() => { setDetailModal(null); setAssignModal(detailModal); setAssignTo(''); setAssignDate(''); }}>
                  <Ico n="users" size={13} /> Assigner
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {assignModal && (
        <div className="overlay" onClick={() => setAssignModal(null)}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">Assigner la demande</div>
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginTop: 4 }}>{assignModal.title} — {assignModal.clients?.raison_sociale}</div>
              </div>
              <button className="icon-btn" onClick={() => setAssignModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <div className="form-group">
              <label className="form-label">Technicien *</label>
              <select className="form-select" value={assignTo} onChange={e => setAssignTo(e.target.value)}>
                <option value="">Sélectionner un technicien...</option>
                {techs.map(t => <option key={t.user_id} value={t.user_id}>{t.first_name} {t.last_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Date d'intervention</label>
              <input className="form-input" type="datetime-local" value={assignDate} onChange={e => setAssignDate(e.target.value)} />
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setAssignModal(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={assignDemande}><Ico n="check" size={13} /> Assigner</button>
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><div className="modal-title">Nouvelle demande client</div><button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button></div>
            <div className="form-group">
              <label className="form-label">Titre de la demande *</label>
              <input className="form-input" placeholder="Décrivez la demande..." value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Type de service *</label>
                <select className="form-select" value={form.service_type} onChange={e => setForm(p => ({ ...p, service_type: e.target.value as Enums<'service_type'> }))}>
                  <option value="diagnostic">🔍 Diagnostic</option>
                  <option value="depannage">🔧 Dépannage / Intervention</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Priorité</label>
                <select className="form-select" value={form.priority} onChange={e => setForm(p => ({ ...p, priority: e.target.value as Enums<'intervention_priority'> }))}>
                  {['normale', 'haute', 'urgente'].map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Client *</label>
              <select className="form-select" value={form.client_id} onChange={e => setForm(p => ({ ...p, client_id: e.target.value }))}>
                <option value="">Sélectionner...</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.raison_sociale}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea className="form-textarea" placeholder="Détails de la demande..." value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
            </div>

            {/* Workflow preview */}
            <div style={{ background: 'hsl(var(--surface2))', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: 'hsl(var(--text3))' }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Flux de travail :</div>
              {form.service_type === 'diagnostic' ? (
                <div>Demande → Assignation technicien → Diagnostic + Rapport → Facture diagnostic</div>
              ) : (
                <div>Demande → Devis → Validation client → Assignation technicien → Intervention + Rapport → Facture</div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={createDemande}><Ico n="check" size={13} /> Créer la demande</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DemandesPage;
