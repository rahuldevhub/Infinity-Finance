import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getMonthLabel } from '../../utils/formatters';

interface MonthNavigatorProps {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
}

export function MonthNavigator({ year, month, onChange }: MonthNavigatorProps) {
  const today = new Date();
  const period = year * 12 + month;
  const firstPeriod = (today.getFullYear() - 1) * 12;
  const lastPeriod = today.getFullYear() * 12 + today.getMonth();

  function move(offset: number) {
    const next = period + offset;
    if (next < firstPeriod || next > lastPeriod) return;
    onChange(Math.floor(next / 12), next % 12);
  }

  return (
    <div role="group" aria-label="Month navigation" className="flex h-11 w-full sm:w-auto min-w-0 sm:min-w-[232px] items-center gap-1 rounded-xl border border-gray-200 bg-white px-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <button type="button" aria-label="Previous month" onClick={() => move(-1)} disabled={period <= firstPeriod} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <ChevronLeft size={18} />
      </button>
      <span aria-live="polite" className="flex-1 whitespace-nowrap text-center px-2 text-sm font-semibold text-gray-800 select-none">{getMonthLabel(year, month)}</span>
      <button type="button" aria-label="Next month" onClick={() => move(1)} disabled={period >= lastPeriod} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
