import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { scopeDashboardRows } from '../domain/dashboardSourceScope';
import type { Expense } from '../types';

interface ExpenseFilters {
  start?: string;
  end?: string;
  category?: string;
  is_itc_eligible?: boolean;
  company?: import('../domain/company').CompanyCode;
}

export function useExpenses(filters?: ExpenseFilters) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { start, end, category, is_itc_eligible, company } = filters || {};

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from('expenses')
        .select('*')
        .order('date', { ascending: false });

      if (start) query = query.gte('date', start);
      if (end) query = query.lte('date', end);
      if (category) query = query.eq('category', category);
      if (is_itc_eligible !== undefined)
        query = query.eq('is_itc_eligible', is_itc_eligible);


      const { data, error } = await query;
      if (error) throw error;
      setExpenses(company ? scopeDashboardRows((data || []) as Expense[], company) : data || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Expenses could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [start, end, category, is_itc_eligible, company]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load expenses for the selected filters.
    void fetchExpenses();
  }, [fetchExpenses]);

  async function createExpense(expense: Omit<Expense, 'id' | 'created_at'>) {
    const { data, error } = await supabase.from('expenses').insert([expense]).select().single();
    if (error) throw error;
    await fetchExpenses();
    return data;
  }

  async function updateExpense(id: string, updates: Partial<Expense>) {
    const { error } = await supabase.from('expenses').update(updates).eq('id', id);
    if (error) throw error;
    await fetchExpenses();
  }

  async function deleteExpense(id: string) {
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) throw error;
    await fetchExpenses();
  }

  async function uploadBill(file: File): Promise<string> {
    const fileName = `${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from('expense-bills').upload(fileName, file);
    if (error) throw error;
    const { data: { publicUrl } } = supabase.storage.from('expense-bills').getPublicUrl(fileName);
    return publicUrl;
  }

  return { expenses, loading, error, refetch: fetchExpenses, createExpense, updateExpense, deleteExpense, uploadBill };
}
