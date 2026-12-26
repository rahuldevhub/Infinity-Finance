export function MonthlyTrend({
  entries,
  days,
  label,
}: {
  entries: { date: string; amount: number }[];
  days: number;
  label: string;
}) {
  const daily = Array<number>(days).fill(0);
  for (const entry of entries) {
    const day = Number(entry.date.slice(8, 10));
    if (day >= 1 && day <= days) daily[day - 1] += entry.amount;
  }
  const total = daily.reduce((sum, amount) => sum + amount, 0);
  if (!total) return null;
  let running = 0;
  let line = '';
  for (const [index, amount] of daily.entries()) {
    running += amount;
    line += `L${((index + 1) / days) * 120},${44 - (running / total) * 40} `;
  }
  return (
    <svg className="rp-trend" viewBox="0 0 120 48" role="img" aria-label={label}>
      <path d={`M0,44 ${line} V48 H0 Z`} fill="#34d399" fillOpacity=".13" />
      <path d={`M0,44 ${line}`} fill="none" stroke="#6ee7b7" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
