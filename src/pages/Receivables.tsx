import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ChevronRight, Search, CalendarClock, HandCoins, RefreshCw, CheckCircle2 } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Modal } from '../components/ui/Modal';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../hooks/useAuth';
import { isCompanyCode } from '../domain/company';
import { toMinorUnits } from '../domain/paymentCalculations';
import { timing, type Account } from '../domain/receivables';
import { formatCurrency, formatDate } from '../utils/formatters';
import { loadCollections, saveFollowUp } from '../services/receivables';
import './PaymentReceipts.css';
import './Receivables.css';
import { ManualReceivables } from './ManualReceivables';

const money = (v: number) => formatCurrency(v / 100);
type Data = Awaited<ReturnType<typeof loadCollections>>;
const filters = {
  open: 'All outstanding',
  overdue: 'Overdue',
  month: 'Due this month',
  later: 'Later',
  undated: 'No due date',
  follow: 'Follow-ups',
  paid: 'Settled',
  all: 'All accounts',
};
type Filter = keyof typeof filters;
function matching(a: Account, filter: Filter, today: string) {
  return a.parts.filter(
    (p) => p.left > 0 && (['all', 'open', 'follow'].includes(filter) || timing(p.due, today) === filter),
  );
}
function balance(a: Account, filter: Filter, today: string) {
  return matching(a, filter, today).reduce((s, p) => s + p.left, 0);
}
function next(a: Account, filter: Filter, today: string) {
  return (
    matching(a, filter, today)
      .map((p) => p.due || '')
      .filter(Boolean)
      .sort()[0] || ''
  );
}
export default function Receivables() {
  const { workspace } = useWorkspace();
  const { user } = useAuth();
  const [manual, setManual] = useState(true);
  const scope = 'receivables:manual:' + user?.id + ':' + workspace.id;
  const tabs = (
    <nav className="ar-tabs" aria-label="Receivables source">
      <button aria-pressed={manual} onClick={() => setManual(true)}>Manual entries</button>
      <button aria-pressed={!manual} onClick={() => setManual(false)}>Invoices &amp; projects</button>
    </nav>
  );
  if (!user) return null;
  return manual ? (
    <ManualReceivables key={scope} scope={scope} tabs={tabs} />
  ) : (
    <Collections key={scope} tabs={tabs} />
  );
}
function Collections({ tabs }: { tabs: React.ReactNode }) {
  const { workspace } = useWorkspace();
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('open');
  const [sort, setSort] = useState('due');
  const [detail, setDetail] = useState('');
  useEffect(() => {
    let alive = true;
    function read() {
      if (!isCompanyCode(workspace.id)) return;
      loadCollections(workspace.id)
        .then((result) => {
          if (alive) {
            setData(result);
            setError(false);
          }
        })
        .catch(() => {
          if (alive) setError(true);
        });
    }
    read();
    window.addEventListener('focus', read);
    return () => {
      alive = false;
      window.removeEventListener('focus', read);
    };
  }, [workspace.id, reload]);
  const { accounts = [], today = '', dates, unlinked = [] } = data || {};
  const current = accounts.find((a) => a.key === detail);
  const q = search.trim().toLowerCase();
  const total = (f: Filter) => accounts.reduce((s, a) => s + balance(a, f, today), 0);
  const open = accounts.filter((a) => a.left);
  const follow = open.filter((a) => dates?.[a.key] && dates[a.key] <= today);
  const list = accounts.filter(
    (a) =>
      (filter === 'all' ||
        (filter === 'paid'
          ? !a.left
          : filter === 'follow'
            ? a.left && dates?.[a.key]
            : balance(a, filter, today) > 0)) &&
      [a.ref, a.name, a.brand, ...a.history.map((r) => r.receipt_number)].some((x) =>
        x?.toLowerCase().includes(q),
      ),
  );
  const dateKey = (a: Account) => (filter === 'follow' ? dates?.[a.key] : next(a, filter, today)) || '9999';
  list.sort((a, b) =>
    sort === 'name'
      ? a.name.localeCompare(b.name)
      : sort === 'high'
        ? balance(b, filter, today) - balance(a, filter, today)
        : dateKey(a).localeCompare(dateKey(b)) || b.left - a.left,
  );
  const metrics = ['open', 'overdue', 'month', 'undated'] as const;
  function choose(f: Filter) {
    setFilter(f);
    setSearch('');
    setSort('due');
  }
  return (
    <div className="receipts-page ar">
      <TopBar
        title="Receivables"
        subtitle={workspace.name}
        hideHelpAndNotifications
        actions={
          <div className="rp-actions">
            <button
              title="Refresh balances"
              aria-label="Refresh balances"
              onClick={() => {
                setData(undefined);
                setError(false);
                setReload((v) => v + 1);
              }}
            >
              <RefreshCw size={15} />
            </button>
            <Link className="rp-new" to="/invoices/new?payment=pending">
              <Plus size={16} />
              New invoice
            </Link>
          </div>
        }
      />
      <div className="rp-body">
        {tabs}
        {error ? (
          <p role="alert">
            Could not load all balances. <button onClick={() => setReload((v) => v + 1)}>Retry</button>
          </p>
        ) : !data ? (
          <p role="status">Loading receivables…</p>
        ) : (
          <>
            <section className="ar-cards" aria-label="Collection summary">
              {metrics.map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => choose(f)}>
                  <span>{f === 'open' ? 'Total outstanding' : filters[f]}</span>
                  <strong>{money(total(f))}</strong>
                  {f === 'open' ? <HandCoins size={30} /> : <ChevronRight size={14} />}
                </button>
              ))}
            </section>
            <section className="rp-list">
              <div className="ar-title">
                <h2>Collections</h2>
                <button onClick={() => choose('follow')} aria-pressed={filter === 'follow'}>
                  <CalendarClock size={15} />
                  Follow-ups {follow.length > 0 && <b>{follow.length} due</b>}
                </button>
              </div>
              {!dates && <p className="px-5 text-amber-800">Follow-up dates unavailable. Refresh to retry.</p>}
              <div className="rp-tools">
                <label>
                  <Search size={16} />
                  <input
                    aria-label="Search collections"
                    type="search"
                    placeholder="Search client, project, invoice or receipt"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Collection status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as Filter)}
                >
                  {Object.entries(filters).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <select aria-label="Sort collections" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="due">{filter === 'follow' ? 'Follow-up date' : 'Earliest due'}</option>
                  <option value="high">Highest balance</option>
                  <option value="name">Client A–Z</option>
                </select>
              </div>
              {list.length > 0 ? (
                <>
                  <div className="ar-line ar-label">
                    <span>Client & reference</span>
                    <span>Agreed / billed</span>
                    <span>Linked receipts</span>
                    <span>{filter === 'follow' ? 'Follow-up' : 'Next due'}</span>
                    <span>
                      {['month', 'later', 'overdue', 'undated'].includes(filter) ? filters[filter] : 'Outstanding'}
                    </span>
                    <span />
                  </div>
                  {list.map((a) => {
                    const due = filter === 'follow' ? dates?.[a.key] : next(a, filter, today);
                    return (
                      <button className="ar-line" key={a.key} onClick={() => setDetail(a.key)}>
                        <span>
                          <strong>{a.name}</strong>
                          <small>
                            {a.ref} · {a.brand}
                          </small>
                        </span>
                        <span>{money(a.amount)}</span>
                        <span>{money(a.received)}</span>
                        <span className={due && due < today ? 'ar-late' : ''}>
                          {!a.left ? 'Settled' : due ? formatDate(due) : 'No due date'}
                          {dates?.[a.key] && filter !== 'follow' && a.left > 0 && (
                            <small>Follow up {formatDate(dates[a.key])}</small>
                          )}
                        </span>
                        <span>
                          <strong>{money(balance(a, filter, today))}</strong>
                          {a.left > 0 && (
                            <progress
                              value={Math.min(a.received, a.amount)}
                              max={a.amount}
                              aria-label="Payment progress"
                            />
                          )}
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    );
                  })}
                </>
              ) : (
                <div className="ar-empty">
                  <CheckCircle2 size={26} />
                  <strong>
                    {q
                      ? 'No matching clients'
                      : filter === 'open'
                        ? 'No recorded outstanding balances'
                        : filter === 'follow'
                          ? 'No scheduled follow-ups'
                          : 'No matching balances'}
                  </strong>
                  {filter === 'open' && !q ? (
                    <p>Approved projects and unpaid invoices appear here.</p>
                  ) : filter === 'follow' && !q ? (
                    <p>Open an outstanding balance to set a follow-up date.</p>
                  ) : null}
                  <button onClick={() => choose(filter === 'open' && !q ? 'all' : 'open')}>
                    {filter === 'open' && !q ? 'View all accounts' : 'Show outstanding'}
                  </button>
                </div>
              )}
            </section>
            {unlinked.length > 0 && (
              <details className="ar-review">
                <summary>{unlinked.length} receipts to review</summary>
                <p>
                  These receipts have missing or conflicting links. They do not reduce any balance here. Check the
                  agreed price and payment history before recording a pending amount.
                </p>
                <Review rows={unlinked} />
              </details>
            )}
            <p className="text-xs text-slate-500">
              As of {formatDate(today)} · Project balances include linked invoices once. Due this month excludes
              overdue amounts.
            </p>
            {current && (
              <AccountView
                key={current.key}
                account={current}
                date={dates ? dates[current.key] || '' : null}
                onClose={() => setDetail('')}
                onSaved={(value) =>
                  setData((prev) => prev && { ...prev, dates: { ...prev.dates, [current.key]: value } })
                }
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Review({ rows }: { rows: Data['unlinked'] }) {
  const [query, setQuery] = useState('');
  const groups = new Map<string, Data['unlinked']>();
  for (const receipt of rows) {
    const key = receipt.client_id || 'receipt:' + receipt.id;
    const group = groups.get(key) ?? [];
    group.push(receipt);
    groups.set(key, group);
  }
  const visible = [...groups].filter(([, group]) =>
    group.some((r) =>
      [r.client_name_override, r.client?.name, r.receipt_number].some((v) =>
        v?.toLowerCase().includes(query.toLowerCase().trim()),
      ),
    ),
  );
  return (
    <>
      <input
        className="w-full rounded-lg border border-slate-200 px-3 py-2 mb-3"
        type="search"
        aria-label="Search receipts to review"
        value={query}
        placeholder="Find a client or receipt"
        onChange={(e) => setQuery(e.target.value)}
      />
      {!visible.length && <p>No matching receipts.</p>}
      {visible.map(([key, group]) => {
        const first = group[0];
        return (
          <details className="border-t border-slate-100 py-3" key={key}>
            <summary>
              <span className="float-right ml-2">
                {money(group.reduce((sum, r) => sum + toMinorUnits(Number(r.amount_received)), 0))}
              </span>
              {first.client?.name || first.client_name_override || first.receipt_number} · {group.length}{' '}
              {group.length === 1 ? 'receipt' : 'receipts'}
            </summary>
            <ReceiptRows rows={group} />
            {first.client_id && (
              <Link className="text-emerald-800" to={'/clients/' + first.client_id}>
                Open client workspace →
              </Link>
            )}
          </details>
        );
      })}
    </>
  );
}
function ReceiptRows({ rows }: { rows: Data['unlinked'] }) {
  return (
    <div className="ar-history">
      {[...rows]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => (
          <div key={r.id}>
            <span>
              {r.client_name_override || r.client?.name || 'Receipt'} · {r.receipt_number}
              <small>
                {formatDate(r.date)} · {r.payment_mode}
              </small>
            </span>
            <strong>{formatCurrency(Number(r.amount_received))}</strong>
          </div>
        ))}
    </div>
  );
}
function AccountView({
  account: a,
  date,
  onClose,
  onSaved,
}: {
  account: Account;
  date: string | null;
  onClose: () => void;
  onSaved: (d: string) => void;
}) {
  const [value, setValue] = useState(date || '');
  const [state, setState] = useState('');
  async function save() {
    setState('Saving…');
    try {
      await saveFollowUp(a.key, value);
      onSaved(value);
      setState(value ? 'Saved' : 'Cleared');
    } catch {
      setState('Could not save. Try again.');
    }
  }
  return (
    <Modal isOpen onClose={onClose} title={a.name} size="lg">
      <div className="ar-detail">
        <p>
          {a.ref} · {a.brand}
        </p>
        <div className="ar-total">
          <span>
            Outstanding<strong>{money(a.left)}</strong>
          </span>
          <span>
            Agreed / billed<strong>{money(a.amount)}</strong>
          </span>
        </div>
        {a.markedPaid && a.received < a.amount && (
          <p>Marked paid on the invoice. Linked receipts do not cover the full amount.</p>
        )}
        {a.left > 0 && date !== null && (
          <div className="ar-follow">
            <label>
              Follow-up date
              <input
                type="date"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setState('');
                }}
              />
            </label>
            <button className="rp-new" disabled={value === date || state === 'Saving…'} onClick={save}>
              {value ? 'Save date' : 'Clear date'}
            </button>
            <span role="status">{state}</span>
          </div>
        )}
        <h3>{a.project ? 'Payment schedule' : 'Invoice balance'}</h3>
        <div className="ar-history">
          {a.parts.map((p) => (
            <div key={p.id || a.key}>
              <span>
                {p.label}
                <small>
                  {p.due ? formatDate(p.due) : 'No due date'} · {money(p.amount)}
                </small>
              </span>
              <span>
                {p.left ? money(p.left) : 'Settled'}
                {p.left > 0 && (
                  <Link
                    to={
                      '/receipts/new?' +
                      new URLSearchParams({
                        ...(a.project ? { project_id: a.project } : { invoice_id: a.invoice! }),
                        ...(p.id ? { schedule_item_id: p.id } : {}),
                        amount: String(p.left / 100),
                      })
                    }
                  >
                    Record payment
                  </Link>
                )}
              </span>
            </div>
          ))}
        </div>
        {a.project && a.parts.length > 1 && a.history.some((r) => !r.payment_schedule_item_id) && (
          <p>Payments without an instalment are applied in plan order for this estimate.</p>
        )}
        <h3>Payment history · {money(a.received)}</h3>
        {a.history.length ? <ReceiptRows rows={a.history} /> : <p>No linked receipts.</p>}
        <div className="flex gap-5">
          {a.clientId && <Link to={'/clients/' + a.clientId}>Client workspace</Link>}
          <Link to={a.project ? '/projects/' + a.project : '/invoices/' + a.invoice + '/edit'}>
            {a.project ? 'Manage project & instalments' : 'Edit invoice'}
          </Link>
        </div>
      </div>
    </Modal>
  );
}
