import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types';
import { AuthContext } from './AuthContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profileState, setProfileState] = useState<{ userId: string | null; data: Profile | null }>({ userId: null, data: null });
  const userId = user?.id ?? null;

  useEffect(() => {
    let active = true;
    let authEventReceived = false;
    // Keep the auth callback synchronous: database calls here can block token refresh.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      authEventReceived = true;
      if (!session?.user) setProfileState({ userId: null, data: null });
      setUser(session?.user ?? null);
      setSessionReady(true);
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active || authEventReceived) return;
      if (error) console.error('Unable to restore session:', error.message);
      setUser(data.session?.user ?? null);
      setSessionReady(true);
    }).catch(() => { if (active) setSessionReady(true); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void supabase.from('profiles').select('id, full_name, role').eq('id', userId).abortSignal(controller.signal).maybeSingle().then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error) console.error('Unable to load profile:', error.message);
        setProfileState({ userId, data: data as Profile | null });
      });
    return () => controller.abort();
  }, [userId]);

  const value = useMemo(() => ({
    user,
    profile: userId && profileState.userId === userId ? profileState.data : null,
    loading: !sessionReady || Boolean(userId && profileState.userId !== userId),
    signIn: async (email: string, password: string) => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error };
    },
    signOut: async () => { await supabase.auth.signOut(); },
  }), [profileState, sessionReady, user, userId]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
