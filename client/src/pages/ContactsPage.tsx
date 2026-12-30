import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, Download, Plus, Search, UserPlus, Users, X } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { formatCurrency, formatDateShort, formatRelative, pluralize } from '../lib/format';
import { useCurrency } from '../context/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';
import { ContactStatusBadge } from '../components/ui/Badge';
import { EmptyState, ErrorState, Skeleton, Spinner } from '../components/ui/States';
import { ContactModal } from '../components/modals/ContactModal';
import { EMPTY_RELATED, RelatedModals, type RelatedModalsState } from '../components/modals/RelatedModals';
import { ContactDrawer } from '../components/drawers/ContactDrawer';
import type { Company, Contact, Deal, TeamMember } from '../types';

const STATUS_FILTERS = [
  { value: '', label: 'All statuses' },
  { value: 'lead', label: 'Lead' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'customer', label: 'Customer' },
  { value: 'churned', label: 'Churned' },
];

const SORT_OPTIONS = [
  { value: 'recent', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'company', label: 'Company A–Z' },
  { value: 'value', label: 'Pipeline value' },
  { value: 'activity', label: 'Recent activity' },
];

function ContactsTableSkeleton() {
  return (
    <div className="table-skeleton">
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div className="table-skeleton__row" key={row}>
          <Skeleton width={38} height={38} radius={12} />
          <div className="table-skeleton__grow">
            <Skeleton width="42%" height={14} />
            <Skeleton width="30%" height={12} style={{ marginTop: 7 }} />
          </div>
          <Skeleton width={110} height={14} />
          <Skeleton width={84} height={22} radius={999} />
          <Skeleton width={110} height={14} />
          <Skeleton width={76} height={14} />
        </div>
      ))}
    </div>
  );
}

