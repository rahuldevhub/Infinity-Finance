import { classifyInflow, type AnalysisTransaction, type CashFlowDateRange } from './cashFlowAnalysis.js';

const operating = new Set([
  'vendor payment',
  'ads',
  'printer',
  'courier',
  'salary',
  'rent',
  'travel',
  'office expense',
  'tax payment',
  'payment gateway fees',
]);
const cents = (amount: number) => Math.round(amount * 100);

function bucket(t: AnalysisTransaction) {
  const category = t.category.trim().toLowerCase();
  const personal = t.sub_brand?.trim().toLowerCase() === 'personal';
  if (t.type === 'in') return !personal && classifyInflow(t) === 'Client Payment' ? 'clients' : 'otherIn';
  if (personal || category === 'personal withdrawal') return 'personal';
  if (category === 'investment') return 'investment';
  return operating.has(category) ? 'business' : 'otherOut';
}

export function cashReview(rows: AnalysisTransaction[], opening: number, range: CashFlowDateRange) {
  const groups: Record<ReturnType<typeof bucket>, AnalysisTransaction[]> = {
    clients: [],
    otherIn: [],
    business: [],
    personal: [],
    investment: [],
    otherOut: [],
  };
  const days = new Map<string, { net: number; receipts: number }>();
  for (const row of rows) {
    const key = bucket(row);
    groups[key].push(row);
    const day = days.get(row.date) ?? { net: 0, receipts: 0 };
    day.net += (row.type === 'in' ? 1 : -1) * cents(row.amount);
    if (key === 'clients') day.receipts += cents(row.amount);
    days.set(row.date, day);
  }
  const sum = (key: keyof typeof groups) => groups[key].reduce((n, t) => n + cents(t.amount), 0) / 100;
  const clients = sum('clients'),
    business = sum('business');
  const dates = [...days.keys()].sort();
  if (!days.has(range.start)) dates.unshift(range.start);
  if (dates[dates.length - 1] !== range.end) dates.push(range.end);
  const duration = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86400000;
  const length = duration(range.start, range.end) + 1;
  function simulate(drop: number) {
    let balance = cents(opening),
      collected = 0,
      low = Infinity,
      lowDate = range.start,
      negativeDays = 0;
    const points = dates.map((date, i) => {
      const day = days.get(date);
      balance += day?.net ?? 0;
      collected += day?.receipts ?? 0;
      const adjusted = balance - Math.round((collected * drop) / 100);
      if (adjusted < low) {
        low = adjusted;
        lowDate = date;
      }
      if (adjusted < 0)
        negativeDays += dates[i + 1] ? duration(date, dates[i + 1]) : duration(date, range.end) + 1;
      return { date, balance: adjusted / 100 };
    });
    return { points, low: low / 100, lowDate, negativeDays, closing: points[points.length - 1].balance };
  }
  return { groups, sum, clients, business, length, simulate, actual: simulate(0) };
}
