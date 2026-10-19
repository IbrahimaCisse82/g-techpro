import { useState, useEffect, createContext, useContext, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User as SupabaseUser, Session } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

type AppRole = Database['public']['Enums']['app_role'];

export interface Membership {
  company_id: string;
  company_name: string;
  role: AppRole;
}

export interface AppUser {
  id: string;
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: AppRole;
  company_id: string | null;
  is_active: boolean;
  two_fa_enabled: boolean;
  last_login_at: string | null;
  company_name: string | null;
  memberships: Membership[];
}

interface AuthContextType {
  user: AppUser | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, meta?: { first_name?: string; last_name?: string }) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  switchCompany: (companyId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (supaUser: SupabaseUser): Promise<AppUser | null> => {
    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('*, companies(name)')
        .eq('user_id', supaUser.id)
        .single();

      const { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', supaUser.id)
        .single();

      if (!profile) return null;

      // Memberships actifs (source de vérité multi-entreprises)
      const { data: ms } = await supabase
        .from('memberships')
        .select('company_id, role, companies(name)')
        .eq('user_id', supaUser.id)
        .eq('is_active', true);
      const memberships: Membership[] = (ms ?? []).map((m) => ({
        company_id: m.company_id,
        role: m.role,
        company_name: (m as { companies?: { name?: string } | null }).companies?.name || 'Entreprise',
      }));

      const currentId =
        (profile as { current_company_id?: string | null }).current_company_id ?? profile.company_id;
      const current = memberships.find((m) => m.company_id === currentId);

      return {
        id: profile.id,
        user_id: profile.user_id,
        email: profile.email,
        first_name: profile.first_name,
        last_name: profile.last_name,
        role: current?.role || roleData?.role || 'technicien',
        company_id: currentId,
        is_active: profile.is_active,
        two_fa_enabled: profile.two_fa_enabled,
        last_login_at: profile.last_login_at,
        company_name: current?.company_name
          || (profile as { companies?: { name?: string } | null }).companies?.name || null,
        memberships,
      };
    } catch (err) {
      console.error('Error fetching profile:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      if (session?.user) {
        // Use setTimeout to avoid potential deadlock with Supabase client
        setTimeout(async () => {
          const appUser = await fetchProfile(session.user);
          setUser(appUser);
          setLoading(false);
        }, 0);
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user).then(appUser => {
          setUser(appUser);
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signUp = async (email: string, password: string, meta?: { first_name?: string; last_name?: string }) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: meta },
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
  };

  const switchCompany = async (companyId: string) => {
    if (!session?.user) return;
    await supabase
      .from('profiles')
      .update({ current_company_id: companyId })
      .eq('user_id', session.user.id);
    const appUser = await fetchProfile(session.user);
    setUser(appUser);
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signIn, signUp, signOut, switchCompany }}>
      {children}
    </AuthContext.Provider>
  );
};
