import React, { useState, useEffect, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fAgo } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';

interface Props { user: AppUser; }

interface TechLocation {
  user_id: string; company_id: string; latitude: number; longitude: number;
  accuracy: number | null; is_sharing: boolean; updated_at: string;
  profile?: { first_name: string; last_name: string };
}

// Fix leaflet default marker icons
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const LiveMapPage: React.FC<Props> = ({ user }) => {
  const [locs, setLocs] = useState<TechLocation[]>([]);
  const [profiles, setProfiles] = useState<Record<string, { first_name: string; last_name: string }>>({});
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const isTech = user.role === 'technicien';

  const load = useCallback(async () => {
    const [l, p] = await Promise.all([
      supabase.from('technician_locations' as any).select('*'),
      supabase.from('profiles').select('user_id, first_name, last_name'),
    ]);
    setLocs((l.data as unknown as TechLocation[]) || []);
    const map: Record<string, { first_name: string; last_name: string }> = {};
    (p.data || []).forEach(pr => { map[pr.user_id] = { first_name: pr.first_name, last_name: pr.last_name }; });
    setProfiles(map);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase.channel('tech-locs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'technician_locations' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  const startSharing = useCallback(() => {
    if (!navigator.geolocation) { toast.error('Géolocalisation non supportée'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise'); return; }
    setSharing(true);
    toast.success('📍 Partage de position activé');
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        await supabase.from('technician_locations' as any).upsert({
          user_id: user.user_id, company_id: user.company_id,
          latitude: pos.coords.latitude, longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy, is_sharing: true, updated_at: new Date().toISOString(),
        });
      },
      (err) => { toast.error('Erreur GPS : ' + err.message); setSharing(false); },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  }, [user]);

  const stopSharing = useCallback(async () => {
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    watchIdRef.current = null;
    setSharing(false);
    await supabase.from('technician_locations' as any).delete().eq('user_id', user.user_id);
    toast.info('Partage arrêté');
    load();
  }, [user.user_id, load]);

  useEffect(() => () => { if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current); }, []);

  if (loading) return <Loader />;

  const center: [number, number] = locs.length > 0
    ? [locs[0].latitude, locs[0].longitude]
    : [12.6392, -8.0029]; // Bamako fallback

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Carte temps réel</div>
          <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 4 }}>{locs.length} technicien(s) en ligne</div>
        </div>
        {isTech && (
          sharing
            ? <button className="btn btn-sm" style={{ background: 'hsl(var(--destructive))', color: '#fff' }} onClick={stopSharing}><Ico n="x" size={13} /> Arrêter le partage</button>
            : <button className="btn btn-primary btn-sm" onClick={startSharing}><Ico n="pin" size={13} /> Partager ma position</button>
        )}
      </div>

      <div className="g-card" style={{ padding: 0, overflow: 'hidden', height: 'calc(100vh - 220px)', minHeight: 400 }}>
        <MapContainer center={center} zoom={12} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {locs.map(l => {
            const p = profiles[l.user_id];
            const name = p ? `${p.first_name} ${p.last_name}` : 'Technicien';
            return (
              <Marker key={l.user_id} position={[l.latitude, l.longitude]}>
                <Popup>
                  <div style={{ fontWeight: 600 }}>{name}</div>
                  <div style={{ fontSize: 12, color: '#666' }}>Mis à jour : {fAgo(l.updated_at)}</div>
                  {l.accuracy && <div style={{ fontSize: 11, color: '#888' }}>Précision : ±{Math.round(l.accuracy)}m</div>}
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      {locs.length === 0 && (
        <div style={{ marginTop: 16, padding: 16, background: 'hsl(var(--surface2))', borderRadius: 8, fontSize: 13, color: 'hsl(var(--text2))' }}>
          {isTech ? '📍 Cliquez sur "Partager ma position" pour apparaître sur la carte.' : '⏳ Aucun technicien ne partage sa position pour le moment.'}
        </div>
      )}
    </div>
  );
};

export default LiveMapPage;