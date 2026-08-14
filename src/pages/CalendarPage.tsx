import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import { toast } from '@/lib/toast';
import { fDT } from '@/lib/formatters';

interface Props { user: AppUser; }

type InterventionRow = Tables<'interventions'> & {
  clients: { raison_sociale: string } | null;
};

const statusColors: Record<string, string> = { planifiee: 'rgba(79,142,247,.7)', en_cours: 'rgba(245,158,11,.7)', terminee: 'rgba(16,185,129,.7)', annulee: 'rgba(122,133,160,.5)', demande: 'rgba(6,182,212,.7)' };
const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

type ViewMode = 'month' | 'week';

const CalendarPage: React.FC<Props> = ({ user }) => {
  const [interventions, setInterventions] = useState<InterventionRow[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<InterventionRow | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [createModal, setCreateModal] = useState(false);
  const [createDate, setCreateDate] = useState('');
  const [clients, setClients] = useState<{ id: string; raison_sociale: string }[]>([]);
  const [techs, setTechs] = useState<{ user_id: string; first_name: string; last_name: string }[]>([]);
  const [form, setForm] = useState({ title: '', type: 'Maintenance', priority: 'normale' as string, client_id: '', assigned_to: '', description: '', scheduled_at: '' });
  const canCreate = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);
  const [dragItem, setDragItem] = useState<InterventionRow | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const load = useCallback(async () => {
    let query = supabase.from('interventions').select('*, clients(raison_sociale)').order('scheduled_at');
    if (user.role === 'technicien') query = query.eq('assigned_to', user.user_id);
    const { data } = await query;
    setInterventions((data || []) as InterventionRow[]);
    const { data: cl } = await supabase.from('clients').select('id, raison_sociale');
    setClients(cl || []);
    const { data: profiles } = await supabase.from('profiles').select('user_id, first_name, last_name');
    const { data: roles } = await supabase.from('user_roles').select('user_id').eq('role', 'technicien');
    const techIds = new Set(roles?.map(r => r.user_id) || []);
    setTechs((profiles?.filter(p => techIds.has(p.user_id)) || []));
    setLoading(false);
  }, [currentDate, user.role, user.user_id]);

  useEffect(() => { load(); }, [load]);

  const y = currentDate.getFullYear(), m = currentDate.getMonth();
  const today = new Date();

  const firstDay = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevMonthDays = new Date(y, m, 0).getDate();
  const days: { day: number; curr: boolean; date: Date }[] = [];
  const startDay = firstDay === 0 ? 6 : firstDay - 1;
  for (let i = startDay - 1; i >= 0; i--) days.push({ day: prevMonthDays - i, curr: false, date: new Date(y, m - 1, prevMonthDays - i) });
  for (let i = 1; i <= daysInMonth; i++) days.push({ day: i, curr: true, date: new Date(y, m, i) });
  while (days.length < 42) days.push({ day: days.length - daysInMonth - startDay + 1, curr: false, date: new Date(y, m + 1, days.length - daysInMonth - startDay + 1) });

  const getWeekDays = () => {
    const d = new Date(currentDate);
    const day = d.getDay(); const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    return Array.from({ length: 7 }, (_, i) => {
      const dd = new Date(monday);
      dd.setDate(monday.getDate() + i);
      return dd;
    });
  };

  const getEvts = (d: Date) => interventions.filter(i => { if (!i.scheduled_at) return false; const dd = new Date(i.scheduled_at); return dd.toDateString() === d.toDateString(); });

  const openCreate = (dateStr?: string) => {
    const d = dateStr || new Date().toISOString().slice(0, 16);
    setCreateDate(d);
    setForm({ title: '', type: 'Maintenance', priority: 'normale', client_id: '', assigned_to: '', description: '', scheduled_at: d });
    setCreateModal(true);
  };

  const saveIntervention = async () => {
    if (!form.title || !form.client_id) { toast.error('Titre et client requis'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    const { error } = await supabase.from('interventions').insert({
      title: form.title, type: form.type, priority: form.priority as Tables<'interventions'>['priority'],
      client_id: form.client_id, assigned_to: form.assigned_to || null,
      description: form.description, scheduled_at: form.scheduled_at || null,
      company_id: user.company_id,
    });
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Intervention planifiée');
    setCreateModal(false);
    load();
  };

  const changeStatus = async (item: InterventionRow, newStatus: 'planifiee' | 'en_cours' | 'terminee' | 'annulee') => {
    await supabase.from('interventions').update({ status: newStatus }).eq('id', item.id);
    toast.success('Statut mis à jour');
    load();
    if (selected?.id === item.id) setSelected({ ...item, status: newStatus as Tables<'interventions'>['status'] });
  };

  // Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent, item: InterventionRow) => {
    if (!canCreate) return;
    setDragItem(item);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', item.id);
  };

  const handleDragOver = (e: React.DragEvent, dateStr: string) => {
    if (!dragItem || !canCreate) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverDate(dateStr);
  };

  const handleDragLeave = () => {
    setDragOverDate(null);
  };

  const handleDrop = async (e: React.DragEvent, targetDate: Date) => {
    e.preventDefault();
    if (!dragItem || !canCreate) return;

    // Preserve original time, change the date
    const oldDate = dragItem.scheduled_at ? new Date(dragItem.scheduled_at) : new Date();
    const newDate = new Date(targetDate);
    newDate.setHours(oldDate.getHours(), oldDate.getMinutes(), 0, 0);

    const { error } = await supabase.from('interventions').update({
      scheduled_at: newDate.toISOString()
    }).eq('id', dragItem.id);

    if (error) {
      toast.error('Erreur de déplacement');
    } else {
      toast.success(`📅 "${dragItem.title}" déplacé au ${targetDate.toLocaleDateString('fr-FR')}`);
      load();
    }

    setDragItem(null);
    setDragOverDate(null);
  };

  const handleDragEnd = () => {
    setDragItem(null);
    setDragOverDate(null);
  };

  if (loading) return <Loader />;

  const weekDays = getWeekDays();

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 3 }}>
          <button className={`filter-btn${viewMode === 'month' ? ' active' : ''}`} onClick={() => setViewMode('month')}>Mois</button>
          <button className={`filter-btn${viewMode === 'week' ? ' active' : ''}`} onClick={() => setViewMode('week')}>Semaine</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => {
            const d = new Date(currentDate);
            if (viewMode === 'month') d.setMonth(d.getMonth() - 1); else d.setDate(d.getDate() - 7);
            setCurrentDate(d);
          }}>←</button>
          <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-.5px', minWidth: 200, textAlign: 'center' }}>
            {viewMode === 'month' ? `${MONTHS[m]} ${y}` : `Semaine du ${weekDays[0].toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => {
            const d = new Date(currentDate);
            if (viewMode === 'month') d.setMonth(d.getMonth() + 1); else d.setDate(d.getDate() + 7);
            setCurrentDate(d);
          }}>→</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setCurrentDate(new Date())}>Aujourd'hui</button>
          {canCreate && <button className="btn btn-primary btn-sm" onClick={() => openCreate()}><Ico n="plus" size={13} /> Planifier</button>}
        </div>
      </div>

      {canCreate && <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>💡 <em>Glissez-déposez les interventions pour les reprogrammer</em></div>}

      {viewMode === 'month' && (
        <div className="g-card" style={{ padding: 14 }}>
          <div className="cal-grid" style={{ marginBottom: 8 }}>
            {DAY_NAMES.map(d => <div key={d} className="cal-head">{d}</div>)}
          </div>
          <div className="cal-grid">
            {days.map((d, i) => {
              const evts = getEvts(d.date);
              const isToday = d.curr && d.date.toDateString() === today.toDateString();
              const dateStr = d.date.toISOString().slice(0, 10);
              const isDragOver = dragOverDate === dateStr;
              return (
                <div key={i}
                  className={`cal-day${!d.curr ? ' other-month' : ''}${isToday ? ' today' : ''}`}
                  style={isDragOver ? { background: 'rgba(79,142,247,.15)', outline: '2px dashed hsl(var(--primary))', outlineOffset: -2 } : undefined}
                  onClick={() => canCreate && openCreate(d.date.toISOString().slice(0, 10) + 'T09:00')}
                  onDragOver={e => handleDragOver(e, dateStr)}
                  onDragLeave={handleDragLeave}
                  onDrop={e => handleDrop(e, d.date)}
                >
                  <div className="cal-day-num" style={{ color: isToday ? 'hsl(var(--primary))' : '' }}>{d.day}</div>
                  {evts.slice(0, 3).map(ev => (
                    <div key={ev.id} className="cal-event"
                      draggable={canCreate}
                      onDragStart={e => handleDragStart(e, ev)}
                      onDragEnd={handleDragEnd}
                      style={{
                        background: statusColors[ev.status] || 'hsl(var(--primary))',
                        color: 'white',
                        cursor: canCreate ? 'grab' : 'pointer',
                        opacity: dragItem?.id === ev.id ? 0.4 : 1,
                      }}
                      onClick={e => { e.stopPropagation(); setSelected(ev); }}
                    >
                      {ev.title}
                    </div>
                  ))}
                  {evts.length > 3 && <div style={{ fontSize: 10, color: 'hsl(var(--text3))', textAlign: 'center' }}>+{evts.length - 3}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div className="g-card" style={{ padding: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 8 }}>
            {weekDays.map((wd, i) => {
              const evts = getEvts(wd);
              const isToday = wd.toDateString() === today.toDateString();
              const dateStr = wd.toISOString().slice(0, 10);
              const isDragOver = dragOverDate === dateStr;
              return (
                <div key={i} style={{ minHeight: 300 }}
                  onDragOver={e => handleDragOver(e, dateStr)}
                  onDragLeave={handleDragLeave}
                  onDrop={e => handleDrop(e, wd)}
                >
                  <div style={{ textAlign: 'center', padding: '8px 0', borderBottom: `2px solid ${isDragOver ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`, marginBottom: 8, transition: 'border-color .2s' }}>
                    <div style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{DAY_NAMES[i]}</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: isToday ? 'hsl(var(--primary))' : 'hsl(var(--text))' }}>{wd.getDate()}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {evts.map(ev => (
                      <div key={ev.id} className="cal-event"
                        draggable={canCreate}
                        onDragStart={e => handleDragStart(e, ev)}
                        onDragEnd={handleDragEnd}
                        style={{
                          background: statusColors[ev.status] || 'hsl(var(--primary))',
                          color: 'white', padding: '6px 8px', borderRadius: 6, fontSize: 11,
                          cursor: canCreate ? 'grab' : 'pointer',
                          opacity: dragItem?.id === ev.id ? 0.4 : 1,
                        }}
                        onClick={() => setSelected(ev)}
                      >
                        <div style={{ fontWeight: 600 }}>{ev.title}</div>
                        <div style={{ opacity: 0.8, fontSize: 10 }}>{ev.clients?.raison_sociale}</div>
                        {ev.scheduled_at && <div style={{ opacity: 0.7, fontSize: 10 }}>{new Date(ev.scheduled_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>}
                      </div>
                    ))}
                    {canCreate && (
                      <button style={{ background: 'transparent', border: '1px dashed hsl(var(--border2))', borderRadius: 6, padding: '6px', color: 'hsl(var(--text3))', fontSize: 11, cursor: 'pointer' }}
                        onClick={() => openCreate(wd.toISOString().slice(0, 10) + 'T09:00')}>+ Ajouter</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selected && (
        <div className="overlay" onClick={() => setSelected(null)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{selected.title}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><StatusBadge status={selected.status} /><span className={`badge ${selected.priority === 'urgente' ? 'b-red' : selected.priority === 'haute' ? 'b-yellow' : 'b-gray'}`}>{selected.priority || 'normale'}</span></div>
              </div>
              <button className="icon-btn" onClick={() => setSelected(null)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div className="fin-kpi"><div className="fin-kpi-label">Client</div><div style={{ fontWeight: 500, fontSize: 14, marginTop: 4 }}>{selected.clients?.raison_sociale || '—'}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Date</div><div style={{ fontWeight: 500, fontSize: 14, marginTop: 4 }}>{fDT(selected.scheduled_at)}</div></div>
            </div>
            {selected.description && <div style={{ fontSize: 13, color: 'hsl(var(--text2))', marginBottom: 14, padding: '10px 12px', background: 'hsl(var(--surface2))', borderRadius: 8 }}>{selected.description}</div>}
            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              {(['planifiee', 'en_cours', 'terminee', 'annulee'] as const).map(s => (
                <button key={s} className={`filter-btn${selected.status === s ? ' active' : ''}`} onClick={() => changeStatus(selected, s)} style={{ fontSize: 11 }}>
                  {{ planifiee: '📋 Planifiée', en_cours: '🔧 En cours', terminee: '✅ Terminée', annulee: '❌ Annulée' }[s]}
                </button>
              ))}
            </div>
            <div className="modal-footer"><button className="btn btn-ghost" onClick={() => setSelected(null)}>Fermer</button></div>
          </div>
        </div>
      )}

      {createModal && (
        <div className="overlay" onClick={() => setCreateModal(false)}>
          <div className="modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Planifier une intervention</div>
              <button className="icon-btn" onClick={() => setCreateModal(false)}><Ico n="x" size={16} /></button>
            </div>
            <div className="form-group"><label className="form-label">Titre *</label><input className="form-input" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Client *</label>
                <select className="form-select" value={form.client_id} onChange={e => setForm(p => ({ ...p, client_id: e.target.value }))}>
                  <option value="">Sélectionner...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.raison_sociale}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Technicien</label>
                <select className="form-select" value={form.assigned_to} onChange={e => setForm(p => ({ ...p, assigned_to: e.target.value }))}>
                  <option value="">Non assigné</option>{techs.map(t => <option key={t.user_id} value={t.user_id}>{t.first_name} {t.last_name}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Type</label>
                <select className="form-select" value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>
                  {['Maintenance', 'Installation', 'Réparation', 'Diagnostic', 'Autre'].map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Priorité</label>
                <select className="form-select" value={form.priority} onChange={e => setForm(p => ({ ...p, priority: e.target.value }))}>
                  {['basse', 'normale', 'haute', 'urgente'].map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Date/heure</label><input className="form-input" type="datetime-local" value={form.scheduled_at} onChange={e => setForm(p => ({ ...p, scheduled_at: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label className="form-label">Description</label><textarea className="form-input" rows={3} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setCreateModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={saveIntervention}><Ico n="check" size={13} /> Planifier</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CalendarPage;
