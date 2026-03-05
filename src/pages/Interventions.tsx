import React, { useState, useEffect, useCallback } from 'react';
import { MOCK, type User, pushNotif } from '@/data/mock';
import { fDT } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';

interface Props { user: User; }

const InterventionsPage: React.FC<Props> = ({ user }) => {
  const [items, setItems] = useState<typeof MOCK.interventions>([]);
  const [clients, setClients] = useState<typeof MOCK.clients>([]);
  const [techs, setTechs] = useState<typeof MOCK.users>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [detailModal, setDetailModal] = useState<typeof MOCK.interventions[0] | null>(null);
  const [rapportModal, setRapportModal] = useState<typeof MOCK.interventions[0] | null>(null);
  const [rapportStep, setRapportStep] = useState(1);
  const [rapport, setRapport] = useState({ travaux_effectues: '', pieces_changees: '', observations: '', duree_heures: 1, type_resolution: '', satisfaction: null as number | null, signature_client: false });
  const [form, setForm] = useState({ title: '', type: 'Maintenance', priority: 'normale', client_id: '', assigned_to: '', description: '', scheduled_at: '' });
  const CID = user.company_id;
  const canCreate = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const load = useCallback(() => {
    const rawItems = MOCK.interventions.filter(i => i.company_id === CID);
    setItems(user.role === 'technicien' ? rawItems.filter(i => i.assigned_to === user.id) : rawItems);
    setClients(MOCK.clients.filter(c => c.company_id === CID));
    setTechs(MOCK.users.filter(u => u.company_id === CID && u.role === 'technicien'));
    setLoading(false);
  }, [CID, user.role, user.id]);
  useEffect(() => { load(); }, [load]);

  const changeStatus = (item: typeof MOCK.interventions[0], newStatus: string) => {
    const idx = MOCK.interventions.findIndex(i => i.id === item.id);
    if (idx >= 0) MOCK.interventions[idx].status = newStatus;
    setItems(p => p.map(i => i.id === item.id ? { ...i, status: newStatus } : i));
    if (detailModal?.id === item.id) setDetailModal(p => p ? { ...p, status: newStatus } : null);
    if (newStatus === 'en_cours') pushNotif(CID!, item.assigned_to, 'intervention', 'Intervention démarrée', item.title);
    else if (newStatus === 'terminee') pushNotif(CID!, item.assigned_to, 'intervention', 'Intervention terminée', item.title);
    toast.success('Statut mis à jour');
  };

  const openRapport = (item: typeof MOCK.interventions[0]) => {
    setRapportModal({ ...item }); setRapportStep(1);
    setRapport({ travaux_effectues: '', pieces_changees: '', observations: '', duree_heures: 1, type_resolution: '', satisfaction: null, signature_client: false });
    setDetailModal(null);
  };

  const saveRapport = () => {
    if (!rapport.travaux_effectues.trim()) { toast.error('Les travaux effectués sont obligatoires'); return; }
    const rapportData = { ...rapport, cloture_at: new Date().toISOString() };
    const idx = MOCK.interventions.findIndex(i => i.id === rapportModal!.id);
    if (idx >= 0) { MOCK.interventions[idx].status = 'terminee'; MOCK.interventions[idx].rapport_json = rapportData; }
    setItems(p => p.map(i => i.id === rapportModal!.id ? { ...i, status: 'terminee', rapport_json: rapportData } : i));
    setRapportModal(null);
    pushNotif(CID!, null, 'intervention', 'Intervention clôturée', rapportModal!.title);
    toast.success('✅ Intervention clôturée avec succès !');
  };

  const save = () => {
    if (!form.title || !form.client_id) { toast.error('Titre et client requis'); return; }
    const c = MOCK.clients.find(c => c.id === form.client_id) || { raison_sociale: 'Client' };
    const u = MOCK.users.find(u => u.id === form.assigned_to) || { first_name: '', last_name: '' };
    MOCK.interventions.unshift({ id: 'i_' + Date.now(), company_id: CID!, status: 'planifiee', ...form, client_id: form.client_id, assigned_to: form.assigned_to, clients: { raison_sociale: c.raison_sociale }, users: { first_name: u.first_name, last_name: u.last_name } } as any);
    toast.success('Intervention planifiée'); setModal(false);
    setForm({ title: '', type: 'Maintenance', priority: 'normale', client_id: '', assigned_to: '', description: '', scheduled_at: '' }); load();
  };

  const exportCSV = () => {
    const hd = ['Titre', 'Type', 'Client', 'Technicien', 'Statut', 'Priorité', 'Date'];
    const rows = filtered.map(i => [i.title, i.type, i.clients?.raison_sociale || '', i.users ? i.users.first_name + ' ' + i.users.last_name : '', i.status, i.priority || '', fDT(i.scheduled_at)]);
    const csv = [hd, ...rows].map(r => r.join(';')).join('\n');
    const b = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'interventions.csv'; a.click();
    toast.success('Export CSV téléchargé');
  };

  const FILTERS = [{ k: 'all', l: 'Toutes' }, { k: 'planifiee', l: 'Planifiées' }, { k: 'en_cours', l: 'En cours' }, { k: 'terminee', l: 'Terminées' }, { k: 'annulee', l: 'Annulées' }];
  const filtered = filter === 'all' ? items : items.filter(i => i.status === filter);
  const STEPS = ['Travaux', 'Matériaux', 'Signature'];

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Interventions</div>
          <div className="filters">
            {FILTERS.map(f => {
              const cnt = f.k === 'all' ? items.length : items.filter(i => i.status === f.k).length;
              return <button key={f.k} className={`filter-btn${filter === f.k ? ' active' : ''}`} onClick={() => setFilter(f.k)}>
                {f.l} {cnt > 0 && <span style={{ marginLeft: 5, background: 'hsl(var(--surface3))', borderRadius: 5, padding: '0 5px', fontSize: 10, fontWeight: 700 }}>{cnt}</span>}
              </button>;
            })}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={exportCSV}><Ico n="download" size={13} /> CSV</button>
          {canCreate && <button className="btn btn-primary btn-sm" onClick={() => setModal(true)}><Ico n="plus" size={13} /> Planifier</button>}
        </div>
      </div>

      <div className="g-card">
        {filtered.length === 0 ? <div style={{ padding: 32, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention</div>
          : <div className="table-wrap"><table>
            <thead><tr>{['Titre', 'Client', 'Technicien', 'Type', 'Statut', 'Priorité', 'Date', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{filtered.map(i => (
              <tr key={i.id}>
                <td><div style={{ fontWeight: 700, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.title}</div></td>
                <td style={{ color: 'hsl(var(--text2))', whiteSpace: 'nowrap' }}>{i.clients?.raison_sociale || '—'}</td>
                <td style={{ color: 'hsl(var(--text2))', whiteSpace: 'nowrap', fontSize: 12.5 }}>{i.users ? i.users.first_name + ' ' + i.users.last_name : '—'}</td>
                <td><span className="tag">{i.type}</span></td>
                <td><StatusBadge status={i.status} pulse={i.status === 'en_cours'} /></td>
                <td><span className={`badge ${i.priority === 'urgente' ? 'b-red' : i.priority === 'haute' ? 'b-yellow' : 'b-gray'}`}>{i.priority || 'normale'}</span></td>
                <td style={{ color: 'hsl(var(--text2))', fontSize: 12, whiteSpace: 'nowrap' }}>{fDT(i.scheduled_at)}</td>
                <td><button className="btn btn-ghost btn-xs" onClick={() => setDetailModal(i)}>Détail</button></td>
              </tr>
            ))}</tbody>
          </table></div>}
      </div>

      {/* Detail Modal */}
      {detailModal && (
        <div className="overlay" onClick={() => setDetailModal(null)}>
          <div className="modal" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{detailModal.title}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  <StatusBadge status={detailModal.status} pulse={detailModal.status === 'en_cours'} />
                  <span className={`badge ${detailModal.priority === 'urgente' ? 'b-red' : detailModal.priority === 'haute' ? 'b-yellow' : 'b-gray'}`}>{detailModal.priority || 'normale'}</span>
                  <span className="tag">{detailModal.type}</span>
                </div>
              </div>
              <button className="icon-btn" onClick={() => setDetailModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
              <div className="fin-kpi"><div className="fin-kpi-label">Client</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{detailModal.clients?.raison_sociale || '—'}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Technicien</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{detailModal.users ? detailModal.users.first_name + ' ' + detailModal.users.last_name : 'Non assigné'}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Date planifiée</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{fDT(detailModal.scheduled_at)}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Type</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{detailModal.type}</div></div>
            </div>
            {detailModal.description && <div style={{ background: 'hsl(var(--surface2))', borderRadius: 10, padding: '12px 14px', marginBottom: 14, fontSize: 13, color: 'hsl(var(--text2))', lineHeight: 1.65, borderLeft: '3px solid hsl(var(--border3))' }}>{detailModal.description}</div>}
            {detailModal.rapport_json && (
              <div style={{ background: 'rgba(14,165,114,.08)', border: '1px solid rgba(14,165,114,.16)', borderRadius: 10, padding: '13px 15px', marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'hsl(var(--success))', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 8 }}>📋 Rapport de clôture</div>
                <div style={{ fontSize: 13, color: 'hsl(var(--text2))', lineHeight: 1.6, marginBottom: 8 }}>{detailModal.rapport_json.travaux_effectues}</div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'hsl(var(--text3))' }}>
                  <span>⏱ {detailModal.rapport_json.duree_heures}h</span>
                  {detailModal.rapport_json.satisfaction && <span style={{ color: 'hsl(var(--warning))' }}>★ {detailModal.rapport_json.satisfaction}/5</span>}
                  {detailModal.rapport_json.signature_client && <span style={{ color: 'hsl(var(--success))' }}>✓ Signé par le client</span>}
                </div>
              </div>
            )}
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setDetailModal(null)}>Fermer</button>
              {detailModal.status === 'planifiee' && canCreate && <button className="btn btn-success" onClick={() => changeStatus(detailModal, 'en_cours')}><Ico n="check" size={13} /> Démarrer</button>}
              {detailModal.status === 'en_cours' && <button className="btn btn-primary" onClick={() => openRapport(detailModal)}><Ico n="pen" size={13} /> Rapport de clôture</button>}
              {detailModal.status === 'terminee' && <span style={{ fontSize: 12, color: 'hsl(var(--success))', display: 'flex', alignItems: 'center', gap: 5 }}><Ico n="check" size={13} col="hsl(var(--success))" />Intervention terminée</span>}
            </div>
          </div>
        </div>
      )}

      {/* Rapport Modal */}
      {rapportModal && (
        <div className="overlay">
          <div className="modal" style={{ maxWidth: 580 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">Rapport de clôture</div>
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginTop: 4 }}>{rapportModal.title} — {rapportModal.clients?.raison_sociale}</div>
              </div>
              <button className="icon-btn" onClick={() => setRapportModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <div className="step-bar">
              {STEPS.map((lbl, idx) => (
                <React.Fragment key={idx}>
                  <div className={`step${rapportStep === idx + 1 ? ' active' : rapportStep > idx + 1 ? ' done' : ''}`}>
                    <div className="step-num">{rapportStep > idx + 1 ? <Ico n="check" size={11} /> : idx + 1}</div>
                    <div className="step-lbl">{lbl}</div>
                  </div>
                  {idx < STEPS.length - 1 && <div className={`step-line${rapportStep > idx + 1 ? ' done' : ''}`} />}
                </React.Fragment>
              ))}
            </div>

            {rapportStep === 1 && (
              <div>
                <div className="form-group"><label className="form-label">Travaux effectués *</label>
                  <textarea className="form-textarea" style={{ minHeight: 120 }} placeholder="Décrivez les travaux..." value={rapport.travaux_effectues} onChange={e => setRapport(p => ({ ...p, travaux_effectues: e.target.value }))} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="form-group"><label className="form-label">Durée (heures)</label>
                    <input className="form-input" type="number" min={0.5} max={24} step={0.5} value={rapport.duree_heures} onChange={e => setRapport(p => ({ ...p, duree_heures: parseFloat(e.target.value) || 1 }))} />
                  </div>
                  <div className="form-group"><label className="form-label">Type de résolution</label>
                    <select className="form-select" value={rapport.type_resolution} onChange={e => setRapport(p => ({ ...p, type_resolution: e.target.value }))}>
                      <option value="">Sélectionner...</option>
                      {['Résolution complète', 'Résolution partielle', 'Mise en sécurité', 'Devis requis'].map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-group"><label className="form-label">Observations</label>
                  <textarea className="form-textarea" style={{ minHeight: 70 }} placeholder="Anomalies, recommandations..." value={rapport.observations} onChange={e => setRapport(p => ({ ...p, observations: e.target.value }))} />
                </div>
              </div>
            )}
            {rapportStep === 2 && (
              <div>
                <div className="form-group"><label className="form-label">Pièces et fournitures</label>
                  <textarea className="form-textarea" style={{ minHeight: 110 }} placeholder="Référence pièces, quantités..." value={rapport.pieces_changees} onChange={e => setRapport(p => ({ ...p, pieces_changees: e.target.value }))} />
                </div>
                <div className="form-group"><label className="form-label">Satisfaction client</label>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} className={`star-btn${(rapport.satisfaction || 0) >= n ? ' active' : ''}`} onClick={() => setRapport(p => ({ ...p, satisfaction: n }))}>
                        <span style={{ fontSize: 20, lineHeight: 1 }}>{n <= (rapport.satisfaction || 0) ? '★' : '☆'}</span>
                      </button>
                    ))}
                    {rapport.satisfaction && <span style={{ fontSize: 12, color: 'hsl(var(--warning))', fontWeight: 700, marginLeft: 8 }}>{rapport.satisfaction}/5</span>}
                  </div>
                </div>
              </div>
            )}
            {rapportStep === 3 && (
              <div>
                <div style={{ background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 11, padding: '15px 16px', marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'hsl(var(--text3))', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 10 }}>Récapitulatif du rapport</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {rapport.travaux_effectues && <div style={{ fontSize: 13 }}><span style={{ color: 'hsl(var(--text3))', fontWeight: 700, marginRight: 8 }}>Travaux</span>{rapport.travaux_effectues.slice(0, 90)}{rapport.travaux_effectues.length > 90 ? '…' : ''}</div>}
                    <div style={{ fontSize: 13, display: 'flex', gap: 16 }}>
                      <span><span style={{ color: 'hsl(var(--text3))', fontWeight: 700, marginRight: 6 }}>Durée</span>{rapport.duree_heures}h</span>
                      {rapport.type_resolution && <span><span style={{ color: 'hsl(var(--text3))', fontWeight: 700, marginRight: 6 }}>Résolution</span>{rapport.type_resolution}</span>}
                      {rapport.satisfaction && <span><span style={{ color: 'hsl(var(--text3))', fontWeight: 700, marginRight: 6 }}>Note</span>★ {rapport.satisfaction}/5</span>}
                    </div>
                  </div>
                </div>
                <div style={{ background: 'rgba(79,142,247,.06)', border: '1px solid rgba(79,142,247,.14)', borderRadius: 11, padding: '13px 15px', fontSize: 13, color: 'hsl(var(--text2))' }}>
                  💡 La signature est optionnelle dans cette version de démonstration.
                </div>
              </div>
            )}

            <div className="modal-footer">
              {rapportStep === 1 ? <button className="btn btn-ghost" onClick={() => setRapportModal(null)}>Annuler</button>
                : <button className="btn btn-ghost" onClick={() => setRapportStep(p => p - 1)}><Ico n="chevronLeft" size={13} /> Précédent</button>}
              {rapportStep < 3
                ? <button className="btn btn-primary" onClick={() => { if (rapportStep === 1 && !rapport.travaux_effectues.trim()) { toast.error('Décrivez les travaux'); return; } setRapportStep(p => p + 1); }}><Ico n="chevronRight" size={13} /> Suivant</button>
                : <button className="btn btn-success" onClick={saveRapport}><Ico n="check" size={13} /> Clôturer</button>}
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><div className="modal-title">Planifier une intervention</div><button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button></div>
            <div className="form-group"><label className="form-label">Titre *</label><input className="form-input" placeholder="Ex: Dépannage climatisation..." value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Type</label><select className="form-select" value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>{['Maintenance', 'Dépannage', 'Installation', 'Contrôle', 'Autre'].map(t => <option key={t}>{t}</option>)}</select></div>
              <div className="form-group"><label className="form-label">Priorité</label><select className="form-select" value={form.priority} onChange={e => setForm(p => ({ ...p, priority: e.target.value }))}><option value="normale">Normale</option><option value="haute">Haute</option><option value="urgente">🔴 Urgente</option></select></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Client *</label><select className="form-select" value={form.client_id} onChange={e => setForm(p => ({ ...p, client_id: e.target.value }))}><option value="">Sélectionner...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.raison_sociale}</option>)}</select></div>
              <div className="form-group"><label className="form-label">Technicien</label><select className="form-select" value={form.assigned_to} onChange={e => setForm(p => ({ ...p, assigned_to: e.target.value }))}><option value="">Non assigné</option>{techs.map(t => <option key={t.id} value={t.id}>{t.first_name} {t.last_name}</option>)}</select></div>
            </div>
            <div className="form-group"><label className="form-label">Date & heure</label><input className="form-input" type="datetime-local" value={form.scheduled_at} onChange={e => setForm(p => ({ ...p, scheduled_at: e.target.value }))} /></div>
            <div className="form-group"><label className="form-label">Description</label><textarea className="form-textarea" placeholder="Détails techniques..." value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} /></div>
            <div className="modal-footer"><button className="btn btn-ghost" onClick={() => setModal(false)}>Annuler</button><button className="btn btn-primary" onClick={save}><Ico n="check" size={13} /> Planifier</button></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InterventionsPage;
