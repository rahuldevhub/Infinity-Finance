import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import type { BusinessSettings } from '../types';
import { useAuth } from './useAuth';
import { createRequestCache } from '../utils/requestCache';

const settingsCache = createRequestCache<BusinessSettings | null>(30_000);

export function useBusinessSettings() {
  const { user } = useAuth();
  const userId = user?.id;
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const sequence = useRef(0);

  const fetchSettings = useCallback(async (force = false) => {
    const request = ++sequence.current;
    if (!userId) { setSettings(null); setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const data = await settingsCache.read(userId, async () => {
        const result = await supabase.from('business_settings').select('*').single();
        if (result.error) throw result.error;
        return result.data as BusinessSettings;
      }, force);
      if (request === sequence.current) setSettings(data);
    } catch (cause) {
      if (request === sequence.current) setError(cause instanceof Error ? cause.message : 'Business settings could not be loaded.');
    } finally { if (request === sequence.current) setLoading(false); }
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize settings with the authenticated account.
    void fetchSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate all outstanding requests, not a DOM ref.
    return () => { sequence.current++; };
  }, [fetchSettings]);

  async function updateSettings(updates: Partial<BusinessSettings>) {
    if (!settings) return;
    const { error } = await supabase.from('business_settings')
      .update({ ...updates, updated_at: new Date().toISOString() }).eq('id', settings.id);
    if (error) throw error;
    await fetchSettings(true);
  }

  return { settings, loading, error, updateSettings, refetch: () => fetchSettings(true) };
}
