import { supabase } from '../lib/supabase';
import { scopeDashboardRows } from '../domain/dashboardSourceScope';
import { buildAccounts, type Ledger } from '../domain/receivables';
import type { CompanyCode } from '../domain/company';
import { toLocalDateString } from '../utils/formatters';

async function rows<T>(table: string, columns: string, order = 'id') {
  const out: T[] = [];
  for (;;) {
    const { data, error, count } = await supabase
      .from(table)
      .select(columns, { count: 'exact' })
      .order(order)
      .range(out.length, out.length + 499);
    if (error) throw new Error(table + ' — ' + error.message);
    if (!data?.length) break;
    out.push(...(data as unknown as T[]));
    if (count != null && out.length >= count) break;
  }
  return out;
}
type Follow = { account_key: string; follow_up: string };
export async function loadCollections(company: CompanyCode, summaryOnly = false) {
  const [projects, invoices, receipts, schedule, dates] = await Promise.all([
    rows<Ledger['projects'][number]>(
      'projects',
      'id,status,contract_value,name,client_id,sub_brand,company,client:clients(name)',
    ),
    rows<Ledger['invoices'][number]>(
      'invoices',
      summaryOnly
        ? 'id,invoice_number,invoice_date,payment_status,total_amount,due_date,project_id,client_id,company,sub_brand'
        : '*,client:clients(name)',
    ),
    rows<Ledger['receipts'][number]>(
      'payment_receipts',
      'id,date,payment_mode,receipt_number,project_id,invoice_id,payment_schedule_item_id,amount_received,is_void,client_id,company,sub_brand' +
        (summaryOnly ? '' : ',client_name_override,client:clients(name)'),
    ),
    summaryOnly
      ? []
      : rows<Ledger['schedule'][number]>(
          'project_payment_schedule_items',
          'id,project_id,label,due_date,amount,installment_number',
        ),
    summaryOnly
      ? null
      : rows<Follow>('receivable_followups', 'account_key,follow_up', 'account_key').catch(() => null),
  ]);
  const today = toLocalDateString();
  const ledger = buildAccounts(
    {
      projects: scopeDashboardRows(projects, company),
      invoices: scopeDashboardRows(invoices, company),
      receipts: scopeDashboardRows(receipts, company),
      schedule,
    },
    today,
  );
  return { ...ledger, today, dates: dates && Object.fromEntries(dates.map((d) => [d.account_key, d.follow_up])) };
}
export async function saveFollowUp(account_key: string, follow_up: string) {
  const query = supabase.from('receivable_followups');
  const { error } = await (follow_up
    ? query.upsert({ account_key, follow_up }, { onConflict: 'user_id,account_key' })
    : query.delete().eq('account_key', account_key));
  if (error) throw error;
}
