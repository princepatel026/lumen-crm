import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, ChevronRight, Download, Plus, Search, Users, X } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { formatCurrency, pluralize } from '../lib/format';
import { useCurrency } from '../context/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState, ErrorState, Skeleton, Spinner } from '../components/ui/States';
import { CompanyModal } from '../components/modals/CompanyModal';
import { ContactModal } from '../components/modals/ContactModal';
import { EMPTY_RELATED, RelatedModals, type RelatedModalsState } from '../components/modals/RelatedModals';
import { CompanyDrawer } from '../components/drawers/CompanyDrawer';
import type { Company, Contact, Deal, TeamMember } from '../types';

const SORT_OPTIONS = [
  { value: 'recent', label: 'Newest first' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'value', label: 'Open pipeline' },
  { value: 'contacts', label: 'Most contacts' },
];

function TableSkeleton() {
  return (
    <div className="table-skeleton">
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div className="table-skeleton__row" key={row}>
          <Skeleton width={38} height={38} radius={12} />
          <div className="table-skeleton__grow">
            <Skeleton width="46%" height={14} />
            <Skeleton width="28%" height={12} style={{ marginTop: 7 }} />
          </div>
          <Skeleton width={96} height={22} radius={999} />
          <Skeleton width={64} height={14} />
          <Skeleton width={90} height={14} />
          <Skeleton width={100} height={14} />
        </div>
      ))}
    </div>
  );
}

