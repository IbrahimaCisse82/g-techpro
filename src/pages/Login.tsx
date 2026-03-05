import React, { useState } from 'react';
import { MOCK, type User } from '@/data/mock';
import { toast } from '@/lib/toast';

interface LoginPageProps {
  onLogin: (user: User) => void;
}

const DEMOS = [
  { email: 'superadmin@gtechpro.fr', label: 'Sophie Martin', sub: 'Super Admin · G-TechPro', color: '#6366F1' },
  { email: 'chef@electropro.fr', label: 'Jean Dupont', sub: 'Admin · ElectroPro', color: '#4F8EF7' },
  { email: 'tech1@electropro.fr', label: 'Marc Lebrun', sub: 'Technicien · ElectroPro', color: '#F59E0B' },
  { email: 'assistante@electropro.fr', label: 'Amina Diallo', sub: 'Assistante · ElectroPro', color: '#10B981' },
];

const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);

  const loginDemo = async (d: typeof DEMOS[0]) => {
    setDemoLoading(d.email);
    setErr('');
    await new Promise(r => setTimeout(r, 300));
    const u = MOCK.users.find(x => x.email === d.email);
    if (u) {
      toast.success('Bienvenue, ' + u.first_name + ' !');
      onLogin(u);
    } else {
      setErr('Profil démo introuvable');
    }
    setDemoLoading(null);
  };

  const login = async () => {
    if (!email.trim()) { setErr('Email requis'); return; }
    setLoading(true); setErr('');
    await new Promise(r => setTimeout(r, 400));
    const mockUser = MOCK.users.find(u => u.email === email.trim().toLowerCase());
    if (mockUser) {
      toast.success('Bienvenue, ' + mockUser.first_name + ' !');
      onLogin(mockUser);
    } else {
      setErr('Email ou mot de passe incorrect');
    }
    setLoading(false);
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-title">G-TechPro</div>
        <div className="login-subtitle">Plateforme de gestion multi-tenant</div>
        <div className="form-group">
          <label className="form-label">Email</label>
          <input className="form-input" type="email" placeholder="votre@email.com"
            value={email} onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && login()} />
        </div>
        <div className="form-group">
          <label className="form-label">Mot de passe</label>
          <input className="form-input" type="password" placeholder="••••••••"
            value={pass} onChange={e => setPass(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && login()} />
        </div>
        {err && (
          <div style={{ background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.2)', borderRadius: 7, padding: '9px 12px', fontSize: 13, color: 'hsl(var(--destructive))', marginBottom: 12 }}>
            {err}
          </div>
        )}
        <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '10px 0', marginBottom: 20 }}
          onClick={login} disabled={loading}>
          {loading ? 'Connexion...' : 'Se connecter'}
        </button>
        <div style={{ color: 'hsl(var(--text3))', fontSize: 11.5, textAlign: 'center', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '.8px' }}>
          Accès rapide — Sandbox
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {DEMOS.map(d => (
            <button key={d.email} className="demo-btn" onClick={() => loginDemo(d)}
              disabled={demoLoading === d.email}
              style={{ opacity: demoLoading && demoLoading !== d.email ? .5 : 1 }}>
              {demoLoading === d.email ? (
                <div style={{ width: 10, height: 10, borderRadius: '50%', border: `2px solid ${d.color}`, borderTopColor: 'transparent', animation: 'spin .7s linear infinite', flexShrink: 0 }} />
              ) : (
                <div className="demo-dot" style={{ background: d.color }} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="demo-name">{d.label}</div>
                <div className="demo-role">{d.sub}</div>
              </div>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))', flexShrink: 0 }}>
                {demoLoading === d.email ? '...' : '→'}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
