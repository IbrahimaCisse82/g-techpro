import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';
import { optimizeRoute, savingsPercent, type RouteStop, type GeoPoint } from '@/lib/routing';

interface Props { user: AppUser }

interface ProfileRow { user_id: string; first_name: string; last_name: string }

interface InterventionRow {
  id: string;
  title: string;
  scheduled_at: string | null;
  status: string;
  assigned_to: string | null;
  clients: { raison_sociale: string; address: string | null; city: string; latitude: number | null; longitude: number | null } | null;
}

const numberedIcon = (n: number, color: string) =>
  L.divIcon({
    className: '',
    html: `<div style="background:${color};color:#fff;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 12px/1 sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.4);border:2px solid #fff">${n}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

const today = () => new Date().toISOString().slice(0, 10);

const RouteOptimizer: React.FC<Props> = ({ user }) => {
  const [date, setDate] = useState(today());
  const [techId, setTechId] = useState<string>(user.role === 'technicien' ? user.user_id : '');
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [interventions, setInterventions] = useState<InterventionRow[]>([]);
  const [start, setStart] = useState<GeoPoint | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const from = `${date}T00:00:00.000Z`;
    const to = `${date}T23:59:59.999Z`;
    let q = supabase
      .from('interventions')
      .select('id, title, scheduled_at, status, assigned_to, clients(raison_sociale, address, city, latitude, longitude)')
      .gte('scheduled_at', from)
      .lte('scheduled_at', to)
      .in('status', ['planifiee', 'en_cours'])
      .order('scheduled_at');
    if (techId) q = q.eq('assigned_to', techId);

    const [p, i, loc] = await Promise.all([
      supabase.from('profiles').select('user_id, first_name, last_name').order('first_name'),
      q,
      techId
        ? supabase.from('technician_locations').select('latitude, longitude').eq('user_id', techId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    setProfiles((p.data as ProfileRow[]) || []);
    setInterventions((i.data as unknown as InterventionRow[]) || []);
    const l = (loc as { data: { latitude: number; longitude: number } | null }).data;
    setStart(l ? { lat: l.latitude, lng: l.longitude } : null);
    setLoading(false);
  }, [date, techId]);

  useEffect(() => { load(); }, [load]);

  const { located, missing } = useMemo(() => {
    const located: RouteStop[] = [];
    const missing: InterventionRow[] = [];
    interventions.forEach(iv => {
      const c = iv.clients;
      if (c && typeof c.latitude === 'number' && typeof c.longitude === 'number') {
        located.push({
          id: iv.id,
          label: iv.title,
          sub: `${c.raison_sociale} — ${c.address || c.city || ''}`.trim(),
          lat: c.latitude,
          lng: c.longitude,
        });
      } else {
        missing.push(iv);
      }
    });
    return { located, missing };
  }, [interventions]);

  const route = useMemo(() => optimizeRoute(start, located), [start, located]);
  const gain = useMemo(() => savingsPercent(start, located, route.stops), [start, located, route.stops]);

  const center: [number, number] = start
    ? [start.lat, start.lng]
    : route.stops.length
      ? [route.stops[0].lat, route.stops[0].lng]
      : [12.6392, -8.0029];

  const polyline: [number, number][] = [
    ...(start ? [[start.lat, start.lng] as [number, number]] : []),
    ...route.stops.map(s => [s.lat, s.lng] as [number, number]),
  ];

  const openMaps = () => {
    if (!route.stops.length) return;
    const pts = [...(start ? [`${start.lat},${start.lng}`] : []), ...route.stops.map(s => `${s.lat},${s.lng}`)];
    const origin = pts[0];
    const destination = pts[pts.length - 1];
    const waypoints = pts.slice(1, -1).join('|');
    window.open(
      `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}${waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ''}`,
      '_blank', 'noopener',
    );
  };

  const applyOrder = async () => {
    if (!route.stops.length) { toast.error('Aucune étape à replanifier'); return; }
    const base = new Date(`${date}T08:00:00`);
    let cursor = base.getTime();
    for (let k = 0; k < route.stops.length; k++) {
      if (k > 0) cursor += (route.legs[k] / 28) * 3600000 + 60 * 60000; // trajet + 60 min sur place
      const { error } = await supabase
        .from('interventions')
        .update({ scheduled_at: new Date(cursor).toISOString() })
        .eq('id', route.stops[k].id);
      if (error) { toast.error(error.message); return; }
    }
    toast.success('Horaires replanifiés selon la tournée optimisée');
    load();
  };

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Optimisation des tournées</div>
          <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>
            Ordre de passage le plus court au départ de la position du technicien
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input type="date" className="form-input" style={{ height: 34, width: 160 }} value={date} onChange={e => setDate(e.target.value)} />
          {user.role !== 'technicien' && (
            <select className="form-select" style={{ height: 34, width: 200 }} value={techId} onChange={e => setTechId(e.target.value)}>
              <option value="">Tous les techniciens</option>
              {profiles.map(p => <option key={p.user_id} value={p.user_id}>{p.first_name} {p.last_name}</option>)}
            </select>
          )}
          <button className="btn btn-ghost btn-sm" onClick={load}><Ico n="refresh" size={13} /> Actualiser</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 16 }}>
        <div className="metric-card"><div className="metric-label">Étapes</div><div className="metric-value">{route.stops.length}</div></div>
        <div className="metric-card"><div className="metric-label">Distance totale</div><div className="metric-value">{route.totalKm.toFixed(1)} km</div></div>
        <div className="metric-card"><div className="metric-label">Temps de route</div><div className="metric-value">{Math.floor(route.driveMinutes / 60)}h{String(route.driveMinutes % 60).padStart(2, '0')}</div></div>
        <div className="metric-card"><div className="metric-label">Gain vs ordre initial</div><div className="metric-value" style={{ color: gain > 0 ? 'hsl(var(--success))' : undefined }}>{gain}%</div></div>
      </div>

      {!start && (
        <div style={{ marginBottom: 14, padding: 12, background: 'hsl(var(--surface2))', borderRadius: 8, fontSize: 13, color: 'hsl(var(--text2))' }}>
          📍 Aucune position en direct pour ce technicien : la tournée démarre de la première étape. Activez le partage de position sur la carte temps réel pour un calcul au départ du terrain.
        </div>
      )}

      {missing.length > 0 && (
        <div style={{ marginBottom: 14, padding: 12, background: 'hsl(var(--surface2))', borderRadius: 8, fontSize: 13, color: 'hsl(var(--text2))' }}>
          ⚠️ {missing.length} intervention(s) sans coordonnées client et donc exclues du calcul : {missing.map(m => m.clients?.raison_sociale || m.title).join(', ')}. Renseignez la latitude et la longitude sur la fiche client.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 16, alignItems: 'stretch' }}>
        <div className="g-card" style={{ padding: 0, overflow: 'auto', maxHeight: 560 }}>
          <div style={{ padding: '14px 16px', fontWeight: 600, fontSize: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            Ordre de passage
            {route.stops.length > 0 && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-ghost btn-sm" onClick={openMaps}>🗺️ Itinéraire</button>
                <button className="btn btn-primary btn-sm" onClick={applyOrder}>Appliquer</button>
              </div>
            )}
          </div>
          {route.stops.length === 0 ? (
            <div style={{ padding: '0 16px 18px', fontSize: 13, color: 'hsl(var(--text3))' }}>
              Aucune intervention localisable pour cette date.
            </div>
          ) : route.stops.map((s, k) => (
            <div key={s.id} style={{ padding: '10px 16px', borderTop: '1px solid hsl(var(--border))', display: 'flex', gap: 10 }}>
              <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'hsl(var(--primary))', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{k + 1}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{s.label}</div>
                <div style={{ fontSize: 12, color: 'hsl(var(--text3))' }}>{s.sub}</div>
                <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginTop: 2 }}>
                  {k === 0 && !start ? 'Point de départ' : `+ ${route.legs[k].toFixed(1)} km`}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="g-card" style={{ padding: 0, overflow: 'hidden', minHeight: 480 }}>
          <MapContainer center={center} zoom={12} style={{ height: '100%', minHeight: 480, width: '100%' }}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {polyline.length > 1 && <Polyline positions={polyline} pathOptions={{ color: '#4f8ef7', weight: 4, opacity: 0.8 }} />}
            {start && (
              <Marker position={[start.lat, start.lng]} icon={numberedIcon(0, '#16a34a')}>
                <Popup>Départ — position du technicien</Popup>
              </Marker>
            )}
            {route.stops.map((s, k) => (
              <Marker key={s.id} position={[s.lat, s.lng]} icon={numberedIcon(k + 1, '#4f8ef7')}>
                <Popup>
                  <div style={{ fontWeight: 600 }}>{k + 1}. {s.label}</div>
                  <div style={{ fontSize: 12, color: '#666' }}>{s.sub}</div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>
    </div>
  );
};

export default RouteOptimizer;
