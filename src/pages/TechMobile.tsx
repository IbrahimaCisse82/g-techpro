import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { toast } from '@/lib/toast';
import Loader from '@/components/Loader';
import SignaturePad from '@/components/SignaturePad';

interface Intervention {
  id: string; title: string; description: string | null; status: string; priority: string | null;
  scheduled_at: string | null; completed_at: string | null;
  rapport_json: unknown;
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

// ---- File d'attente hors-ligne ----
const QUEUE_KEY = 'gtp_offline_queue';
interface QueuedOp {
  id: string;
  intervention_id: string;
  patch: Record<string, unknown>;
  at: string;
}
const readQueue = (): QueuedOp[] => {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]') as QueuedOp[]; } catch { return []; }
};
const writeQueue = (q: QueuedOp[]) => localStorage.setItem(QUEUE_KEY, JSON.stringify(q));

const TechMobile: React.FC<{ user: AppUser; onOpenDesktop?: () => void }> = ({ user, onOpenDesktop }) => {
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [selected, setSelected] = useState<Intervention | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [queued, setQueued] = useState<QueuedOp[]>(readQueue());
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState({ constat: '', travaux: '', pieces: '', duree: '', recommandations: '' });
  const [photos, setPhotos] = useState<string[]>([]);
  const [signerName, setSignerName] = useState('');
  const [signature, setSignature] = useState<string | null>(null);

  // Compression des photos en base64 (stockage hors-ligne dans le rapport)
  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const out: string[] = [];
    for (const file of Array.from(files).slice(0, 4)) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error('lecture impossible'));
        fr.readAsDataURL(file);
      });
      const compressed = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const max = 1000;
          const ratio = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * ratio);
          c.height = Math.round(img.height * ratio);
          const ctx = c.getContext('2d');
          if (!ctx) { resolve(dataUrl); return; }
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.6));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });
      out.push(compressed);
    }
    setPhotos(p => [...p, ...out].slice(0, 8));
  };

  const load = async () => {
    setLoading(true);
    const start = new Date(day + 'T00:00:00');
    const end = new Date(day + 'T23:59:59');
    const { data } = await supabase.from('interventions')
      .select('id, title, description, status, priority, scheduled_at, completed_at, rapport_json, client_id, assigned_to, clients(raison_sociale, address, city, phone)')
      .eq('assigned_to', user.user_id)
      .gte('scheduled_at', start.toISOString())
      .lte('scheduled_at', end.toISOString())
      .order('scheduled_at');
    const rows = (data as unknown as Intervention[]) || [];
    setInterventions(rows);
    try { localStorage.setItem(`gtp_cache_${day}`, JSON.stringify(rows)); } catch { /* quota */ }
    setLoading(false);
  };

  const loadCache = () => {
    try {
      const raw = localStorage.getItem(`gtp_cache_${day}`);
      setInterventions(raw ? (JSON.parse(raw) as Intervention[]) : []);
    } catch { setInterventions([]); }
    setLoading(false);
  };

  useEffect(() => {
    if (navigator.onLine) load(); else loadCache();
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [day]);

  const flushQueue = async () => {
    const q = readQueue();
    if (q.length === 0) return;
    const rest: QueuedOp[] = [];
    for (const op of q) {
      const { error } = await supabase.from('interventions')
        .update(op.patch as never).eq('id', op.intervention_id);
      if (error) rest.push(op);
    }
    writeQueue(rest);
    setQueued(rest);
    if (rest.length < q.length) {
      toast.success(`${q.length - rest.length} mise(s) à jour synchronisée(s)`);
      await load();
    }
    if (rest.length > 0) toast.error(`${rest.length} opération(s) en échec de synchronisation`);
  };

  useEffect(() => {
    const on = () => { setOnline(true); flushQueue(); };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    if (navigator.onLine) flushQueue();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  const counts = useMemo(() => {
    const c = { todo: 0, doing: 0, done: 0 };
    for (const i of interventions) {
      if (i.status === 'planifiee') c.todo++;
      else if (i.status === 'en_cours') c.doing++;
      else if (i.status === 'terminee') c.done++;
    }
    return c;
  }, [interventions]);

  const applyPatch = async (iv: Intervention, patch: Record<string, unknown>, okMsg: string) => {
    if (!navigator.onLine) {
      const q = [...readQueue(), { id: crypto.randomUUID(), intervention_id: iv.id, patch, at: new Date().toISOString() }];
      writeQueue(q); setQueued(q);
      setInterventions(prev => prev.map(x => x.id === iv.id ? { ...x, ...(patch as Partial<Intervention>) } : x));
      toast.info('📴 Hors-ligne : action enregistrée, synchro automatique au retour du réseau');
      setSelected(null);
      return;
    }
    setActionLoading(true);
    const { error } = await supabase.from('interventions').update(patch as never).eq('id', iv.id);
    setActionLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success(okMsg);
    await load();
    setSelected(null);
  };

  const setStatus = (iv: Intervention, status: string) => {
    const patch: Record<string, unknown> = { status };
    if (status === 'terminee' && !iv.completed_at) patch.completed_at = new Date().toISOString();
    return applyPatch(iv, patch, status === 'en_cours' ? '▶️ Démarrée' : status === 'annulee' ? 'Annulée' : 'Mise à jour');
  };

  const submitReport = async () => {
    if (!selected) return;
    if (!report.constat.trim() || !report.travaux.trim()) { toast.error('Constat et travaux réalisés sont obligatoires'); return; }
    if (!signature || !signerName.trim()) { toast.error('Signature et nom du client sont obligatoires'); return; }
    const signedAt = new Date().toISOString();
    await applyPatch(selected, {
      status: 'terminee',
      completed_at: new Date().toISOString(),
      rapport_json: {
        ...report,
        photos,
        signature: { data: signature, signataire: signerName.trim(), signe_le: signedAt },
        redige_par: `${user.first_name} ${user.last_name}`.trim(),
        redige_le: signedAt,
      },
    }, '✅ Intervention terminée et rapport enregistré');
    if (navigator.onLine && user.company_id) {
      await supabase.from('signatures').insert({
        company_id: user.company_id,
        signer_name: signerName.trim(),
        signature_data: signature,
        signed_at: signedAt,
        user_agent: navigator.userAgent,
      });
    }
    setReportOpen(false);
    setReport({ constat: '', travaux: '', pieces: '', duree: '', recommandations: '' });
    setPhotos([]);
    setSignature(null);
    setSignerName('');
  };

  const dStr = new Date(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const shiftDay = (n: number) => {
    const d = new Date(day); d.setDate(d.getDate() + n); setDay(d.toISOString().slice(0, 10));
  };

  return (
    <div style={{ minHeight: '100dvh', background: 'hsl(225 30% 6%)', color: 'hsl(222 71% 93%)', paddingBottom: 80 }}>
      {/* Header */}
      <div style={{ position: 'sticky', top: 0, zIndex: 10, background: 'linear-gradient(180deg, hsl(225 30% 8%), hsl(225 30% 6%))', borderBottom: '1px solid hsl(225 25% 17%)', padding: '14px 16px' }}>
        {(!online || queued.length > 0) && (
          <div style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            background: online ? '#f59e0b22' : '#ef444422', color: online ? '#f59e0b' : '#ef4444' }}>
            {online
              ? `🔄 ${queued.length} action(s) en attente de synchronisation`
              : `📴 Mode hors-ligne${queued.length ? ` — ${queued.length} action(s) en file` : ''}`}
          </div>
        )}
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
              {selected.completed_at && <div>✅ Finie à {new Date(selected.completed_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>}
            </div>

            {reportOpen && (
              <div style={{ background: 'hsl(225 25% 12%)', borderRadius: 12, padding: 12, marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>📝 Rapport d'intervention</div>
                {([
                  ['constat', 'Constat sur site *'],
                  ['travaux', 'Travaux réalisés *'],
                  ['pieces', 'Pièces utilisées'],
                  ['duree', 'Durée (h)'],
                  ['recommandations', 'Recommandations'],
                ] as const).map(([k, label]) => (
                  <label key={k} style={{ fontSize: 11, color: 'hsl(225 12% 70%)' }}>
                    {label}
                    <textarea
                      rows={k === 'constat' || k === 'travaux' ? 3 : 1}
                      value={report[k]}
                      onChange={e => setReport(p => ({ ...p, [k]: e.target.value }))}
                      style={{ width: '100%', marginTop: 4, background: 'hsl(225 30% 8%)', border: '1px solid hsl(225 25% 22%)', color: 'inherit', borderRadius: 8, padding: 8, fontSize: 13, resize: 'vertical' }}
                    />
                  </label>
                ))}
                <div style={{ fontSize: 11, color: 'hsl(225 12% 70%)' }}>
                  📷 Photos ({photos.length}/8)
                  <input type="file" accept="image/*" capture="environment" multiple
                    onChange={e => { addPhotos(e.target.files); e.target.value = ''; }}
                    style={{ display: 'block', marginTop: 4, fontSize: 12 }} />
                </div>
                {photos.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {photos.map((p, i) => (
                      <div key={i} style={{ position: 'relative' }}>
                        <img src={p} alt={`Photo ${i + 1}`} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }} />
                        <button onClick={() => setPhotos(list => list.filter((_, j) => j !== i))}
                          style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, border: 'none', background: '#ef4444', color: 'white', fontSize: 11 }}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                <label style={{ fontSize: 11, color: 'hsl(225 12% 70%)' }}>
                  Nom du client signataire *
                  <input value={signerName} onChange={e => setSignerName(e.target.value)}
                    style={{ width: '100%', marginTop: 4, background: 'hsl(225 30% 8%)', border: '1px solid hsl(225 25% 22%)', color: 'inherit', borderRadius: 8, padding: 8, fontSize: 13 }} />
                </label>
                <div style={{ fontSize: 11, color: 'hsl(225 12% 70%)' }}>✍️ Signature client *</div>
                <div style={{ background: 'white', borderRadius: 8, overflow: 'hidden' }}>
                  <SignaturePad onChange={setSignature} height={140} />
                </div>
                <button disabled={actionLoading} onClick={submitReport} style={{ padding: 14, background: '#10b981', border: 'none', color: 'white', borderRadius: 10, fontSize: 15, fontWeight: 700 }}>💾 Enregistrer et terminer</button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selected.status === 'planifiee' && (
                <button disabled={actionLoading} onClick={() => setStatus(selected, 'en_cours')} style={{ padding: 14, background: '#f59e0b', border: 'none', color: 'white', borderRadius: 10, fontSize: 15, fontWeight: 700 }}>▶️ Démarrer l'intervention</button>
              )}
              {selected.status === 'en_cours' && !reportOpen && (
                <button disabled={actionLoading} onClick={() => setReportOpen(true)} style={{ padding: 14, background: '#10b981', border: 'none', color: 'white', borderRadius: 10, fontSize: 15, fontWeight: 700 }}>✅ Terminer (rapport requis)</button>
              )}
              {selected.status !== 'annulee' && selected.status !== 'terminee' && (
                <button disabled={actionLoading} onClick={() => setStatus(selected, 'annulee')} style={{ padding: 12, background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', borderRadius: 10, fontSize: 13, fontWeight: 600 }}>❌ Annuler</button>
              )}
              <button onClick={() => { setSelected(null); setReportOpen(false); }} style={{ padding: 12, background: 'transparent', border: '1px solid hsl(225 25% 25%)', color: 'hsl(225 12% 75%)', borderRadius: 10, fontSize: 13 }}>Fermer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TechMobile;