export function ContactsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Keep URL updates chainable when several happen in one tick (e.g. create -> open drawer + close modal).
  const paramsRef = useRef(searchParams);
  paramsRef.current = searchParams;
  const toast = useToast();
  const currency = useCurrency();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [owner, setOwner] = useState('');
  const [sort, setSort] = useState('recent');
  const [drawerVersion, setDrawerVersion] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [contactModal, setContactModal] = useState<{ open: boolean; contact: Contact | null }>({ open: false, contact: null });
  const [related, setRelated] = useState<RelatedModalsState>(EMPTY_RELATED);

  const creating = searchParams.get('new') === '1';
  const openId = searchParams.get('open');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('q', debouncedSearch);
    if (status) params.set('status', status);
    if (owner) params.set('owner_id', owner);
    if (sort !== 'recent') params.set('sort', sort);
    const text = params.toString();
    return `/contacts${text ? `?${text}` : ''}`;
  }, [debouncedSearch, status, owner, sort]);

  const list = useApi<{ items: Contact[]; total: number }>(query);
  const team = useApi<{ items: TeamMember[] }>('/team');
  const companies = useApi<{ items: Company[]; total: number }>('/companies?sort=name');
  const allContacts = useApi<{ items: Contact[]; total: number }>('/contacts?sort=name');
  const allDeals = useApi<{ items: Deal[]; total: number }>('/deals?sort=recent');

  const owners = team.data?.items ?? [];
  const companyOptions = companies.data?.items ?? [];
  const contactOptions = allContacts.data?.items ?? [];
  const dealOptions = allDeals.data?.items ?? [];
  const items = list.data?.items ?? [];

  const filtered = Boolean(debouncedSearch || status || owner || sort !== 'recent');
  const stats = useMemo(
    () => ({
      leads: items.filter((contact) => contact.status === 'lead' || contact.status === 'qualified').length,
      openValue: items.reduce((total, contact) => total + contact.open_value, 0),
      wonValue: items.reduce((total, contact) => total + contact.won_value, 0),
    }),
    [items],
  );

  function commitParams(next: URLSearchParams) {
    paramsRef.current = next;
    setSearchParams(next, { replace: true });
  }

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(paramsRef.current);
    if (value === null) next.delete(key);
    else next.set(key, value);
    commitParams(next);
  }

  function openCreated(id: string) {
    const next = new URLSearchParams(paramsRef.current);
    next.delete('new');
    next.set('open', id);
    commitParams(next);
  }

  function clearFilters() {
    setSearch('');
    setStatus('');
    setOwner('');
    setSort('recent');
  }

  async function refreshAll() {
    await Promise.all([list.reload(), allContacts.reload(), companies.reload()]);
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const filename = await api.download('contacts');
      toast.success(`Exported ${filename}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <div className="eyebrow">Relationships</div>
          <h1>Contacts</h1>
          <p className="page-head__sub">Every person behind your pipeline, with the context to reach out well.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn-secondary" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? <Spinner size={16} /> : <Download size={16} />} Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setParam('new', '1')}>
            <Plus size={16} /> Add contact
          </button>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
            <Users size={17} />
          </span>
          <div>
            <span>Contacts in view</span>
            <strong>{items.length}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#fbf2e1', color: '#b87316' }}>
            <UserPlus size={17} />
          </span>
          <div>
            <span>Leads &amp; qualified</span>
            <strong>{stats.leads}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e5f3eb', color: '#2c8a58' }}>
            <span className="stat-strip__glyph">$</span>
          </span>
          <div>
            <span>Open pipeline</span>
            <strong>{formatCurrency(stats.openValue, currency, true)}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#f0ecfd', color: '#6b4fd6' }}>
            <span className="stat-strip__glyph">★</span>
          </span>
          <div>
            <span>Won revenue</span>
            <strong>{formatCurrency(stats.wonValue, currency, true)}</strong>
          </div>
        </div>
      </div>

      <section className="card table-card">
        <div className="toolbar">
          <div className="toolbar__search">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email, title, or company…"
              aria-label="Search contacts"
            />
            {search && (
              <button type="button" className="toolbar__clear" onClick={() => setSearch('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>
          <div className="toolbar__filters">
            <select
              className="select select--compact"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Filter by status"
            >
              {STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              className="select select--compact"
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
              aria-label="Filter by owner"
            >
              <option value="">All owners</option>
              {owners.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
            <select
              className="select select--compact"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sort contacts"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {filtered && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                Clear
              </button>
            )}
          </div>
        </div>

        {list.error && !list.data ? (
          <ErrorState message={list.error} onRetry={() => void list.reload()} />
        ) : list.loading && !list.data ? (
          <ContactsTableSkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Users}
            title={filtered ? 'No contacts match these filters' : 'No contacts yet'}
            text={
              filtered
                ? 'Try a different search term or broaden your filters to see more people.'
                : 'Add the first person in your network and start tracking every conversation in one place.'
            }
            action={
              filtered ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setParam('new', '1')}>
                  <Plus size={15} /> Add contact
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table contacts-table">
                <thead>
                  <tr>
                    <th>Contact</th>
                    <th>Company</th>
                    <th>Status</th>
                    <th>Owner</th>
                    <th className="num">Open pipeline</th>
                    <th>Last activity</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((contact) => (
                    <tr
                      key={contact.id}
                      className={`is-clickable ${openId === contact.id ? 'is-selected' : ''}`}
                      tabIndex={0}
                      onClick={() => setParam('open', contact.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setParam('open', contact.id);
                        }
                      }}
                    >
                      <td>
                        <div className="cell-primary">
                          <Avatar name={contact.name} color={contact.owner_color} size="sm" />
                          <div>
                            <strong>{contact.name}</strong>
                            <span>{contact.email || contact.title || 'No email on file'}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {contact.company_name ? (
                          <span className="cell-text">{contact.company_name}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <ContactStatusBadge status={contact.status} />
                      </td>
                      <td>
                        {contact.owner_name ? (
                          <div className="cell-owner">
                            <Avatar name={contact.owner_name} color={contact.owner_color} size="xs" />
                            <span>{contact.owner_name}</span>
                          </div>
                        ) : (
                          <span className="muted">Unassigned</span>
                        )}
                      </td>
                      <td className="num">
                        <div className="cell-stack">
                          <strong>{formatCurrency(contact.open_value, currency, true)}</strong>
                          <span>
                            {contact.open_deals === 0 ? 'No open deals' : pluralize(contact.open_deals, 'open deal')}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span>{contact.last_activity_at ? formatRelative(contact.last_activity_at) : '—'}</span>
                          <span>
                            {contact.open_tasks > 0
                              ? `${contact.open_tasks} open task${contact.open_tasks === 1 ? '' : 's'}`
                              : contact.last_activity_at
                                ? formatDateShort(contact.last_activity_at)
                                : 'No activity yet'}
                          </span>
                        </div>
                      </td>
                      <td className="cell-action">
                        <ChevronRight size={17} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span>
                Showing <strong>{items.length}</strong> contact{items.length === 1 ? '' : 's'}
              </span>
              <span className="table-foot__note">Click a row to open the full relationship record.</span>
            </div>
          </>
        )}
      </section>

      <ContactDrawer
        contactId={openId}
        refreshToken={drawerVersion}
        onClose={() => setParam('open', null)}
        onChanged={async () => {
          await Promise.all([list.reload(), allContacts.reload()]);
        }}
        onDeleted={async () => {
          await refreshAll();
        }}
        onEdit={(contact) => setContactModal({ open: true, contact })}
        onAddDeal={(contact) => setRelated((current) => ({ ...current, deal: { contactId: contact.id, companyId: contact.company_id ?? '' } }))}
        onAddTask={(contact) => setRelated((current) => ({ ...current, task: { contactId: contact.id } }))}
        onLogActivity={(contact) =>
          setRelated((current) => ({
            ...current,
            activity: { contactId: contact.id, companyId: contact.company_id ?? '' },
          }))
        }
      />

      <ContactModal
        open={creating || contactModal.open}
        contact={creating ? null : contactModal.contact}
        companies={companyOptions}
        owners={owners}
        onClose={() => {
          if (creating) setParam('new', null);
          else setContactModal({ open: false, contact: null });
        }}
        onSaved={async (contact) => {
          const wasEdit = Boolean(contactModal.contact);
          await refreshAll();
          if (wasEdit) {
            setDrawerVersion((value) => value + 1);
          } else {
            openCreated(contact.id);
          }
        }}
      />

      <RelatedModals
        state={related}
        companies={companyOptions}
        contacts={contactOptions}
        deals={dealOptions}
        owners={owners}
        onClose={(kind) => setRelated((current) => ({ ...current, [kind]: null }))}
        onSaved={async () => {
          await refreshAll();
          if (openId) setDrawerVersion((value) => value + 1);
        }}
      />
    </div>
  );
}
