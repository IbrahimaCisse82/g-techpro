import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface Plan {
  id: string;
  name: string;
  max_users: number | null;
  max_interventions_per_month: number | null;
  max_storage_gb: number | null;
}

interface Props { onLogin: () => void; }

const FEATURES = [
  { icon: '🔧', title: 'Interventions & rapports', desc: 'Demandes, diagnostics, dépannages, photos et signature client sur le terrain.' },
  { icon: '🗓️', title: 'Planning intelligent', desc: 'Calendrier drag & drop, indisponibilités des techniciens et contrats récurrents automatisés.' },
  { icon: '🧾', title: 'Devis & factures', desc: 'Numérotation légale, validation en ligne par le client, PDF généré côté serveur.' },
  { icon: '💰', title: 'Trésorerie & dépenses', desc: 'Comptes, encaissements, rapprochement automatique des factures et export comptable FEC.' },
  { icon: '📦', title: 'Stock & achats', desc: 'Pièces détachées, alertes de seuil, bons de commande fournisseurs et entrées de stock.' },
  { icon: '📍', title: 'Terrain en temps réel', desc: 'Carte live des techniciens, mode hors-ligne PWA et notifications push instantanées.' },
];

const LandingPage: React.FC<Props> = ({ onLogin }) => {
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('subscription_plans')
        .select('id, name, max_users, max_interventions_per_month, max_storage_gb')
        .eq('is_active', true)
        .order('max_users');
      setPlans((data || []) as Plan[]);
    })();
  }, []);

  const q = (n: number | null) => (n == null || n >= 999999 ? 'Illimité' : String(n));

  return (
    <div style={{ minHeight: '100dvh', background: 'hsl(var(--bg))', color: 'hsl(var(--text1))', overflowY: 'auto' }}>
      {/* Header */}
      <header className="lp-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 32px', borderBottom: '1px solid hsl(var(--border))', position: 'sticky', top: 0, background: 'hsl(var(--bg) / 0.85)', backdropFilter: 'blur(12px)', zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 24 }}>🔧</span>
          <div>
            <div style={{ fontWeight: 800, letterSpacing: -0.4 }}>G-TechPro</div>
            <div className="lp-sub" style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>Plateforme SaaS de gestion technique</div>
          </div>
        </div>
        <nav className="lp-nav" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <a className="lp-link" href="#fonctionnalites" style={{ fontSize: 14, color: 'hsl(var(--text2))' }}>Fonctionnalités</a>
          <a className="lp-link" href="#tarifs" style={{ fontSize: 14, color: 'hsl(var(--text2))' }}>Tarifs</a>
          <button className="btn btn-primary" onClick={onLogin}>Se connecter</button>
        </nav>
      </header>

      {/* Hero */}
      <section className="lp-hero" style={{ maxWidth: 1080, margin: '0 auto', padding: '80px 32px 56px', textAlign: 'center' }}>
        <div style={{ display: 'inline-block', padding: '6px 14px', borderRadius: 999, border: '1px solid hsl(var(--success) / 0.4)', color: 'hsl(var(--success))', fontSize: 12, fontWeight: 700, marginBottom: 20 }}>
          🎁 Toutes les offres sont gratuites pendant la phase de lancement
        </div>
        <h1 className="lp-h1" style={{ fontSize: 'clamp(30px, 7vw, 52px)', lineHeight: 1.08, fontWeight: 800, letterSpacing: -1.6, margin: 0 }}>
          Pilotez vos interventions, vos équipes et votre facturation
        </h1>
        <p style={{ fontSize: 18, color: 'hsl(var(--text2))', maxWidth: 620, margin: '20px auto 32px' }}>
          G-TechPro réunit demandes clients, planning, rapports terrain, devis, factures et trésorerie dans une seule plateforme multi-entreprises.
        </p>
        <div className="lp-cta" style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" style={{ padding: '12px 24px', fontSize: 15 }} onClick={onLogin}>Accéder à la plateforme</button>
          <a className="btn btn-secondary" style={{ padding: '12px 24px', fontSize: 15 }} href="#tarifs">Voir les offres</a>
        </div>
      </section>

      {/* Features */}
      <section id="fonctionnalites" className="lp-section" style={{ maxWidth: 1080, margin: '0 auto', padding: '32px' }}>
        <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>Tout le métier, au même endroit</h2>
        <p style={{ color: 'hsl(var(--text3))', marginBottom: 28 }}>Du premier appel client jusqu'à l'encaissement de la facture.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {FEATURES.map(f => (
            <div key={f.title} className="card" style={{ padding: 20 }}>
              <div style={{ fontSize: 26, marginBottom: 10 }}>{f.icon}</div>
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>{f.title}</h3>
              <p style={{ fontSize: 14, color: 'hsl(var(--text2))', margin: 0 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="tarifs" className="lp-section" style={{ maxWidth: 1080, margin: '0 auto', padding: '56px 32px' }}>
        <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>Offres & quotas</h2>
        <p style={{ color: 'hsl(var(--text3))', marginBottom: 28 }}>
          Aucune facturation pour le moment : chaque offre est <strong style={{ color: 'hsl(var(--success))' }}>100 % gratuite</strong>. Seuls les quotas d'usage diffèrent.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          {plans.map((p, i) => (
            <div key={p.id} className="card" style={{ padding: 24, border: i === 1 ? '1px solid hsl(var(--primary))' : undefined }}>
              {i === 1 && <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 8 }}>RECOMMANDÉ</div>}
              <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>{p.name}</h3>
              <div style={{ fontSize: 30, fontWeight: 800, color: 'hsl(var(--success))' }}>Gratuit</div>
              <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginBottom: 16 }}>pendant la phase de lancement</div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: 14, color: 'hsl(var(--text2))', display: 'grid', gap: 8 }}>
                <li>✅ {q(p.max_users)} utilisateurs</li>
                <li>✅ {q(p.max_interventions_per_month)} interventions / mois</li>
                <li>✅ {q(p.max_storage_gb)} Go de stockage</li>
                <li>✅ Toutes les fonctionnalités incluses</li>
              </ul>
              <button className="btn btn-primary" style={{ width: '100%', marginTop: 20 }} onClick={onLogin}>Commencer</button>
            </div>
          ))}
          {plans.length === 0 && <div className="card" style={{ padding: 24, color: 'hsl(var(--text3))' }}>Offres en cours de publication…</div>}
        </div>
      </section>

      <footer style={{ borderTop: '1px solid hsl(var(--border))', padding: '24px 32px', textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>
        © {new Date().getFullYear()} G-TechPro — Gestion technique, planning et facturation.
      </footer>
    </div>
  );
};

export default LandingPage;
