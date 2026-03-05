import React, { useState, useRef, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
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

type PageId = 'dashboard' | 'companies' | 'clients' | 'interventions' | 'documents' | 'calendar' | 'finance' | 'messages' | 'users';

interface NavItem { id: PageId; icon: string; label: string; sec: string; }

const AppContent: React.FC = () => {
  const { user, loading, signOut } = useAuth();
  const [page, setPage] = useState<PageId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchQ, setSearchQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Fetch notifications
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
  }, [user]);

  // Global search
  useEffect(() => {
    if (!searchQ.trim() || !user) { setSearchResults([]); setSearchOpen(false); return; }
    const q = searchQ.toLowerCase();
    const doSearch = async () => {
      const results: any[] = [];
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
      ints?.forEach(i => results.push({ icon: '🔧', label: i.title, sub: (i as any).clients?.raison_sociale, type: 'Intervention', page: 'interventions' }));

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

  const navTo = (pg: PageId) => { setPage(pg); setMoreOpen(false); };

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100dvh' }}><Loader /></div>;
  if (!user) return <><LoginPage /><Toasts /></>;

  const isSuper = user.role === 'super_admin';
  const isTech = user.role === 'technicien';
  const isAssistant = user.role === 'assistant';
  const isAdmin = user.role === 'admin_entreprise';

  const NAV: NavItem[] = [
    { id: 'dashboard', icon: 'dashboard', label: 'Tableau de bord', sec: 'Principal' },
    ...(isSuper ? [{ id: 'companies' as PageId, icon: 'companies', label: 'Entreprises', sec: 'Principal' }] : []),
    ...(!isTech ? [{ id: 'clients' as PageId, icon: 'clients', label: 'Clients', sec: 'Gestion' }] : []),
    { id: 'interventions', icon: 'interventions', label: 'Interventions', sec: 'Gestion' },
    ...(!isTech ? [{ id: 'documents' as PageId, icon: 'documents', label: 'Documents', sec: 'Gestion' }] : []),
    { id: 'calendar', icon: 'calendar', label: 'Planning', sec: 'Gestion' },
    ...(!isTech && !isAssistant ? [{ id: 'finance' as PageId, icon: 'finance', label: 'Finances', sec: 'Gestion' }] : []),
    { id: 'messages', icon: 'messages', label: 'Messagerie', sec: 'Communication' },
    ...(isSuper || isAdmin ? [{ id: 'users' as PageId, icon: 'users', label: 'Utilisateurs', sec: 'Admin' }] : []),
  ];

  const secs = [...new Set(NAV.map(n => n.sec))];
  const pageTitle = NAV.find(n => n.id === page)?.label || 'G-TechPro';
  const fn = user.first_name, ln = user.last_name;
  const ini = ((fn[0] || user.email[0] || '?') + (ln[0] || '')).toUpperCase();
  const RL: Record<string, string> = { super_admin: 'Super Admin', admin_entreprise: 'Admin', technicien: 'Technicien', assistant: 'Assistant' };

  const ALLOWED: Record<string, PageId[]> = {
    super_admin: ['dashboard', 'companies', 'clients', 'interventions', 'documents', 'calendar', 'finance', 'messages', 'users'],
    admin_entreprise: ['dashboard', 'clients', 'interventions', 'documents', 'calendar', 'finance', 'messages', 'users'],
    assistant: ['dashboard', 'clients', 'interventions', 'documents', 'calendar', 'messages'],
    technicien: ['dashboard', 'interventions', 'calendar', 'messages'],
  };
  const allowed = ALLOWED[user.role] || ['dashboard'];
  const safePage = allowed.includes(page) ? page : 'dashboard';

  const renderPage = () => {
    switch (safePage) {
      case 'dashboard': return <Dashboard user={user} />;
      case 'companies': return <CompaniesPage user={user} />;
      case 'clients': return <ClientsPage user={user} />;
      case 'interventions': return <InterventionsPage user={user} />;
      case 'documents': return <DocumentsPage user={user} />;
      case 'calendar': return <CalendarPage user={user} />;
      case 'finance': return <FinancePage user={user} />;
      case 'messages': return <MessagesPage user={user} />;
      case 'users': return <UsersPage user={user} />;
      default: return <Dashboard user={user} />;
    }
  };

  const PRIORITY: Record<string, PageId[]> = {
    super_admin: ['dashboard', 'companies', 'clients', 'interventions'],
    admin_entreprise: ['dashboard', 'interventions', 'clients', 'documents'],
    assistant: ['dashboard', 'clients', 'interventions', 'messages'],
    technicien: ['dashboard', 'interventions', 'calendar', 'messages'],
  };
  const pins = PRIORITY[user.role] || ['dashboard', 'interventions', 'calendar', 'messages'];
  const BN_PINNED = pins.map(id => NAV.find(n => n.id === id)).filter(Boolean) as NavItem[];
  const BN_EXTRA = NAV.filter(n => !pins.includes(n.id));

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
      <div style={{ display: 'flex', height: '100dvh', overflow: 'hidden', position: 'relative' }}>
        {/* Sidebar */}
        <aside className={`sidebar${sidebarCollapsed ? ' collapsed' : ''}`}>
          <div style={{ padding: '20px 16px 18px', borderBottom: '1px solid hsl(var(--border))', display: 'flex', alignItems: 'center', gap: 11, flexShrink: 0, minHeight: 66, position: 'relative' }}>
            <div style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--grad-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 17, boxShadow: '0 4px 14px rgba(79,142,247,.35)' }}>🔧</div>
            <div style={{ overflow: 'hidden', whiteSpace: 'nowrap', transition: 'opacity .2s,width .25s', ...(sidebarCollapsed ? { opacity: 0, width: 0, pointerEvents: 'none' as const } : {}) }}>
              <div style={{ fontSize: 17, fontWeight: 900, letterSpacing: '-.5px', background: 'var(--grad-primary)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>G-TechPro</div>
              <div style={{ fontSize: 9.5, color: 'hsl(var(--text3))', fontWeight: 600, letterSpacing: '.7px', textTransform: 'uppercase', marginTop: 1 }}>Plateforme SaaS</div>
            </div>
            <div onClick={() => setSidebarCollapsed(p => !p)} style={{ position: 'absolute', right: -11, top: '50%', transform: 'translateY(-50%)', width: 22, height: 22, borderRadius: '50%', background: 'hsl(var(--surface3))', border: '1px solid hsl(var(--border3))', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10, color: 'hsl(var(--text2))' }}>
              <Ico n={sidebarCollapsed ? 'chevronRight' : 'chevronLeft'} size={11} />
            </div>
          </div>
          <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '10px 0' }}>
            {secs.map(sec => (
              <div key={sec}>
                <div style={{ fontSize: 9, fontWeight: 800, color: 'hsl(var(--text3))', textTransform: 'uppercase', letterSpacing: '1.8px', padding: '14px 18px 5px', whiteSpace: 'nowrap', ...(sidebarCollapsed ? { opacity: 0, height: 0, padding: 0, overflow: 'hidden' } : {}) }}>{sec}</div>
                {NAV.filter(n => n.sec === sec).map(n => (
                  <div key={n.id} onClick={() => navTo(n.id)} title={sidebarCollapsed ? n.label : undefined}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', margin: '1px 8px', cursor: 'pointer', color: safePage === n.id ? '#fff' : 'hsl(var(--text2))', fontSize: 13, fontWeight: 500, position: 'relative', transition: 'all .15s', borderRadius: 10, userSelect: 'none', minHeight: 40, whiteSpace: 'nowrap', background: safePage === n.id ? 'rgba(79,142,247,.08)' : 'transparent' }}>
                    {safePage === n.id && <div style={{ position: 'absolute', left: -8, top: '20%', bottom: '20%', width: 3, background: 'hsl(var(--primary))', borderRadius: '0 3px 3px 0' }} />}
                    <div style={{ width: 32, height: 32, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...(safePage === n.id ? { background: 'var(--grad-primary)', boxShadow: '0 3px 10px rgba(79,142,247,.3)' } : {}) }}>
                      <Ico n={n.icon} size={17} />
                    </div>
                    <span style={{ ...(sidebarCollapsed ? { opacity: 0, width: 0, pointerEvents: 'none' as const } : {}), overflow: 'hidden', transition: 'opacity .2s,width .25s' }}>{n.label}</span>
                    {n.id === 'messages' && unreadCount > 0 && !sidebarCollapsed && <span style={{ marginLeft: 'auto', background: 'hsl(var(--destructive))', color: 'white', fontSize: 9.5, fontWeight: 700, padding: '2px 6px', borderRadius: 8, minWidth: 18, textAlign: 'center' }}>{unreadCount}</span>}
                  </div>
                ))}
              </div>
            ))}
          </nav>
          <div style={{ padding: 10, borderTop: '1px solid hsl(var(--border))', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 10px', borderRadius: 10, cursor: 'pointer', minHeight: 52 }}>
              <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--grad-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: 'white', flexShrink: 0 }}>{ini}</div>
              <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', ...(sidebarCollapsed ? { opacity: 0, width: 0, pointerEvents: 'none' as const } : {}), transition: 'opacity .2s,width .25s' }}>
                <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fn} {ln}</div>
                <div style={{ fontSize: 11, color: 'hsl(var(--text2))', whiteSpace: 'nowrap' }}>{RL[user.role]}</div>
              </div>
              <button className="icon-btn" title="Déconnexion" onClick={() => { signOut(); toast.info('Déconnecté'); }}><Ico n="logout" size={14} /></button>
            </div>
          </div>
        </aside>

        {/* Main */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'hsl(var(--background))', minWidth: 0 }}>
          <header style={{ height: 58, flexShrink: 0, background: 'rgba(12,14,20,.95)', borderBottom: '1px solid hsl(var(--border))', display: 'flex', alignItems: 'center', padding: '0 20px', gap: 10, backdropFilter: 'blur(20px)', position: 'relative', zIndex: 10 }}>
            <div style={{ fontSize: 17, fontWeight: 800, flex: 1, letterSpacing: '-.4px', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pageTitle}</div>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }} ref={searchRef}>
              <div style={{ display: 'flex', alignItems: 'center', background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 11, padding: '0 11px', gap: 7, width: 230 }}>
                <Ico n="search" size={13} col="hsl(var(--text3))" />
                <input placeholder="Rechercher..." value={searchQ} onChange={e => setSearchQ(e.target.value)} onFocus={() => searchResults.length > 0 && setSearchOpen(true)} onKeyDown={e => e.key === 'Escape' && (setSearchOpen(false), setSearchQ(''))}
                  style={{ background: 'none', border: 'none', color: 'hsl(var(--text))', fontFamily: "'Inter',sans-serif", fontSize: 13, outline: 'none', padding: '7px 0', flex: 1, minWidth: 0 }} />
              </div>
              {searchOpen && searchResults.length > 0 && (
                <div style={{ position: 'absolute', top: 'calc(100% + 8px)', left: 0, width: 400, background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border2))', borderRadius: 18, boxShadow: 'var(--shadow2)', zIndex: 1000, maxHeight: 420, overflowY: 'auto' }}>
                  {searchResults.map((r, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 14px', cursor: 'pointer', transition: 'background .1s' }} onClick={() => { navTo(r.page); setSearchOpen(false); setSearchQ(''); toast.success(r.type + ' trouvé : ' + r.label); }}>
                      <div style={{ width: 34, height: 34, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, background: 'hsl(var(--surface3))' }}>{r.icon}</div>
                      <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 13, fontWeight: 600 }}>{r.label}</div>{r.sub && <div style={{ fontSize: 11, color: 'hsl(var(--text2))', marginTop: 1 }}>{r.sub}</div>}</div>
                      <span style={{ fontSize: 10, color: 'hsl(var(--text3))', background: 'hsl(var(--surface3))', padding: '2px 8px', borderRadius: 6, whiteSpace: 'nowrap' }}>{r.type}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button className="icon-btn" style={{ position: 'relative' }} onClick={() => setNotifOpen(p => !p)}>
              <Ico n="bell" size={18} />
              {unreadCount > 0 && <span style={{ position: 'absolute', top: 5, right: 5, width: 8, height: 8, background: 'hsl(var(--destructive))', borderRadius: '50%', border: '2px solid hsl(var(--surface))' }} />}
            </button>
          </header>
          <main className="content-area" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: 22 }}>
            {renderPage()}
          </main>
        </div>

        {/* Bottom Nav (mobile) */}
        <nav className="bottom-nav">
          {BN_PINNED.map(n => (
            <button key={n.id} className={`bn-item${safePage === n.id ? ' active' : ''}`} onClick={() => navTo(n.id)}>
              <div className="bn-item-icon"><Ico n={n.icon} size={23} />{n.id === 'messages' && unreadCount > 0 && <span className="bn-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}</div>
              <span className="bn-item-label">{n.label}</span>
            </button>
          ))}
          {BN_EXTRA.length > 0 && (
            <button className={`bn-item${moreOpen ? ' active' : ''}`} onClick={() => setMoreOpen(p => !p)}>
              <div className="bn-item-icon"><Ico n="more" size={23} /></div>
              <span className="bn-item-label">Plus</span>
            </button>
          )}
        </nav>
        {moreOpen && <div style={{ position: 'fixed', inset: 0, zIndex: 108, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(6px)' }} onClick={() => setMoreOpen(false)} />}
        <div className={`bn-drawer${moreOpen ? ' open' : ''}`}>
          <div className="bn-drawer-handle" />
          <div className="bn-drawer-grid">
            {BN_EXTRA.map(n => (
              <button key={n.id} className={`bn-drawer-item${safePage === n.id ? ' active' : ''}`} onClick={() => { navTo(n.id); setMoreOpen(false); }}>
                <div className="bn-drawer-icon"><Ico n={n.icon} size={22} /></div>
                <span className="bn-drawer-label">{n.label}</span>
              </button>
            ))}
            <button className="bn-drawer-item" onClick={() => { signOut(); toast.info('Déconnecté'); }}>
              <div className="bn-drawer-icon" style={{ background: 'rgba(244,63,94,.08)' }}><Ico n="logout" size={22} col="hsl(var(--destructive))" /></div>
              <span className="bn-drawer-label" style={{ color: 'hsl(var(--destructive))' }}>Quitter</span>
            </button>
          </div>
        </div>

        {/* Notification Panel */}
        {notifOpen && <div style={{ position: 'fixed', inset: 0, zIndex: 140 }} onClick={() => setNotifOpen(false)} />}
        <div className={`notif-panel${notifOpen ? ' open' : ''}`}>
          <div className="notif-panel-header">
            <div className="notif-panel-title">Notifications</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-ghost btn-sm" style={{ fontSize: 11 }} onClick={markAllRead}>Tout lire</button>
              <button className="icon-btn" onClick={() => setNotifOpen(false)}><Ico n="x" size={14} /></button>
            </div>
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {notifications.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>🎉 Aucune notification</div>
              : notifications.map(n => (
                <div key={n.id} className={`notif-item${n.is_read ? '' : ' unread'}`} onClick={() => { if (!n.is_read) markRead(n.id); }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: typeColors[n.type] || 'hsl(var(--text3))', flexShrink: 0, marginTop: 6 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{typeIcons[n.type] || '📌'}</span>{n.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginTop: 2, lineHeight: 1.4 }}>{n.body}</div>
                    <div style={{ fontSize: 10, color: 'hsl(var(--text3))', marginTop: 4 }}>{fAgo(n.created_at)}</div>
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
