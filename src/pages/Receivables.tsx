import { useEffect, useState } from 'react';
import { HandCoins, Pencil, Plus, Trash2 } from 'lucide-react';
import { useClients } from '../hooks/useClients';
import { useWorkspace } from '../context/WorkspaceContext';
import { TopBar } from '../components/layout/TopBar';
import { Modal } from '../components/ui/Modal';
import { formatCurrency } from '../utils/formatters';

import './PaymentReceipts.css';
import './Receivables.css';
import { useAuth } from '../hooks/useAuth';
import { manualKey, readEntries as read, type Entry } from '../domain/manualEntries';
const blank = { id: '', name: '', total: '', received: '' };
const money = (value: number) => formatCurrency(value / 100);

function paise(value: string) {
  if (!/^\d+(\.\d{0,2})?$/.test(value)) return NaN;
  const result = Math.round(Number(value) * 100);
  return Number.isSafeInteger(result) ? result : NaN;
}

export default function Receivables() {
  const { workspace } = useWorkspace();
  const { user } = useAuth();
  if (!user) return null;
  const scope = manualKey(user.id, workspace.id);
  return <ManualReceivables key={scope} scope={scope} />;
}

function ManualReceivables({ scope }: { scope: string }) {
  const { workspace } = useWorkspace();
  const { clients, error } = useClients();
  const [rows, setRows] = useState(() => read(scope));
  const [draft, setDraft] = useState(blank);
  const [remove, setRemove] = useState<Entry>();
  const [warning, setWarning] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === scope || event.key === null) setRows(read(scope));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [scope]);

  const entries = rows ?? [];
  const total = paise(draft.total);
  const received = paise(draft.received || '0');
  const valid = total > 0 && received >= 0 && received <= total;
  const sum = entries.reduce((s, e) => s + e.total, 0);
  const paid = entries.reduce((s, e) => s + e.received, 0);
  const visible = entries.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()));

  function commit(next: Entry[]) {
    try {
      if (!rows || JSON.stringify(read(scope)) !== JSON.stringify(rows)) {
        setWarning('Entries changed. Review the latest list and try again.');
        setRows(read(scope));
        setRemove(undefined);
        return;
      }
      localStorage.setItem(scope, JSON.stringify(next));
      setRows(next);
      setDraft(blank);
      setRemove(undefined);
      setWarning('');
      setQuery('');
    } catch {
      setWarning('Could not save. Check browser storage and try again.');
      setRemove(undefined);
    }
  }

  return (
    <div className="receipts-page ar">
      <TopBar title="Receivables" subtitle={workspace.name} hideHelpAndNotifications />
      <div className="rp-body">
        {!rows ? (
          <p role="alert">Cannot read saved entries. Check browser storage and reload.</p>
        ) : (
          <>
            <section className="ar-summary" aria-label="Manual totals">
              <div className="ar-total">
                <div>
                  Remaining<strong>{money(sum - paid)}</strong>
                </div>
                <HandCoins size={26} />
              </div>
              <div>
                Total value<strong>{money(sum)}</strong>
              </div>
              <div>
                Received<strong>{money(paid)}</strong>
              </div>
            </section>
            <form
              className="rp-list ar-editor"
              onSubmit={(event) => {
                event.preventDefault();
                if (!valid || !draft.name.trim()) return;
                const entry = { id: draft.id || crypto.randomUUID(), name: draft.name.trim(), total, received };
                if (draft.id && !entries.some((e) => e.id === draft.id)) {
                  setWarning('This entry was deleted. Cancel editing to start again.');
                  return;
                }
                commit(draft.id ? entries.map((e) => (e.id === draft.id ? entry : e)) : [entry, ...entries]);
              }}
            >
              <div className="flex items-center justify-between">
                <h2>{draft.id ? 'Edit entry' : 'New entry'}</h2>
                {draft.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(blank);
                      setWarning('');
                    }}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
              <div className="ar-fields">
                <label>
                  Client
                  <input
                    id="ar-name"
                    list="ar-clients"
                    required
                    placeholder="Select or type a name"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </label>
                <datalist id="ar-clients">
                  {clients.map((c) => (
                    <option key={c.id} value={c.name} label={c.gstin || c.state || c.name} />
                  ))}
                </datalist>
                <label>
                  Total value (₹)
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={draft.total}
                    onChange={(e) => setDraft({ ...draft, total: e.target.value })}
                  />
                </label>
                <label>
                  Received (₹)
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    max={draft.total || undefined}
                    placeholder="0.00"
                    value={draft.received}
                    onChange={(e) => setDraft({ ...draft, received: e.target.value })}
                  />
                </label>
                <label>
                  Remaining<output>{valid ? money(total - received) : '—'}</output>
                </label>
                <button className="rp-new" disabled={!valid || !draft.name.trim()}>
                  {!draft.id && <Plus size={16} />}
                  {draft.id ? 'Save changes' : 'Add entry'}
                </button>
              </div>
              {received > total && <p role="alert">Received cannot exceed the total value.</p>}
              {error && <p>Client list unavailable. You can still type a name.</p>}
              <p>Saved in this browser only. Update received amounts manually.</p>
            </form>
            {warning && <p role="alert">{warning}</p>}
            <section className="rp-list ar-manual">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <h2>Entries ({visible.length})</h2>
                <input
                  type="search"
                  placeholder="Search by client"
                  aria-label="Search manual entries"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="ar-line ar-heading">
                <span>Client</span>
                <span>Total value</span>
                <span>Received</span>
                <span>Remaining</span>
                <span>Actions</span>
              </div>
              {visible.map((e) => (
                <div key={e.id} className="ar-line" data-editing={draft.id === e.id}>
                  <strong>{e.name}</strong>
                  <span data-label="Total">{money(e.total)}</span>
                  <span data-label="Received">{money(e.received)}</span>
                  <strong data-label="Remaining" className="text-emerald-800">
                    {e.total === e.received ? 'Settled' : money(e.total - e.received)}
                  </strong>
                  <div className="flex justify-end">
                    <button
                      aria-label={'Edit ' + e.name}
                      title="Edit"
                      onClick={() => {
                        setDraft({ ...e, total: String(e.total / 100), received: String(e.received / 100) });
                        document.getElementById('ar-name')?.focus();
                      }}
                    >
                      <Pencil size={15} />
                    </button>
                    <button aria-label={'Delete ' + e.name} title="Delete" onClick={() => setRemove(e)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
              {!visible.length && (
                <p className="p-8 text-center">
                  {entries.length
                    ? 'No matching client.'
                    : 'Add your first entry above to track the remaining balance.'}
                </p>
              )}
            </section>
          </>
        )}
      </div>
      {remove && (
        <Modal isOpen title="Delete entry?" size="sm" onClose={() => setRemove(undefined)}>
          <p>
            Delete the {money(remove.total)} entry for {remove.name}? This cannot be undone.
          </p>
          <div className="mt-5 flex justify-end gap-4">
            <button onClick={() => setRemove(undefined)}>Cancel</button>
            <button
              className="rounded-lg bg-red-700 px-4 py-2 text-white"
              onClick={() => commit(entries.filter((e) => e.id !== remove.id))}
            >
              Delete entry
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
