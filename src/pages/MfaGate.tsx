import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/lib/toast';
import Loader from '@/components/Loader';

type Mode = 'loading' | 'challenge' | 'enroll' | 'done';

interface Props { onReady: () => void; onSignOut: () => void; }

const MfaGate: React.FC<Props> = ({ onReady, onSignOut }) => {
  const [mode, setMode] = useState<Mode>('loading');
  const [factorId, setFactorId] = useState<string>('');
  const [challengeId, setChallengeId] = useState<string>('');
  const [qr, setQr] = useState<string>('');
  const [secret, setSecret] = useState<string>('');
  const [code, setCode] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const initRan = useRef(false);

  useEffect(() => {
    if (initRan.current) return;
    initRan.current = true;
    (async () => {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === 'aal2') { onReady(); return; }

      const { data: factors, error } = await supabase.auth.mfa.listFactors();
      if (error) { toast.error(error.message); setMode('enroll'); return; }

      const totp = factors?.totp || [];
      const verified = totp.find(f => f.status === 'verified');
      if (verified) {
        // Need challenge
        const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId: verified.id });
        if (chErr) { toast.error(chErr.message); return; }
        setFactorId(verified.id);
        setChallengeId(ch.id);
        setMode('challenge');
      } else {
        // Need enroll — clean any unverified factor first
        const pending = totp.find(f => f.status !== 'verified');
        if (pending) await supabase.auth.mfa.unenroll({ factorId: pending.id });
        const { data: en, error: enErr } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'G-TechPro ' + Date.now() });
        if (enErr || !en) { toast.error(enErr?.message || 'Erreur enrôlement'); return; }
        setFactorId(en.id);
        setQr(en.totp.qr_code);
        setSecret(en.totp.secret);
        setMode('enroll');
      }
    })();
  }, [onReady]);

  const verifyChallenge = async () => {
    if (!code || code.length < 6) { toast.error('Code à 6 chiffres requis'); return; }
    setBusy(true);
    const { error } = await supabase.auth.mfa.verify({ factorId, challengeId, code });
    setBusy(false);
    if (error) { toast.error(error.message); setCode(''); return; }
    toast.success('Authentification 2FA validée');
    onReady();
  };

  const verifyEnroll = async () => {
    if (!code || code.length < 6) { toast.error('Code à 6 chiffres requis'); return; }
    setBusy(true);
    const { data: ch, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
    if (chErr || !ch) { setBusy(false); toast.error(chErr?.message || 'Erreur'); return; }
    const { error } = await supabase.auth.mfa.verify({ factorId, challengeId: ch.id, code });
    setBusy(false);
    if (error) { toast.error(error.message); setCode(''); return; }
    await supabase.from('profiles').update({ two_fa_enabled: true }).eq('user_id', (await supabase.auth.getUser()).data.user!.id);
    toast.success('2FA activée avec succès 🔒');
    onReady();
  };

  if (mode === 'loading') return <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Loader /></div>;

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'hsl(var(--bg))', padding: 20 }}>
      <div className="g-card" style={{ maxWidth: 440, width: '100%', padding: 28 }}>
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🔒</div>
          <h1 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.4px', marginBottom: 4 }}>
            {mode === 'enroll' ? 'Activer la 2FA' : 'Vérification à 2 facteurs'}
          </h1>
          <p style={{ fontSize: 13, color: 'hsl(var(--text3))' }}>
            {mode === 'enroll'
              ? 'Cette étape est obligatoire pour sécuriser votre compte.'
              : 'Saisissez le code à 6 chiffres de votre application d\'authentification.'}
          </p>
        </div>

        {mode === 'enroll' && (
          <>
            <ol style={{ fontSize: 13, color: 'hsl(var(--text2))', paddingLeft: 18, marginBottom: 16, lineHeight: 1.7 }}>
              <li>Installez <strong>Google Authenticator</strong>, <strong>Authy</strong> ou <strong>1Password</strong>.</li>
              <li>Scannez le QR code ci-dessous.</li>
              <li>Saisissez le code à 6 chiffres généré.</li>
            </ol>
            <div style={{ background: '#fff', padding: 12, borderRadius: 12, display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              {qr && <img src={qr} alt="QR Code TOTP" style={{ width: 200, height: 200 }} />}
            </div>
            <div style={{ fontSize: 11, textAlign: 'center', color: 'hsl(var(--text3))', marginBottom: 16, fontFamily: 'monospace', wordBreak: 'break-all' }}>
              Clé secrète : <strong style={{ color: 'hsl(var(--text1))' }}>{secret}</strong>
            </div>
          </>
        )}

        <input
          className="form-input"
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
          style={{ textAlign: 'center', fontSize: 22, letterSpacing: 6, fontFamily: 'monospace', marginBottom: 14 }}
        />

        <button
          className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center' }}
          disabled={busy || code.length < 6}
          onClick={mode === 'enroll' ? verifyEnroll : verifyChallenge}
        >
          {busy ? '⏳ Vérification…' : mode === 'enroll' ? 'Activer la 2FA' : 'Valider'}
        </button>

        <button
          className="btn btn-ghost btn-sm"
          style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
          onClick={onSignOut}
        >
          Se déconnecter
        </button>
      </div>
    </div>
  );
};

export default MfaGate;