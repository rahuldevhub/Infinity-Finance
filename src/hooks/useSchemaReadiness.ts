import { useCallback, useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { createRequestCache } from '../utils/requestCache';
import { useAuth } from './useAuth';

const readinessCache = createRequestCache<string[]>(5 * 60_000);

export interface SchemaReadiness {
  loading: boolean;
  ready: boolean;
  missing: string[];
  retry: () => Promise<void>;
}

export function useSchemaReadiness(): SchemaReadiness {
  const { user } = useAuth();
  const userId = user?.id;
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState<string[]>([]);

  const sequence = useRef(0);

  const check = useCallback(async (force = false) => {
    const current = ++sequence.current;
    setLoading(true);
    if (!userId) { setLoading(false); return; }
    try {
      const missing = await readinessCache.read(userId, async () => {
        const checks = await Promise.all([
          supabase.from('projects').select('id').limit(1),
          supabase.from('project_payment_schedule_items').select('id').limit(1),
          supabase.from('payment_receipts').select('reconciliation_managed').limit(1),
          supabase.from('project_timeline_items').select('id').limit(1),
        ]);
        const labels = ['Phase 1 projects', 'Phase 2 payment schedules', 'Phase 2 receipt reconciliation', 'Phase 7 project timeline'];
        checks.forEach((result, index) => {
          if (result.error) console.warn('Client Workspace schema check failed', { check: labels[index], code: result.error.code, message: result.error.message });
        });
        const missing = checks.flatMap((result, index) => result.error ? [labels[index]] : []);
        if (missing.length) throw new Error(missing.join(', '));
        return missing;
      }, force);
      if (current === sequence.current) setMissing(missing);
    } catch (cause) { if (current === sequence.current) setMissing([cause instanceof Error ? cause.message : 'Schema check failed']); }
    finally { if (current === sequence.current) setLoading(false); }
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Probe additive migration readiness once on mount.
    void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate all outstanding requests on account change or unmount.
    return () => { sequence.current++; };
  }, [check]);

  return { loading, ready: !loading && missing.length === 0, missing, retry: () => check(true) };
}
