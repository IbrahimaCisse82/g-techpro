import React, { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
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

  const handleLogin = async () => {
    if (!email.trim()) { setErr('Email requis'); return; }
    if (!pass.trim()) { setErr('Mot de passe requis'); return; }
    setLoading(true); setErr('');
    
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
        <div className="login-subtitle">Plateforme de gestion multi-tenant</div>
        
        {isSignUp && (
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
        <div className="form-group">
          <label className="form-label">Mot de passe</label>
          <input className="form-input" type="password" placeholder="••••••••"
            value={pass} onChange={e => setPass(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogin()} />
        </div>
        {err && (
          <div style={{ background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.2)', borderRadius: 7, padding: '9px 12px', fontSize: 13, color: 'hsl(var(--destructive))', marginBottom: 12 }}>
            {err}
          </div>
        )}
        <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '10px 0', marginBottom: 12 }}
          onClick={handleLogin} disabled={loading}>
          {loading ? (isSignUp ? 'Création...' : 'Connexion...') : (isSignUp ? 'Créer un compte' : 'Se connecter')}
        </button>
        <div style={{ textAlign: 'center', fontSize: 13 }}>
          <button 
            style={{ background: 'none', border: 'none', color: 'hsl(var(--primary))', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}
            onClick={() => { setIsSignUp(!isSignUp); setErr(''); }}>
            {isSignUp ? 'Déjà un compte ? Se connecter' : 'Pas de compte ? S\'inscrire'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
