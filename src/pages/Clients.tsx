import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Edit2, Plus, Search, X, UserPlus, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useClients } from '../hooks/useClients';
import { useWorkspace } from '../context/WorkspaceContext';
import type { Client } from '../types';
import { INDIAN_STATES } from '../types';
import { TopBar } from '../components/layout/TopBar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import './PaymentReceipts.css';
import './Clients.css';
import { Modal } from '../components/ui/Modal';
import { ClientOnboardingForm } from '../components/client/ClientOnboardingForm';
import { ClientWorkspaceDrawer } from '../components/client/ClientWorkspaceDrawer';
import { loadCollections } from '../services/receivables';
import { formatCurrency, formatDate, toLocalDateString } from '../utils/formatters';
import { COMPANY_CODES, COMPANY_LABELS, requireNewClientCompany, type CompanyCode } from '../domain/company';
import { supabase } from '../lib/supabase';

type ClientFilter = 'all' | 'gst' | 'b2c';

const emptyForm = {
  name: '',
  gstin: '',
  address: '',
  state: '',
  state_code: '',
  email: '',
  phone: '',
  default_company: 'ritera' as CompanyCode,
};

const AVATAR_TINTS = [
  'bg-slate-100 text-slate-700',
  'bg-blue-50 text-blue-700',
  'bg-indigo-50 text-indigo-700',
  'bg-sky-50 text-sky-700',
  'bg-amber-50 text-amber-700',
];

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || '?'
  );
}

function tintFor(name: string) {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  return AVATAR_TINTS[hash % AVATAR_TINTS.length];
}

