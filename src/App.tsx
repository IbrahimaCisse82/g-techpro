import React, { useState, useRef, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { AuthProvider, useAuth, type AppUser } from '@/hooks/useAuth';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Toasts from '@/components/Toasts';
import Loader from '@/components/Loader';
import LoginPage from '@/pages/Login';
import Dashboard from '@/pages/Dashboard';
import ClientsPage from '@/pages/Clients';
import InterventionsPage from '@/pages/Interventions';
import DocumentsPage from '@/pages/Documents';
import CalendarPage from '@/pages/CalendarPage';
import FinancePage from '@/pages/Finance';
import MessagesPage from '@/pages/Messages';
import UsersPage from '@/pages/Users';
import CompaniesPage from '@/pages/Companies';
import ActivityLogPage from '@/pages/ActivityLog';
import IntegrityPage from '@/pages/Integrity';
import DemandesPage from '@/pages/Demandes';
import ValidateDevisPage from '@/pages/ValidateDevis';
import StockPage from '@/pages/Stock';
import ContractsPage from '@/pages/Contracts';
import LiveMapPage from '@/pages/LiveMap';
import RouteOptimizerPage from '@/pages/RouteOptimizer';
import SatisfactionPage from '@/pages/Satisfaction';
import UnavailabilitiesPage from '@/pages/Unavailabilities';
import TreasuryPage from '@/pages/Treasury';
import ExpensesPage from '@/pages/Expenses';
import FinancialDashboard from '@/pages/FinancialDashboard';
import TechMobile from '@/pages/TechMobile';
import MfaGate from '@/pages/MfaGate';
import ClientPortal from '@/pages/ClientPortal';
import SignaturesAdmin from '@/pages/SignaturesAdmin';
import CronLogsAdmin from '@/pages/CronLogsAdmin';
import RemindersAdmin from '@/pages/RemindersAdmin';
import PurchaseOrdersPage from '@/pages/PurchaseOrders';
import SuppliersPage from '@/pages/Suppliers';
import SubscriptionsPage from '@/pages/Subscriptions';
import MyPlanPage from '@/pages/MyPlan';
import QuotaAlertsPage from '@/pages/QuotaAlerts';
import UpgradePlanPage from '@/pages/UpgradePlan';
import LandingPage from '@/pages/Landing';
import BackofficePage from '@/pages/Backoffice';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useIsMobile } from '@/hooks/use-mobile';

type PageId = 'dashboard' | 'companies' | 'backoffice' | 'clients' | 'demandes' | 'interventions' | 'documents' | 'calendar' | 'finance' | 'messages' | 'users' | 'activity' | 'integrity' | 'stock' | 'contracts' | 'livemap' | 'tournees' | 'satisfaction' | 'unavail' | 'treasury' | 'expenses' | 'findash' | 'signatures' | 'cronlogs' | 'reminders' | 'purchases' | 'suppliers' | 'subscriptions' | 'myplan' | 'quotas' | 'upgrade';

interface NavItem { id: PageId; icon: string; label: string; sec: string; }

type NotificationRow = Tables<'notifications'>;
interface SearchResult { icon: string; label: string; sub?: string | null; type: string; page: PageId }

