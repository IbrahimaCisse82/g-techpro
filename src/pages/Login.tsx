import React, { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import { toast } from '@/lib/toast';

const LoginPage: React.FC = () => {
  const { signIn, signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const handleGoogle = async () => {
    setLoading(true); setErr('');
    const result = await lovable.auth.signInWithOAuth('google', { redirect_uri: window.location.origin });
    if (result.error) { setErr('Erreur Google : ' + (result.error as any).message); setLoading(false); return; }
    if (result.redirected) return;
    toast.success('Bienvenue !');
    setLoading(false);
  };

  const handleLogin = async () => {
    if (!email.trim()) { setErr('Email requis'); return; }
    if (!isForgot && !pass.trim()) { setErr('Mot de passe requis'); return; }
    setLoading(true); setErr('');

    if (isForgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) setErr(error.message);
      else { setForgotSent(true); toast.success('Email de réinitialisation envoyé !'); }
      setLoading(false);
      return;
    }
    
    if (isSignUp) {
      const { error } = await signUp(email.trim(), pass, { first_name: firstName, last_name: lastName });
      if (error) setErr(error);
      else toast.success('Compte créé ! Bienvenue !');
    } else {
      const { error } = await signIn(email.trim(), pass);
      if (error) setErr('Email ou mot de passe incorrect');
      else toast.success('Bienvenue !');
    }
    setLoading(false);
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-title">G-TechPro</div>
        <div className="login-subtitle">
          {isForgot ? 'Réinitialisation du mot de passe' : 'Plateforme de gestion multi-tenant'}
        </div>
        
        {isForgot && forgotSent ? (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>✉️</div>
            <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 8 }}>Email envoyé !</div>
            <div style={{ color: 'hsl(var(--text2))', fontSize: 13, marginBottom: 16 }}>
              Consultez votre boîte mail et cliquez sur le lien pour réinitialiser votre mot de passe.
            </div>
            <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => { setIsForgot(false); setForgotSent(false); }}>
              ← Retour à la connexion
            </button>
          </div>
        ) : (
          <>
            {isSignUp && !isForgot && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Prénom</label>
                  <input className="form-input" placeholder="Prénom" value={firstName} onChange={e => setFirstName(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Nom</label>
                  <input className="form-input" placeholder="Nom" value={lastName} onChange={e => setLastName(e.target.value)} />
                </div>
              </div>
            )}
            
            <div className="form-group">
              <label className="form-label">Email</label>
              <input className="form-input" type="email" placeholder="votre@email.com"
                value={email} onChange={e => setEmail(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleLogin()} />
            </div>
            {!isForgot && (
              <div className="form-group">
                <label className="form-label">Mot de passe</label>
                <input className="form-input" type="password" placeholder="••••••••"
                  value={pass} onChange={e => setPass(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleLogin()} />
              </div>
            )}
            {err && (
              <div style={{ background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.2)', borderRadius: 7, padding: '9px 12px', fontSize: 13, color: 'hsl(var(--destructive))', marginBottom: 12 }}>
                {err}
              </div>
            )}
            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '10px 0', marginBottom: 12 }}
              onClick={handleLogin} disabled={loading}>
              {loading
                ? (isForgot ? 'Envoi...' : isSignUp ? 'Création...' : 'Connexion...')
                : (isForgot ? 'Envoyer le lien' : isSignUp ? 'Créer un compte' : 'Se connecter')}
            </button>

            {!isForgot && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0 12px', color: 'hsl(var(--text2))', fontSize: 12 }}>
                  <div style={{ flex: 1, height: 1, background: 'hsl(var(--border))' }} />
                  ou
                  <div style={{ flex: 1, height: 1, background: 'hsl(var(--border))' }} />
                </div>
                <button
                  style={{
                    width: '100%', padding: '10px 0', marginBottom: 12,
                    background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))',
                    borderRadius: 8, color: 'hsl(var(--foreground))', fontWeight: 600, fontSize: 13,
                    cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                  }}
                  disabled={loading}
                  onClick={handleGoogle}
                  type="button"
                >
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8a12 12 0 1 1 0-24c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 1 0 24 44c11 0 20-8.9 20-20 0-1.3-.1-2.4-.4-3.5z"/>
                    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z"/>
                    <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.3A12 12 0 0 1 12.7 28l-6.6 5A20 20 0 0 0 24 44z"/>
                    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4 5.5l6.3 5.3C37.3 41 44 36 44 24c0-1.3-.1-2.4-.4-3.5z"/>
                  </svg>
                  Continuer avec Google
                </button>
              </>
            )}

            {!isSignUp && !isForgot && (
              <button
                style={{
                  width: '100%', padding: '10px 0', marginBottom: 12,
                  background: 'linear-gradient(135deg, rgba(99,102,241,.15), rgba(79,142,247,.15))',
                  border: '1px solid rgba(99,102,241,.3)', borderRadius: 8,
                  color: 'hsl(var(--accent))', fontWeight: 600, fontSize: 13,
                  cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                }}
                disabled={loading}
                onClick={async () => {
                  setLoading(true); setErr('');
                  const demoEmail = 'demo@gtechpro.com';
                  const demoPass = 'GtechPr0!Demo2026';
                  let res = await signIn(demoEmail, demoPass);
                  if (res.error) {
                    // Auto-create demo account
                    const { error: signUpErr } = await supabase.auth.signUp({
                      email: demoEmail,
                      password: demoPass,
                      options: { data: { first_name: 'Admin', last_name: 'Démo', company_id: 'a0000000-0000-0000-0000-000000000001', role: 'super_admin' } },
                    });
                    if (signUpErr) { setErr(signUpErr.message); setLoading(false); return; }
                    // Sign out then sign in fresh
                    await supabase.auth.signOut();
                    res = await signIn(demoEmail, demoPass);
                    if (res.error) { setErr('Erreur de connexion démo'); setLoading(false); return; }
                  }
                  toast.success('Bienvenue en mode démo !');
                  setLoading(false);
                }}
              >
                🚀 Accès Démo (Admin)
              </button>
            )}

            <div style={{ textAlign: 'center', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {!isForgot && (
                <button 
                  style={{ background: 'none', border: 'none', color: 'hsl(var(--text2))', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12 }}
                  onClick={() => { setIsForgot(true); setErr(''); }}>
                  Mot de passe oublié ?
                </button>
              )}
              <button 
                style={{ background: 'none', border: 'none', color: 'hsl(var(--primary))', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}
                onClick={() => { setIsSignUp(!isSignUp); setIsForgot(false); setErr(''); setForgotSent(false); }}>
                {isForgot ? '← Retour à la connexion' : isSignUp ? 'Déjà un compte ? Se connecter' : 'Pas de compte ? S\'inscrire'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
