import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { useDashboard } from '../hooks/useDashboard';
import { useWorkspace } from '../context/WorkspaceContext';
import { getMonthLabel } from '../utils/formatters';
import { TopBar } from '../components/layout/TopBar';
import {
  DashboardFatalError,
  DashboardLoading,
  FinancialSnapshot,
  CashPosition,
  PerformanceSection,
  RecentActivity,
  WorkingCapital,
} from '../components/dashboard/DashboardCommandCenter';
import './PaymentReceipts.css';
import './Dashboard.css';

export function Dashboard() {
  const { workspace } = useWorkspace();
  const today = new Date();
  const current = today.getFullYear() * 12 + today.getMonth();
  const [period, setPeriod] = useState(current);
  const year = Math.floor(period / 12);
  const month = period % 12;
  const { dashboard, loading, refetch, error } = useDashboard(year, month);
  const ctx = dashboard?.dashboardContext;
  const active =
    ctx?.entity === workspace.id && ctx.period.start.startsWith(`${year}-${String(month + 1).padStart(2, '0')}-`);
  const refresh = () => void refetch();
  const updated =
    active && ctx
      ? new Date(ctx.lastUpdated).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      : '';
  return (
    <div className="receipts-page db">
      <TopBar
        title="Dashboard"
        subtitle={workspace.name}
        hideHelpAndNotifications
        actions={
          <div className="rp-actions">
            <button
              title="Refresh dashboard"
              aria-label="Refresh dashboard"
              disabled={loading}
              onClick={refresh}
              className="db-refresh"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>{loading ? 'Updating…' : updated && 'Updated ' + updated}</span>
            </button>
            <div role="group" aria-label="Month navigation" className="db-month">
              <button aria-label="Previous month" onClick={() => setPeriod(period - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span aria-live="polite">{getMonthLabel(year, month)}</span>
              <button aria-label="Next month" disabled={period >= current} onClick={() => setPeriod(period + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
            <Link className="rp-new" to="/invoices/new">
              <Plus size={16} />
              New invoice
            </Link>
          </div>
        }
      />
      <div className="rp-body" aria-busy={loading}>
        {!active || !dashboard ? (
          loading ? (
            <DashboardLoading />
          ) : (
            <DashboardFatalError onRetry={refresh} />
          )
        ) : ctx?.state === 'error' ? (
          <DashboardFatalError onRetry={refresh} />
        ) : (
          <>
            {(error || ctx?.state === 'partial' || ctx?.state === 'stale') && (
              <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900">
                {error || 'Some data may be incomplete or out of date.'} <button onClick={refresh}>Retry</button>
              </p>
            )}
            <div className="db-grid">
              <FinancialSnapshot key={workspace.id} data={dashboard} />
              <CashPosition data={dashboard} />
              <PerformanceSection data={dashboard} />
              <WorkingCapital data={dashboard} current={current === period} />
            </div>
            <RecentActivity items={dashboard.recentActivity} />
          </>
        )}
      </div>
    </div>
  );
}