const AppContent: React.FC = () => {
  const { user, loading, signOut, switchCompany } = useAuth();
  const isMobile = useIsMobile();
  const [forceDesktop, setForceDesktop] = useState(false);
  const [mfaPassed, setMfaPassed] = useState(false);
  const [mfaChecked, setMfaChecked] = useState(false);
  const [page, setPage] = useState<PageId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 900);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQ, setSearchQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const searchRef = useRef<HTMLDivElement>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [showLogin, setShowLogin] = useState(false);
  const { supported: pushSupported, permission: pushPerm, subscribe: subscribePush } = usePushNotifications(user?.user_id || null, user?.company_id || null);

  useEffect(() => {
    if (user && pushSupported && pushPerm === 'default') {
      // Auto-prompt techniciens at first login (others can opt-in via UI later)
      if (user.role === 'technicien') {
        const t = setTimeout(() => { subscribePush(); }, 3000);
        return () => clearTimeout(t);
      }
    }
  }, [user, pushSupported, pushPerm, subscribePush]);

  // Re-check MFA whenever the user identity changes
  useEffect(() => {
    if (!user) { setMfaPassed(false); setMfaChecked(false); return; }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (cancelled) return;
      setMfaPassed(data?.currentLevel === 'aal2');
      setMfaChecked(true);
    })();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    const on = () => setIsOffline(false);
    const off = () => setIsOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchNotifs = async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);
      if (data) {
        setNotifications(data);
        setUnreadCount(data.filter(n => !n.is_read).length);
      }
    };
    fetchNotifs();

    // Realtime subscription
    const channel = supabase
      .channel('notifs-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const newNotif = payload.new as NotificationRow;
          setNotifications(prev => [newNotif, ...prev].slice(0, 30));
          setUnreadCount(prev => prev + 1);
          toast.info(newNotif.title || 'Nouvelle notification');
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  useEffect(() => {
    if (!searchQ.trim() || !user) { setSearchResults([]); setSearchOpen(false); return; }
    const q = searchQ.toLowerCase();
    const doSearch = async () => {
      const results: SearchResult[] = [];
      const { data: clients } = await supabase
        .from('clients')
        .select('id, raison_sociale, city')
        .ilike('raison_sociale', `%${q}%`)
        .limit(3);
      clients?.forEach(c => results.push({ icon: '🏢', label: c.raison_sociale, sub: c.city, type: 'Client', page: 'clients' }));
      const { data: ints } = await supabase
        .from('interventions')
        .select('id, title, clients(raison_sociale)')
        .ilike('title', `%${q}%`)
        .limit(2);
      ints?.forEach(i => results.push({ icon: '🔧', label: i.title, sub: i.clients?.raison_sociale, type: 'Intervention', page: 'interventions' }));
      setSearchResults(results.slice(0, 8));
      setSearchOpen(results.length > 0);
    };
    const t = setTimeout(doSearch, 300);
    return () => clearTimeout(t);
  }, [searchQ, user]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);

  const navTo = (pg: PageId) => { setPage(pg); if (typeof window !== 'undefined' && window.innerWidth <= 900) setSidebarCollapsed(true); };

  if (loading) return <div className="flex items-center justify-center h-dvh"><Loader /></div>;

  // Public devis validation page
  if (window.location.search.includes('token=') && window.location.pathname === '/validate-devis') {
    return <><ValidateDevisPage /><Toasts /></>;
  }
  // Public client portal
  if (window.location.pathname === '/portal' || window.location.pathname.startsWith('/portal/')) {
    return <ClientPortal />;
  }
  // Also check for hash-based routing
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.has('token')) {
    return <><ValidateDevisPage /><Toasts /></>;
  }

  if (!user) {
    if (!showLogin) return <><LandingPage onLogin={() => setShowLogin(true)} /><Toasts /></>;
    return <><LoginPage /><Toasts /></>;
  }

  // MFA gate (mandatory for all roles)
  if (!mfaChecked) return <div className="flex items-center justify-center h-dvh"><Loader /></div>;
  if (!mfaPassed) return <><MfaGate onReady={() => setMfaPassed(true)} onSignOut={signOut} /><Toasts /></>;

  // Mobile technician view (PWA-friendly) — bypasses the desktop shell
  if (user.role === 'technicien' && isMobile && !forceDesktop) {
    return <><TechMobile user={user} onOpenDesktop={() => setForceDesktop(true)} /><Toasts /></>;
  }

  const isSuper = user.role === 'super_admin';
  const isTech = user.role === 'technicien';
  const isAssistant = user.role === 'assistant';
  const isAdmin = user.role === 'admin_entreprise';

  const NAV: NavItem[] = [
    { id: 'dashboard', icon: 'dashboard', label: 'Tableau de bord', sec: 'Principal' },
    ...(isSuper ? [{ id: 'companies' as PageId, icon: 'companies', label: 'Entreprises', sec: 'Principal' }] : []),
    ...(isSuper ? [{ id: 'backoffice' as PageId, icon: 'dashboard', label: 'Backoffice global', sec: 'Principal' }] : []),
    ...(isSuper ? [{ id: 'subscriptions' as PageId, icon: 'finance', label: 'Abonnements', sec: 'Principal' }] : []),
    ...(!isTech ? [{ id: 'clients' as PageId, icon: 'clients', label: 'Clients', sec: 'Gestion' }] : []),
    { id: 'demandes' as PageId, icon: 'inbox', label: 'Demandes', sec: 'Gestion' },
    { id: 'interventions', icon: 'interventions', label: 'Interventions', sec: 'Gestion' },
    ...(!isTech ? [{ id: 'documents' as PageId, icon: 'documents', label: 'Documents', sec: 'Gestion' }] : []),
    { id: 'calendar', icon: 'calendar', label: 'Planning', sec: 'Gestion' },
    { id: 'livemap' as PageId, icon: 'pin', label: 'Carte temps réel', sec: 'Gestion' },
    { id: 'tournees' as PageId, icon: 'pin', label: 'Tournées', sec: 'Gestion' },
    { id: 'unavail' as PageId, icon: 'calendar', label: 'Indisponibilités', sec: 'Gestion' },
    ...(!isTech ? [{ id: 'satisfaction' as PageId, icon: 'activity', label: 'Satisfaction', sec: 'Gestion' }] : []),
    ...(!isTech ? [{ id: 'contracts' as PageId, icon: 'refresh', label: 'Contrats', sec: 'Gestion' }] : []),
    ...(!isTech ? [{ id: 'stock' as PageId, icon: 'box', label: 'Stock', sec: 'Gestion' }] : []),
    ...(!isTech && !isAssistant ? [{ id: 'finance' as PageId, icon: 'finance', label: 'Finances', sec: 'Gestion' }] : []),
    ...(!isTech && !isAssistant ? [{ id: 'treasury' as PageId, icon: 'finance', label: 'Trésorerie', sec: 'Gestion' }] : []),
    ...(!isTech && !isAssistant ? [{ id: 'expenses' as PageId, icon: 'finance', label: 'Dépenses', sec: 'Gestion' }] : []),
    ...(!isTech ? [{ id: 'suppliers' as PageId, icon: 'companies', label: 'Fournisseurs', sec: 'Gestion' }] : []),
    ...(!isTech && !isAssistant ? [{ id: 'purchases' as PageId, icon: 'box', label: 'Achats fournisseurs', sec: 'Gestion' }] : []),
    ...(!isTech && !isAssistant ? [{ id: 'findash' as PageId, icon: 'dashboard', label: 'Dashboard financier', sec: 'Gestion' }] : []),
    { id: 'messages', icon: 'messages', label: 'Messagerie', sec: 'Communication' },
    ...(isSuper || isAdmin ? [{ id: 'users' as PageId, icon: 'users', label: 'Utilisateurs', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'activity' as PageId, icon: 'activity', label: 'Historique', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'integrity' as PageId, icon: 'activity', label: 'Intégrité', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'signatures' as PageId, icon: 'documents', label: 'Signatures', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'cronlogs' as PageId, icon: 'activity', label: 'Jobs cron', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'reminders' as PageId, icon: 'finance', label: 'Relances', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'myplan' as PageId, icon: 'finance', label: 'Mon abonnement', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'quotas' as PageId, icon: 'activity', label: 'Alertes quota', sec: 'Admin' }] : []),
    ...(isSuper || isAdmin ? [{ id: 'upgrade' as PageId, icon: 'plus', label: 'Changer d\u2019offre', sec: 'Admin' }] : []),
  ];

  const secs = [...new Set(NAV.map(n => n.sec))];
  const pageTitle = NAV.find(n => n.id === page)?.label || 'G-TechPro';
  const fn = user.first_name, ln = user.last_name;
  const ini = ((fn[0] || user.email[0] || '?') + (ln[0] || '')).toUpperCase();
  const RL: Record<string, string> = { super_admin: 'Super Admin', admin_entreprise: 'Admin', technicien: 'Technicien', assistant: 'Assistant' };

  const ALLOWED: Record<string, PageId[]> = {
    super_admin: ['dashboard', 'companies', 'backoffice', 'subscriptions', 'clients', 'demandes', 'interventions', 'documents', 'calendar', 'livemap', 'tournees', 'satisfaction', 'unavail', 'contracts', 'stock', 'finance', 'treasury', 'expenses', 'purchases', 'suppliers', 'findash', 'messages', 'users', 'activity', 'integrity', 'signatures', 'cronlogs', 'reminders', 'myplan', 'quotas', 'upgrade'],
    admin_entreprise: ['dashboard', 'clients', 'demandes', 'interventions', 'documents', 'calendar', 'livemap', 'tournees', 'satisfaction', 'unavail', 'contracts', 'stock', 'finance', 'treasury', 'expenses', 'purchases', 'suppliers', 'findash', 'messages', 'users', 'activity', 'integrity', 'signatures', 'cronlogs', 'reminders', 'myplan', 'quotas', 'upgrade'],
    assistant: ['dashboard', 'clients', 'demandes', 'interventions', 'documents', 'calendar', 'livemap', 'tournees', 'satisfaction', 'unavail', 'contracts', 'stock', 'suppliers', 'messages'],
    technicien: ['dashboard', 'demandes', 'interventions', 'calendar', 'livemap', 'tournees', 'unavail', 'messages'],
  };
  const allowed = ALLOWED[user.role] || ['dashboard'];
  const safePage = allowed.includes(page) ? page : 'dashboard';

  const renderPage = () => {
    switch (safePage) {
      case 'dashboard': return <Dashboard user={user} />;
      case 'companies': return <CompaniesPage user={user} />;
      case 'backoffice': return <BackofficePage user={user} />;
      case 'subscriptions': return <SubscriptionsPage user={user} />;
      case 'clients': return <ClientsPage user={user} />;
      case 'demandes': return <DemandesPage user={user} />;
      case 'interventions': return <InterventionsPage user={user} />;
      case 'documents': return <DocumentsPage user={user} />;
      case 'calendar': return <CalendarPage user={user} />;
      case 'finance': return <FinancePage user={user} />;
      case 'messages': return <MessagesPage user={user} />;
      case 'users': return <UsersPage user={user} />;
      case 'activity': return <ActivityLogPage user={user} />;
      case 'integrity': return <IntegrityPage user={user} />;
      case 'stock': return <StockPage user={user} />;
      case 'contracts': return <ContractsPage user={user} />;
      case 'livemap': return <LiveMapPage user={user} />;
      case 'tournees': return <RouteOptimizerPage user={user} />;
      case 'satisfaction': return <SatisfactionPage user={user} />;
      case 'unavail': return <UnavailabilitiesPage user={user} />;
      case 'treasury': return <TreasuryPage user={user} />;
      case 'expenses': return <ExpensesPage user={user} />;
      case 'purchases': return <PurchaseOrdersPage user={user} />;
      case 'suppliers': return <SuppliersPage user={user} />;
      case 'findash': return <FinancialDashboard user={user} />;
      case 'signatures': return <SignaturesAdmin user={user} />;
      case 'cronlogs': return <CronLogsAdmin user={user} />;
      case 'reminders': return <RemindersAdmin user={user} />;
      case 'myplan': return <MyPlanPage user={user} onUpgrade={() => setPage('upgrade')} />;
      case 'upgrade': return <UpgradePlanPage user={user} onDone={() => setPage('myplan')} />;
      case 'quotas': return <QuotaAlertsPage user={user} />;
      default: return <Dashboard user={user} />;
    }
  };

  const markAllRead = async () => {
    await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    setNotifications(p => p.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const markRead = async (nId: string) => {
    await supabase.from('notifications').update({ is_read: true }).eq('id', nId);
    setNotifications(p => p.map(n => n.id === nId ? { ...n, is_read: true } : n));
    setUnreadCount(p => Math.max(0, p - 1));
  };

  const fAgo = (d: string) => {
    const diff = Date.now() - new Date(d).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return h + 'h';
    return Math.floor(h / 24) + 'j';
  };

  const typeIcons: Record<string, string> = { licence: '⚠️', intervention: '🔧', financier: '💰', message: '💬' };
  const typeColors: Record<string, string> = { licence: 'hsl(var(--warning))', intervention: 'hsl(var(--primary))', message: 'hsl(var(--info))', financier: 'hsl(var(--success))' };

  return (
    <>
      <div className="app-shell">
        {isOffline && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999, background: 'hsl(var(--warning))', color: '#000', textAlign: 'center', padding: '6px 12px', fontSize: 12, fontWeight: 600 }}>
            📴 Mode hors-ligne — les données affichées proviennent du cache. Les actions seront synchronisées au retour du réseau.
          </div>
        )}
        {/* ─── Sidebar ─── */}
        {!sidebarCollapsed && <div className="sidebar-backdrop" onClick={() => setSidebarCollapsed(true)} />}
        <aside className={`app-sidebar${sidebarCollapsed ? ' collapsed' : ''}`}>
          {/* Logo */}
          <div className="sidebar-logo">
            <div className="sidebar-logo-icon">🔧</div>
            <div className={`sidebar-logo-text${sidebarCollapsed ? ' hidden' : ''}`}>
              <div className="sidebar-logo-title">G-TechPro</div>
              <div className="sidebar-logo-sub">Plateforme SaaS</div>
            </div>
          </div>

          {/* Toggle */}
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarCollapsed(p => !p)}
            title={sidebarCollapsed ? 'Ouvrir le menu' : 'Réduire le menu'}
          >
            <Ico n={sidebarCollapsed ? 'chevronRight' : 'chevronLeft'} size={14} />
          </button>

          {/* Nav */}
          <nav className="sidebar-nav">
            {secs.map(sec => (
              <div key={sec} className="sidebar-section">
                {!sidebarCollapsed && <div className="sidebar-section-label">{sec}</div>}
                {NAV.filter(n => n.sec === sec).map(n => (
                  <button
                    key={n.id}
                    onClick={() => navTo(n.id)}
                    title={sidebarCollapsed ? n.label : undefined}
                    className={`sidebar-item${safePage === n.id ? ' active' : ''}`}
                  >
                    {safePage === n.id && <div className="sidebar-item-indicator" />}
                    <div className={`sidebar-item-icon${safePage === n.id ? ' active' : ''}`}>
                      <Ico n={n.icon} size={18} />
                    </div>
                    {!sidebarCollapsed && (
                      <span className="sidebar-item-label">{n.label}</span>
                    )}
                    {n.id === 'messages' && unreadCount > 0 && !sidebarCollapsed && (
                      <span className="sidebar-badge">{unreadCount}</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </nav>

          {/* User */}
          <div className="sidebar-footer">
            <div className="sidebar-user">
              <div className="sidebar-user-avatar">{ini}</div>
              {!sidebarCollapsed && (
                <div className="sidebar-user-info">
                  <div className="sidebar-user-name">{fn} {ln}</div>
                  <div className="sidebar-user-role">{RL[user.role]}</div>
                </div>
              )}
              <button
                className="icon-btn"
                title="Déconnexion"
                onClick={() => { signOut(); toast.info('Déconnecté'); }}
              >
                <Ico n="logout" size={15} />
              </button>
            </div>
          </div>
        </aside>

        {/* ─── Main ─── */}
        <div className="app-main">
          <header className="app-header">
            <button className="icon-btn nav-burger" title="Menu" onClick={() => setSidebarCollapsed(false)}>
              <Ico n="menu" size={16} />
            </button>
            <h1 className="app-header-title">{pageTitle}</h1>
            <div className="app-header-actions">
              {user && user.memberships.length > 1 && (
                <select
                  className="search-input"
                  style={{ width: 'auto', marginRight: 8 }}
                  value={user.company_id ?? ''}
                  onChange={e => switchCompany(e.target.value)}
                  title="Changer d'entreprise"
                >
                  {user.memberships.map(m => (
                    <option key={m.company_id} value={m.company_id}>{m.company_name}</option>
                  ))}
                </select>
              )}
              <div className="search-wrap" ref={searchRef}>
                <div className="search-box">
                  <Ico n="search" size={14} col="hsl(var(--text3))" />
                  <input
                    className="search-input"
                    placeholder="Rechercher..."
                    value={searchQ}
                    onChange={e => setSearchQ(e.target.value)}
                    onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                    onKeyDown={e => e.key === 'Escape' && (setSearchOpen(false), setSearchQ(''))}
                  />
                  <kbd className="search-kbd">⌘K</kbd>
                </div>
                {searchOpen && searchResults.length > 0 && (
                  <div className="search-results">
                    {searchResults.map((r, i) => (
                      <div key={i} className="search-result-item" onClick={() => { navTo(r.page); setSearchOpen(false); setSearchQ(''); }}>
                        <div className="search-result-icon">{r.icon}</div>
                        <div className="search-result-text">
                          <div className="search-result-label">{r.label}</div>
                          {r.sub && <div className="search-result-sub">{r.sub}</div>}
                        </div>
                        <span className="search-result-type">{r.type}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button className="icon-btn notif-trigger" onClick={() => setNotifOpen(p => !p)}>
                <Ico n="bell" size={19} />
                {unreadCount > 0 && <span className="notif-dot" />}
              </button>
            </div>
          </header>

          <main className="app-content">
            {renderPage()}
          </main>
        </div>

        {/* ─── Notification Panel ─── */}
        {notifOpen && <div className="notif-overlay" onClick={() => setNotifOpen(false)} />}
        <div className={`notif-panel${notifOpen ? ' open' : ''}`}>
          <div className="notif-panel-header">
            <div className="notif-panel-title">Notifications</div>
            <div className="flex gap-2">
              <button className="btn btn-ghost btn-sm" onClick={markAllRead}>Tout lire</button>
              <button className="icon-btn" onClick={() => setNotifOpen(false)}><Ico n="x" size={14} /></button>
            </div>
          </div>
          <div className="notif-panel-body">
            {notifications.length === 0
              ? <div className="notif-empty">🎉 Aucune notification</div>
              : notifications.map(n => (
                <div key={n.id} className={`notif-item${n.is_read ? '' : ' unread'}`} onClick={() => { if (!n.is_read) markRead(n.id); }}>
                  <div className="notif-item-dot" style={{ background: typeColors[n.type] || 'hsl(var(--text3))' }} />
                  <div className="notif-item-content">
                    <div className="notif-item-title">
                      <span>{typeIcons[n.type] || '📌'}</span>{n.title}
                    </div>
                    <div className="notif-item-body">{n.body}</div>
                    <div className="notif-item-time">{fAgo(n.created_at)}</div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
      <Toasts />
    </>
  );
};

const App: React.FC = () => (
  <AuthProvider>
    <AppContent />
  </AuthProvider>
);

export default App;