export function CompaniesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Keep URL updates chainable when several happen in one tick (e.g. create -> open drawer + close modal).
  const paramsRef = useRef(searchParams);
  paramsRef.current = searchParams;
  const toast = useToast();
  const currency = useCurrency();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [owner, setOwner] = useState('');
  const [sort, setSort] = useState('recent');
  const [drawerVersion, setDrawerVersion] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [companyModal, setCompanyModal] = useState<{ open: boolean; company: Company | null }>({ open: false, company: null });
  const [contactModal, setContactModal] = useState<{ open: boolean; defaultCompanyId: string }>({
    open: false,
    defaultCompanyId: '',
  });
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
    if (industry) params.set('industry', industry);
    if (owner) params.set('owner_id', owner);
    if (sort !== 'recent') params.set('sort', sort);
    const text = params.toString();
    return `/companies${text ? `?${text}` : ''}`;
  }, [debouncedSearch, industry, owner, sort]);

  const list = useApi<{ items: Company[]; total: number }>(query);
  const allCompanies = useApi<{ items: Company[]; total: number }>('/companies?sort=name');
  const team = useApi<{ items: TeamMember[] }>('/team');
  const allContacts = useApi<{ items: Contact[]; total: number }>('/contacts?sort=name');
  const allDeals = useApi<{ items: Deal[]; total: number }>('/deals?sort=recent');

  const owners = team.data?.items ?? [];
  const companyOptions = allCompanies.data?.items ?? [];
  const contactOptions = allContacts.data?.items ?? [];
  const dealOptions = allDeals.data?.items ?? [];
  const items = list.data?.items ?? [];

  const industries = useMemo(
    () => [...new Set(companyOptions.map((company) => company.industry).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [companyOptions],
  );

  const filtered = Boolean(debouncedSearch || industry || owner || sort !== 'recent');
  const stats = useMemo(
    () => ({
      contacts: items.reduce((total, company) => total + company.contact_count, 0),
      openValue: items.reduce((total, company) => total + company.open_value, 0),
      wonValue: items.reduce((total, company) => total + company.won_value, 0),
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
    setIndustry('');
    setOwner('');
    setSort('recent');
  }

  async function refreshAll() {
    await Promise.all([list.reload(), allCompanies.reload(), allContacts.reload()]);
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const filename = await api.download('companies');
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
          <div className="eyebrow">Accounts</div>
          <h1>Companies</h1>
          <p className="page-head__sub">The organisations you sell to — contacts, deals, and revenue at a glance.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn-secondary" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? <Spinner size={16} /> : <Download size={16} />} Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setParam('new', '1')}>
            <Plus size={16} /> Add company
          </button>
        </div>
      </div>

      <div className="stat-strip stat-strip--3">
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#edf1fe', color: '#4265d6' }}>
            <Building2 size={17} />
          </span>
          <div>
            <span>Companies in view</span>
            <strong>{items.length}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
            <Users size={17} />
          </span>
          <div>
            <span>Contacts across accounts</span>
            <strong>{stats.contacts}</strong>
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
              placeholder="Search company, industry, website, or location…"
              aria-label="Search companies"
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
              value={industry}
              onChange={(event) => setIndustry(event.target.value)}
              aria-label="Filter by industry"
            >
              <option value="">All industries</option>
              {industries.map((item) => (
                <option key={item} value={item}>
                  {item}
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
              aria-label="Sort companies"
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
          <TableSkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={filtered ? 'No companies match these filters' : 'No companies yet'}
            text={
              filtered
                ? 'Try a different search term or broaden your filters.'
                : 'Add the organisations you work with to keep contacts and deals organised.'
            }
            action={
              filtered ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setParam('new', '1')}>
                  <Plus size={15} /> Add company
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table companies-table">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Industry</th>
                    <th className="num">Contacts</th>
                    <th className="num">Open pipeline</th>
                    <th className="num">Won revenue</th>
                    <th>Owner</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((company) => (
                    <tr
                      key={company.id}
                      className={`is-clickable ${openId === company.id ? 'is-selected' : ''}`}
                      tabIndex={0}
                      onClick={() => setParam('open', company.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setParam('open', company.id);
                        }
                      }}
                    >
                      <td>
                        <div className="cell-primary">
                          <span className="company-mark" aria-hidden="true">
                            {company.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <strong>{company.name}</strong>
                            <span>{company.domain || company.location || 'No website on file'}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {company.industry ? (
                          <span className="badge badge--neutral">{company.industry}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="num">
                        <div className="cell-stack cell-stack--right">
                          <strong>{company.contact_count}</strong>
                          <span>{company.location || 'No location'}</span>
                        </div>
                      </td>
                      <td className="num">
                        <div className="cell-stack cell-stack--right">
                          <strong>{formatCurrency(company.open_value, currency, true)}</strong>
                          <span>{pluralize(company.deal_count, 'deal')}</span>
                        </div>
                      </td>
                      <td className="num">
                        <strong>{formatCurrency(company.won_value, currency, true)}</strong>
                      </td>
                      <td>
                        {company.owner_name ? (
                          <div className="cell-owner">
                            <Avatar name={company.owner_name} color={company.owner_color} size="xs" />
                            <span>{company.owner_name}</span>
                          </div>
                        ) : (
                          <span className="muted">Unassigned</span>
                        )}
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
                Showing <strong>{items.length}</strong> compan{items.length === 1 ? 'y' : 'ies'}
              </span>
              <span className="table-foot__note">Click a row to open contacts, deals, and activity for that account.</span>
            </div>
          </>
        )}
      </section>

      <CompanyDrawer
        companyId={openId}
        refreshToken={drawerVersion}
        onClose={() => setParam('open', null)}
        onDeleted={async () => {
          await refreshAll();
        }}
        onEdit={(company) => setCompanyModal({ open: true, company })}
        onAddContact={(company) => setContactModal({ open: true, defaultCompanyId: company.id })}
        onAddDeal={(company) => setRelated((current) => ({ ...current, deal: { companyId: company.id } }))}
        onLogActivity={(company) => setRelated((current) => ({ ...current, activity: { companyId: company.id } }))}
      />

      <CompanyModal
        open={creating || companyModal.open}
        company={creating ? null : companyModal.company}
        owners={owners}
        onClose={() => {
          if (creating) setParam('new', null);
          else setCompanyModal({ open: false, company: null });
        }}
        onSaved={async (company) => {
          const wasEdit = Boolean(companyModal.company);
          await refreshAll();
          if (wasEdit) {
            setDrawerVersion((value) => value + 1);
          } else {
            openCreated(company.id);
          }
        }}
      />

      <ContactModal
        open={contactModal.open}
        contact={null}
        companies={companyOptions}
        owners={owners}
        defaultCompanyId={contactModal.defaultCompanyId}
        onClose={() => setContactModal({ open: false, defaultCompanyId: '' })}
        onSaved={async () => {
          await refreshAll();
          if (openId) setDrawerVersion((value) => value + 1);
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
