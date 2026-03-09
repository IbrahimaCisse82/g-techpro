import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import { fDT } from '@/lib/formatters';

interface Props { user: AppUser; }

type InterventionRow = Tables<'interventions'> & {
  clients: { raison_sociale: string } | null;
};

const statusColors: Record<string, string> = { planifiee: 'rgba(79,142,247,.7)', en_cours: 'rgba(245,158,11,.7)', terminee: 'rgba(16,185,129,.7)', annulee: 'rgba(122,133,160,.5)' };
const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const CalendarPage: React.FC<Props> = ({ user }) => {
  const [interventions, setInterventions] = useState<InterventionRow[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<InterventionRow | null>(null);

  useEffect(() => {
    const load = async () => {
      let query = supabase.from('interventions').select('*, clients(raison_sociale)').order('scheduled_at');
      if (user.role === 'technicien') query = query.eq('assigned_to', user.user_id);
      const { data } = await query;
      setInterventions((data || []) as InterventionRow[]);
      setLoading(false);
    };
    load();
  }, [currentDate, user.role, user.user_id]);

  const y = currentDate.getFullYear(), m = currentDate.getMonth();
  const today = new Date();
  const navLabel = () => MONTHS[m] + ' ' + y;

  const firstDay = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevMonthDays = new Date(y, m, 0).getDate();
  const days: { day: number; curr: boolean; date: Date }[] = [];
  const startDay = firstDay === 0 ? 6 : firstDay - 1;
  for (let i = startDay - 1; i >= 0; i--) days.push({ day: prevMonthDays - i, curr: false, date: new Date(y, m - 1, prevMonthDays - i) });
  for (let i = 1; i <= daysInMonth; i++) days.push({ day: i, curr: true, date: new Date(y, m, i) });
  while (days.length < 42) days.push({ day: days.length - daysInMonth - startDay + 1, curr: false, date: new Date(y, m + 1, days.length - daysInMonth - startDay + 1) });

  const getEvts = (d: Date) => interventions.filter(i => { if (!i.scheduled_at) return false; const dd = new Date(i.scheduled_at); return dd.toDateString() === d.toDateString(); });

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
          {[...Array(12)].map((_, mi) => {
            const isActive = currentDate.getMonth() === mi;
            const lbl = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'][mi];
            return <button key={mi} className={`filter-btn${isActive ? ' active' : ''}`} style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => { const d = new Date(currentDate); d.setMonth(mi); setCurrentDate(d); }}>{lbl}</button>;
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setCurrentDate(new Date(y, m - 1, 1))}>←</button>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px', minWidth: 200, textAlign: 'center' }}>{navLabel()}</div>
          <button className="btn btn-ghost btn-sm" onClick={() => setCurrentDate(new Date(y, m + 1, 1))}>→</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setCurrentDate(new Date())}>Aujourd'hui</button>
        </div>
      </div>

      <div className="g-card" style={{ padding: 14 }}>
        <div className="cal-grid" style={{ marginBottom: 8 }}>
          {DAY_NAMES.map(d => <div key={d} className="cal-head">{d}</div>)}
        </div>
        <div className="cal-grid">
          {days.map((d, i) => {
            const evts = getEvts(d.date);
            const isToday = d.curr && d.date.toDateString() === today.toDateString();
            return (
              <div key={i} className={`cal-day${!d.curr ? ' other-month' : ''}${isToday ? ' today' : ''}`} onClick={() => evts[0] && setSelected(evts[0])}>
                <div className="cal-day-num" style={{ color: isToday ? 'hsl(var(--primary))' : '' }}>{d.day}</div>
                {evts.slice(0, 3).map(ev => (
                  <div key={ev.id} className="cal-event" style={{ background: statusColors[ev.status] || 'hsl(var(--primary))', color: 'white' }} onClick={e => { e.stopPropagation(); setSelected(ev); }}>
                    {ev.title}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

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
            <div className="modal-footer"><button className="btn btn-ghost" onClick={() => setSelected(null)}>Fermer</button></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CalendarPage;