function companyName(client: Client) {
  return client.default_company ? COMPANY_LABELS[client.default_company] : 'Legacy client';
}
export function Clients() {
  const { workspace } = useWorkspace();
  return <Directory key={workspace.id} />;
}
function Directory() {
  const navigate = useNavigate();
  const { workspace } = useWorkspace();
  const { clients, loading, error, createClient, updateClient, refetch } = useClients();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [projectCounts, setProjectCounts] = useState<Record<string, number> | null>(null);

  const scopedClients = useMemo(
    () =>
      workspace.id === 'infinity' ? clients : clients.filter((client) => client.default_company === workspace.id),
    [clients, workspace.id],
  );

  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('');
  const [newOnly, setNewOnly] = useState(false);
  const [balances, setBalances] = useState<Record<string, number>>({});
  useEffect(() => {
    let active = true;
    loadCollections(workspace.id as CompanyCode, true)
      .then(({ accounts }) => {
        const totals: Record<string, number> = {};
        for (const a of accounts) if (a.clientId) totals[a.clientId] = (totals[a.clientId] || 0) + a.left;
        if (active) setBalances(totals);
      })
      .catch(() => {
        if (active) setBalances({});
      });
    return () => {
      active = false;
    };
  }, [workspace.id]);
  const [sort, setSort] = useState('new');
  const [editError, setEditError] = useState('');
  useEffect(() => {
    let cancelled = false;
    void supabase
      .from('projects')
      .select('client_id, company, sub_brand')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setProjectCounts(null);
          return;
        }
        const visibleClientIds = new Set(scopedClients.map((client) => client.id));
        const counts = (data || []).reduce<Record<string, number>>((result, row) => {
          if (!visibleClientIds.has(row.client_id)) return result;
          const belongs =
            workspace.id === 'infinity' ||
            row.company === workspace.id ||
            row.sub_brand?.toLowerCase().includes(workspace.id === 'ratix' ? 'ratix' : 'ritera');
          if (belongs) result[row.client_id] = (result[row.client_id] || 0) + 1;
          return result;
        }, {});
        setProjectCounts(counts);
      });
    return () => {
      cancelled = true;
    };
  }, [scopedClients, workspace.id]);

  function openCreate() {
    const defaultCompany = COMPANY_CODES.includes(workspace.id as CompanyCode)
      ? (workspace.id as CompanyCode)
      : 'ritera';
    setEditing(null);
    setForm({ ...emptyForm, default_company: defaultCompany });
    setShowForm(true);
  }

  function openEdit(client: Client) {
    setEditError('');
    setEditing(client);
    setForm({
      name: client.name,
      gstin: client.gstin || '',
      address: client.address,
      state: client.state,
      state_code: client.state_code,
      email: client.email || '',
      phone: client.phone || '',
      default_company: client.default_company || 'ritera',
    });
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        gstin: form.gstin || null,
        email: form.email || null,
        phone: form.phone || null,
        default_company: requireNewClientCompany(form.default_company),
      };
      if (editing) await updateClient(editing.id, payload);
      else {
        const created = await createClient(payload);
        setShowForm(false);
        navigate(`/clients/${created.id}`);
        return;
      }
      setShowForm(false);
      if (selectedClient?.id === editing?.id) setSelectedClient({ ...selectedClient, ...payload });
    } catch {
      setEditError('Could not save this client. Check the details and try again.');
    } finally {
      setSaving(false);
    }
  }

  const thisMonth = toLocalDateString().slice(0, 7);
  const added = (client: Client) => toLocalDateString(new Date(client.created_at)).slice(0, 7);
  const recent = scopedClients.filter((c) => added(c) === thisMonth).length;
  const gstCount = scopedClients.filter((c) => c.gstin?.trim()).length;
  const types = [
    ['gst', 'GST', gstCount, '#148366'],
    ['b2c', 'B2C', scopedClients.length - gstCount, '#7390bb'],
  ] as const;
  const locations = [...new Set(scopedClients.map((c) => c.state).filter(Boolean))].sort();
  const needle = search.toLowerCase().trim();
  const digits = needle.replace(/[^0-9]/g, '');
  const filteredClients = scopedClients.filter((c) => {
    if (filter === 'gst' && !c.gstin?.trim()) return false;
    if (filter === 'b2c' && c.gstin?.trim()) return false;
    if (company && (c.default_company || 'legacy') !== company) return false;
    if (location && c.state !== location) return false;
    if (newOnly && added(c) !== thisMonth) return false;
    if (!needle) return true;
    return (
      [c.name, companyName(c), c.email, c.phone, c.gstin, c.state].some((v) =>
        v?.toLowerCase().includes(needle),
      ) ||
      (digits.length >= 3 && /^[+\d\s()-]+$/.test(needle) && c.phone?.replace(/\D/g, '').includes(digits))
    );
  });
  if (sort === 'new' || sort === 'old')
    filteredClients.sort(
      (a, b) => (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * (sort === 'old' ? 1 : -1),
    );
  if (sort === 'balance') filteredClients.sort((a, b) => (balances[b.id] ?? -1) - (balances[a.id] ?? -1));
  if (sort === 'projects')
    filteredClients.sort((a, b) => (projectCounts?.[b.id] ?? 0) - (projectCounts?.[a.id] ?? 0));
  const narrowing = Boolean(needle || company || location || newOnly || filter !== 'all');
  function reset() {
    setSearch('');
    setCompany('');
    setLocation('');
    setNewOnly(false);
    setFilter('all');
    setSort('new');
  }
  return (
    <div>
      <div className="receipts-page directory">
        <TopBar
          hideHelpAndNotifications
          title="Clients"
          subtitle={workspace.name}
          actions={
            <button className="rp-new" onClick={openCreate}>
              <Plus size={16} />
              Add client
            </button>
          }
        />
        <div className="rp-body">
          {loading ? (
            <div role="status" className="h-24 rounded-xl animate-pulse bg-slate-100">
              <span className="sr-only">Loading clients</span>
            </div>
          ) : error ? (
            <div role="alert">
              Unable to load clients.{' '}
              <button className="underline" onClick={() => void refetch()}>
                Try again
              </button>
            </div>
          ) : (
            <section className="rp-summary" aria-label="Client summary">
              <div className="rp-collected">
                <div>
                  <span>Total clients</span>
                  <strong>{scopedClients.length}</strong>
                </div>
                <Users size={34} strokeWidth={1.35} color="#8bd9bc" aria-hidden="true" />
              </div>
              <div className="dir-added">
                <button aria-pressed={newOnly} onClick={() => setNewOnly(!newOnly)}>
                  <span>Added this month</span>
                  <strong>{recent}</strong>
                  <ChevronRight size={15} />
                </button>
              </div>
              <div className="rp-mix">
                <span>Clients by GST status</span>
                <div className="rp-track">
                  {types.map(
                    ([key, , count, color]) =>
                      count > 0 && <i key={key} style={{ flex: count, background: color }} />,
                  )}
                </div>
                <div className="rp-key">
                  {types.map(([key, label, count, color]) => (
                    <button
                      key={key}
                      aria-pressed={filter === key}
                      onClick={() => setFilter(filter === key ? 'all' : key)}
                    >
                      <i style={{ background: color }} />
                      {label} <b>{count}</b>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
          <section className="dir-list">
            <div className="rp-tools">
              <label>
                <Search size={16} />
                <input
                  value={search}
                  type="search"
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, company, email, phone or GSTIN"
                  aria-label="Search clients"
                />
              </label>
              {workspace.id === 'infinity' && (
                <select value={company} onChange={(e) => setCompany(e.target.value)} aria-label="Company">
                  <option value="">All companies</option>
                  {COMPANY_CODES.map((k) => (
                    <option key={k} value={k}>
                      {COMPANY_LABELS[k]}
                    </option>
                  ))}
                  <option value="legacy">Legacy clients</option>
                </select>
              )}
              <select value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Location">
                <option value="">All states</option>
                {locations.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort clients">
                <option value="name">Name A–Z</option>
                <option value="new">Newest first</option>
                <option value="old">Oldest first</option>
                <option value="balance">Highest outstanding</option>
                <option value="projects" disabled={!projectCounts}>
                  Most projects
                </option>
              </select>
            </div>
            {narrowing && (
              <div className="rp-results">
                <span aria-live="polite">
                  {filteredClients.length} of {scopedClients.length} clients
                  {filter !== 'all' && ' · ' + filter.toUpperCase()}
                  {newOnly && ' · Added this month'}
                </span>
                <button onClick={reset}>
                  Reset
                  <X size={13} />
                </button>
              </div>
            )}
            {loading ? (
              <div className="h-52 animate-pulse bg-slate-50" />
            ) : error ? null : !filteredClients.length ? (
              <div className="rp-empty">
                <Users size={24} />
                {narrowing ? 'No clients match these filters.' : 'No clients in this workspace yet.'}
                {!narrowing && <button onClick={openCreate}>Add client</button>}
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    {[
                      'Client',
                      'Contact',
                      'GST status',
                      'Location',
                      'Projects',
                      'Outstanding',
                      'Added',
                      'Actions',
                    ].map((name) => (
                      <th key={name}>{name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((c) => {
                    const count = projectCounts?.[c.id] ?? 0;
                    return (
                      <tr key={c.id}>
                        <td>
                          <button
                            className="dir-client"
                            onClick={() => setSelectedClient(c)}
                            aria-label={'Open ' + c.name}
                          >
                            <span aria-hidden="true" className={tintFor(c.name)}>
                              {initials(c.name)}
                            </span>
                            <span>
                              <b>{c.name}</b>
                              <small>{companyName(c)}</small>
                              {balances[c.id] > 0 && (
                                <small className="dir-mobile">{formatCurrency(balances[c.id] / 100)} due</small>
                              )}
                              <small className="dir-mobile">
                                {c.email || c.phone || c.state || 'No contact details'}
                              </small>
                            </span>
                          </button>
                        </td>
                        <td>
                          <span className="dir-contact" title={c.email || undefined}>
                            {c.email || c.phone || '—'}
                          </span>
                          {c.email && c.phone && <small>{c.phone}</small>}
                        </td>
                        <td>
                          <span className={c.gstin?.trim() ? 'dir-gst' : 'dir-b2c'}>
                            {c.gstin?.trim() ? 'GST' : 'B2C'}
                          </span>
                          {c.gstin?.trim() && <small className="dir-tax">{c.gstin}</small>}
                          <small className="dir-mobile">
                            {projectCounts && count > 0 ? count + (count === 1 ? ' project' : ' projects') : ''}
                          </small>
                        </td>
                        <td>{c.state || '—'}</td>
                        <td>{projectCounts ? count : '—'}</td>
                        <td className="dir-due">
                          {balances[c.id] == null ? '—' : formatCurrency(balances[c.id] / 100)}
                        </td>
                        <td>{formatDate(c.created_at)}</td>
                        <td>
                          <button
                            className="dir-edit"
                            onClick={() => openEdit(c)}
                            aria-label={'Edit ' + c.name}
                            title="Edit client"
                          >
                            <Edit2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
      <Modal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit client' : 'New client onboarding'}
        icon={<UserPlus size={18} />}
        size={editing ? 'md' : 'xl'}
      >
        {!editing ? (
          <ClientOnboardingForm
            createClient={createClient}
            onCreated={(clientId) => {
              setShowForm(false);
              navigate(`/clients/${clientId}`);
            }}
            onCancel={() => setShowForm(false)}
          />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Name"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              required
              placeholder="Client / company name"
            />
            <Input
              label="GSTIN (optional)"
              value={form.gstin}
              onChange={(event) => setForm((current) => ({ ...current, gstin: event.target.value }))}
              placeholder="22AAAAA0000A1Z5"
            />
            <Input
              label="Address"
              value={form.address}
              onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))}
              placeholder="Full billing address"
            />
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-slate-700">State</label>
              <select
                value={form.state_code}
                onChange={(event) => {
                  const state = INDIAN_STATES.find((item) => item.code === event.target.value);
                  setForm((current) => ({ ...current, state_code: event.target.value, state: state?.name || '' }));
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select state</option>
                {INDIAN_STATES.map((state) => (
                  <option key={state.code} value={state.code}>
                    {state.name} ({state.code})
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="client@email.com"
            />
            <Input
              label="Phone (optional)"
              value={form.phone}
              onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              placeholder="+91 98765 43210"
            />
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-slate-700">Company</label>
              <select
                value={form.default_company}
                onChange={(event) =>
                  setForm((current) => ({ ...current, default_company: event.target.value as CompanyCode }))
                }
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {COMPANY_CODES.map((company) => (
                  <option key={company} value={company}>
                    {COMPANY_LABELS[company]}
                  </option>
                ))}
              </select>
            </div>
            {editError && (
              <p role="alert" className="text-sm text-red-700">
                {editError}
              </p>
            )}
            <Button type="submit" loading={saving} className="w-full">
              Update client
            </Button>
          </form>
        )}
      </Modal>

      <ClientWorkspaceDrawer
        client={selectedClient}
        outstandingMinor={selectedClient ? balances[selectedClient.id] : undefined}
        workspaceId={workspace.id}
        onClose={() => setSelectedClient(null)}
        onEdit={(client) => {
          setSelectedClient(null);
          openEdit(client);
        }}
        onDeleted={refetch}
      />
    </div>
  );
}
