import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getMonthRange } from '../utils/formatters';
import type { Invoice, Expense } from '../types';

export function useGSTData(year: number, month: number, eligibleOnly = false) {
  const [data, setData] = useState<{ invoices: Invoice[]; expenses: Expense[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  const fetchData = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true);
    setError(null);
    const { start, end } = getMonthRange(year, month);
    try {
      let expenses = supabase.from('expenses').select('*').gte('date', start).lte('date', end);
      if (eligibleOnly) expenses = expenses.eq('is_itc_eligible', true);
      const [invoiceResult, expenseResult] = await Promise.all([
        supabase.from('invoices').select('*, client:clients(name,gstin,state)')
          .gte('invoice_date', start).lte('invoice_date', end)
          .or('invoice_type.eq.gst,invoice_type.is.null'),
        expenses,
      ]);
      if (current !== sequence.current) return;
      const failure = invoiceResult.error || expenseResult.error;
      if (failure) throw new Error(failure.message);
      setData({ invoices: (invoiceResult.data || []) as Invoice[], expenses: (expenseResult.data || []) as Expense[] });
    } catch (cause) {
      if (current === sequence.current) {
        setData(null);
        setError(cause instanceof Error ? cause.message : 'GST data could not be loaded.');
      }
    } finally { if (current === sequence.current) setLoading(false); }
  }, [year, month, eligibleOnly]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize remote data with the selected period.
    void fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- This counter deliberately invalidates every outstanding request.
    return () => { sequence.current++; };
  }, [fetchData]);
  return { data, loading, error, refetch: fetchData };
}
