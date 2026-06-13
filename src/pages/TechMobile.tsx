import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { toast } from '@/lib/toast';
import Loader from '@/components/Loader';

interface Intervention {
  id: string; title: string; description: string | null; status: string; priority: string | null;
  scheduled_at: string | null; started_at: string | null; completed_at: string | null;
  client_id: string | null; assigned_to: string | null;
  clients?: { raison_sociale: string; address: string | null; city: string | null; phone: string | null } | null;
}

const STATUS_CONF: Record<string, { label: string; color: string; bg: string }> = {
  planifiee: { label: 'Planifiée', color: '#3b82f6', bg: '#3b82f622' },
  en_cours: { label: 'En cours', color: '#f59e0b', bg: '#f59e0b22' },
  terminee: { label: 'Terminée', color: '#10b981', bg: '#10b98122' },
  annulee: { label: 'Annulée', color: '#ef4444', bg: '#ef444422' },
};

const PRI_CONF: Record<string, { label: string; color: string }> = {
  basse: { label: 'Basse', color: '#64748b' },
  normale: { label: 'Normale', color: '#3b82f6' },
  haute: { label: 'Haute', color: '#f59e0b' },
  urgente: { label: 'URGENT', color: '#ef4444' },
};

const TechMobile: React.FC<{ user: AppUser; onOpenDesktop?: () => void }> = ({ user, onOpenDesktop }) => {
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [selected, setSelected] = useState<Intervention | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    const start = new Date(day + 'T00:00:00');
    const end = new Date(day + 'T23:59:59');
    const { data } = await supabase.from('interventions')
      .select('id, title, description, status, priority, scheduled_at, started_at, completed_at, client_id, assigned_to, clients(raison_sociale, address, city, phone)')
      .eq('assigned_to', user.user_id)
      .gte('scheduled_at', start.toISOString())
      .lte('scheduled_at', end.toISOString())
      .order('scheduled_at');
    setInterventions((data as unknown as Intervention[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [day]);

  const counts = useMemo(() => {
    const c = { todo: 0, doing: 0, done: 0 };
    for (const i of interventions) {
      if (i.status === 'planifiee') c.todo++;
      else if (i.status === 'en_cours') c.doing++;
      else if (i.status === 'terminee') c.done++;
    }
    return c;
  }, [interventions]);

  const setStatus = async (iv: Intervention, status: string) => {
    setActionLoading(true);
    const patch: { status: string; started_at?: string; completed_at?: string } = { status };
    if (status === 'en_cours' && !iv.started_at) patch.started_at = new Date().toISOString();
    if (status === 'terminee' && !iv.completed_at) patch.completed_at = new Date().toISOString();
    const { error } = await (supabase.from('interventions') as unknown as { update: (p: typeof patch) => { eq: (c: string, v: string) => Promise<{ error: { message: string } | null }> } }).update(patch).eq('id', iv.id);
    setActionLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success(status === 'en_cours' ? '▶️ Démarrée' : status === 'terminee' ? '✅ Terminée' : 'Mise à jour');
    await load();
    setSelected(null);
  };

  const dStr = new Date(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const shiftDay = (n: number) => {
    const d = new Date(day); d.setDate(d.getDate() + n); setDay(d.toISOString().slice(0, 10));
  };

  return (
    <div style={{ minHeight: '100dvh', background: 'hsl(225 30% 6%)', color: 'hsl(222 71% 93%)', paddingBottom: 80 }}>
      {/* Header */}
      <div style={{ position: 'sticky', top: 0, zIndex: 10, background: 'linear-gradient(180deg, hsl(225 30% 8%), hsl(225 30% 6%))', borderBottom: '1px solid hsl(225 25% 17%)', padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 11, color: 'hsl(225 12% 60%)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Bonjour</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{user.first_name} 👋</div>
          </div>
          {onOpenDesktop && <button onClick={onOpenDesktop} style={{ background: 'transparent', border: '1px solid hsl(225 25% 25%)', color: 'hsl(225 12% 75%)', padding: '6px 12px', borderRadius: 8, fontSize: 12 }}>🖥️ Bureau</button>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <button onClick={() => shiftDay(-1)} style={{ background: 'hsl(225 25% 15%)', border: 'none', color: 'white', width: 36, height: 36, borderRadius: 10, fontSize: 16 }}>‹</button>
          <div style={{ flex: 1, textAlign: 'center', fontSize: 14, fontWeight: 600, textTransform: 'capitalize' }}>{dStr}</div>
          <button onClick={() => shiftDay(1)} style={{ background: 'hsl(225 25% 15%)', border: 'none', color: 'white', width: 36, height: 36, borderRadius: 10, fontSize: 16 }}>›</button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {[{ k: 'todo', l: 'À faire', c: counts.todo, col: '#3b82f6' }, { k: 'doing', l: 'En cours', c: counts.doing, col: '#f59e0b' }, { k: 'done', l: 'Terminées', c: counts.done, col: '#10b981' }].map(s => (
            <div key={s.k} style={{ flex: 1, background: s.col + '15', border: `1px solid ${s.col}40`, borderRadius: 10, padding: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: s.col }}>{s.c}</div>
              <div style={{ fontSize: 10, color: 'hsl(225 12% 75%)' }}>{s.l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* List */}
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {loading ? <Loader /> : interventions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'hsl(225 12% 50%)' }}>
            <div style={{ fontSize: 40, marginBottom: 10 }}>🌴</div>
            <div style={{ fontSize: 14 }}>Aucune intervention prévue</div>
          </div>
        ) : interventions.map(iv => {
          const s = STATUS_CONF[iv.status] || STATUS_CONF.planifiee;
          const p = PRI_CONF[iv.priority || 'normale'];
          const time = iv.scheduled_at ? new Date(iv.scheduled_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—';
          return (
            <button key={iv.id} onClick={() => setSelected(iv)} style={{
              textAlign: 'left', background: 'hsl(225 25% 10%)', border: `1px solid ${s.color}40`,
              borderLeft: `4px solid ${s.color}`, borderRadius: 12, padding: 14, color: 'inherit',
              display: 'flex', flexDirection: 'column', gap: 8, cursor: 'pointer',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>{iv.title}</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: s.color }}>{time}</div>
              </div>
              {iv.clients && <div style={{ fontSize: 13, color: 'hsl(225 12% 75%)' }}>🏢 {iv.clients.raison_sociale}{iv.clients.city ? ` • ${iv.clients.city}` : ''}</div>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, padding: '3px 8px', borderRadius: 6, background: s.bg, color: s.color, fontWeight: 700 }}>{s.label}</span>
                {iv.priority && iv.priority !== 'normale' && <span style={{ fontSize: 10, padding: '3px 8px', borderRadius: 6, background: p.color + '22', color: p.color, fontWeight: 700 }}>{p.label}</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* Detail sheet */}
      {selected && (
        <div onClick={() => setSelected(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 100, display: 'flex', alignItems: 'flex-end' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', background: 'hsl(225 30% 8%)', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ width: 40, height: 4, background: 'hsl(225 25% 25%)', borderRadius: 2, margin: '0 auto 14px' }} />
            <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>{selected.title}</div>
            {selected.clients && (
              <div style={{ marginBottom: 12, padding: 12, background: 'hsl(225 25% 12%)', borderRadius: 10 }}>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>🏢 {selected.clients.raison_sociale}</div>
                {selected.clients.address && <div style={{ fontSize: 12, color: 'hsl(225 12% 75%)' }}>📍 {selected.clients.address}{selected.clients.city ? ', ' + selected.clients.city : ''}</div>}
                {selected.clients.phone && (
                  <a href={`tel:${selected.clients.phone}`} style={{ display: 'inline-block', marginTop: 8, padding: '8px 14px', background: '#10b981', color: 'white', borderRadius: 8, fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>📞 Appeler {selected.clients.phone}</a>
                )}
                {selected.clients.address && (
                  <a href={`https://maps.google.com/?q=${encodeURIComponent((selected.clients.address || '') + ' ' + (selected.clients.city || ''))}`} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 8, marginLeft: 8, padding: '8px 14px', background: '#3b82f6', color: 'white', borderRadius: 8, fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>🗺️ Itinéraire</a>
                )}
              </div>
            )}
            {selected.description && <div style={{ fontSize: 13, color: 'hsl(225 12% 80%)', marginBottom: 14, lineHeight: 1.5 }}>{selected.description}</div>}

            <div style={{ display: 'flex', gap: 8, marginBottom: 12, fontSize: 11, color: 'hsl(225 12% 60%)' }}>
              {selected.started_at && <div>▶️ Démarrée à {new Date(selected.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>}
              {selected.completed_at && <div>✅ Finie à {new Date(selected.completed_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selected.status === 'planifiee' && (
                <button disabled={actionLoading} onClick={() => setStatus(selected, 'en_cours')} style={{ padding: 14, background: '#f59e0b', border: 'none', color: 'white', borderRadius: 10, fontSize: 15, fontWeight: 700 }}>▶️ Démarrer l'intervention</button>
              )}
              {selected.status === 'en_cours' && (
                <button disabled={actionLoading} onClick={() => setStatus(selected, 'terminee')} style={{ padding: 14, background: '#10b981', border: 'none', color: 'white', borderRadius: 10, fontSize: 15, fontWeight: 700 }}>✅ Terminer l'intervention</button>
              )}
              {selected.status !== 'annulee' && selected.status !== 'terminee' && (
                <button disabled={actionLoading} onClick={() => setStatus(selected, 'annulee')} style={{ padding: 12, background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', borderRadius: 10, fontSize: 13, fontWeight: 600 }}>❌ Annuler</button>
              )}
              <button onClick={() => setSelected(null)} style={{ padding: 12, background: 'transparent', border: '1px solid hsl(225 25% 25%)', color: 'hsl(225 12% 75%)', borderRadius: 10, fontSize: 13 }}>Fermer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TechMobile;