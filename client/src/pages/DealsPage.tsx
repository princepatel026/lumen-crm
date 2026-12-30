import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  ChevronRight,
  Download,
  GripVertical,
  Handshake,
  KanbanSquare,
  List,
  Plus,
  Search,
  Target,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { OPEN_STAGES, STAGES, STAGE_META } from '../lib/constants';
import { formatCurrency, formatDateShort, firstName } from '../lib/format';
import { useCurrency } from '../context/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';
import { StageBadge } from '../components/ui/Badge';
import { EmptyState, ErrorState, Skeleton, Spinner } from '../components/ui/States';
import { DealModal } from '../components/modals/DealModal';
import { EMPTY_RELATED, RelatedModals, type RelatedModalsState } from '../components/modals/RelatedModals';
import { DealDrawer } from '../components/drawers/DealDrawer';
import type { Company, Contact, Deal, DealStage, TeamMember } from '../types';

const SORT_OPTIONS = [
  { value: 'recent', label: 'Recently updated' },
  { value: 'value', label: 'Highest value' },
  { value: 'close', label: 'Close date' },
  { value: 'created', label: 'Newest created' },
  { value: 'title', label: 'Name A–Z' },
];

function isOpenStage(stage: DealStage): boolean {
  return stage !== 'won' && stage !== 'lost';
}

function BoardSkeleton() {
  return (
    <div className="board board--loading">
      {OPEN_STAGES.map((stage) => (
        <div className="board-col" key={stage}>
          <div className="board-col__head">
            <Skeleton width={110} height={15} />
            <Skeleton width={54} height={15} />
          </div>
          <Skeleton width="100%" height={128} radius={14} />
          <Skeleton width="100%" height={116} radius={14} />
          <Skeleton width="100%" height={104} radius={14} />
        </div>
      ))}
    </div>
  );
}

export function DealsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Keep URL updates chainable when several happen in one tick (e.g. create -> open drawer + close modal).
  const paramsRef = useRef(searchParams);
  paramsRef.current = searchParams;
  const toast = useToast();
  const currency = useCurrency();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [owner, setOwner] = useState('');
  const [sort, setSort] = useState('recent');
  const [view, setView] = useState<'board' | 'list'>(() => (searchParams.get('view') === 'list' ? 'list' : 'board'));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<DealStage | null>(null);
  const [creatingStage, setCreatingStage] = useState<DealStage>('new');
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
  const [related, setRelated] = useState<RelatedModalsState>(EMPTY_RELATED);
  const [drawerVersion, setDrawerVersion] = useState(0);
  const [exporting, setExporting] = useState(false);

  const creating = searchParams.get('new') === '1';
  const openId = searchParams.get('open');
  const stageParam = searchParams.get('stage');
  const stageFocus: DealStage | '' = STAGES.includes(stageParam as DealStage) ? (stageParam as DealStage) : '';

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim().toLowerCase()), 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  const deals = useApi<{ items: Deal[]; total: number }>('/deals?sort=recent');
  const team = useApi<{ items: TeamMember[] }>('/team');
  const companies = useApi<{ items: Company[]; total: number }>('/companies?sort=name');
  const contacts = useApi<{ items: Contact[]; total: number }>('/contacts?sort=name');

  const allDeals = useMemo(() => deals.data?.items ?? [], [deals.data]);
  const owners = team.data?.items ?? [];
  const companyOptions = companies.data?.items ?? [];
  const contactOptions = contacts.data?.items ?? [];
  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredDeals = useMemo(() => {
    const list = allDeals.filter((deal) => {
      if (owner && deal.owner_id !== owner) return false;
      if (stageFocus && deal.stage !== stageFocus) return false;
      if (debouncedSearch) {
        const haystack = `${deal.title} ${deal.company_name} ${deal.contact_name} ${deal.source}`.toLowerCase();
        if (!haystack.includes(debouncedSearch)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      if (sort === 'value') return b.value - a.value;
      if (sort === 'close') {
        if (!a.expected_close_date) return 1;
        if (!b.expected_close_date) return -1;
        return a.expected_close_date.localeCompare(b.expected_close_date);
      }
      if (sort === 'created') return b.created_at.localeCompare(a.created_at);
      if (sort === 'title') return a.title.localeCompare(b.title);
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [allDeals, owner, stageFocus, debouncedSearch, sort]);

  const stats = useMemo(() => {
    const open = allDeals.filter((deal) => isOpenStage(deal.stage));
    const won = allDeals.filter((deal) => deal.stage === 'won');
    const lost = allDeals.filter((deal) => deal.stage === 'lost');
    return {
      openValue: open.reduce((total, deal) => total + deal.value, 0),
      weighted: open.reduce((total, deal) => total + (deal.value * deal.probability) / 100, 0),
      openCount: open.length,
      wonValue: won.reduce((total, deal) => total + deal.value, 0),
      winRate: won.length + lost.length > 0 ? (won.length / (won.length + lost.length)) * 100 : 0,
    };
  }, [allDeals]);

  const filtered = Boolean(debouncedSearch || owner || stageFocus);
  const visibleStages = stageFocus ? [stageFocus] : STAGES;
  const boardTotals = useMemo(() => {
    const totals: Record<string, { count: number; value: number }> = {};
    for (const stage of STAGES) totals[stage] = { count: 0, value: 0 };
    for (const deal of filteredDeals) {
      const entry = totals[deal.stage];
      if (entry) {
        entry.count += 1;
        entry.value += deal.value;
      }
    }
    return totals;
  }, [filteredDeals]);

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

  function openNew(stage: DealStage) {
    setCreatingStage(stage);
    setEditingDeal(null);
    setParam('new', '1');
  }

  function openCreated(id: string) {
    const next = new URLSearchParams(paramsRef.current);
    next.delete('new');
    next.set('open', id);
    commitParams(next);
  }

  function clearFilters() {
    setSearch('');
    setOwner('');
    setSort('recent');
    if (stageFocus) setParam('stage', null);
  }

  function switchView(next: 'board' | 'list') {
    setView(next);
    setParam('view', next === 'list' ? 'list' : null);
  }

  async function refreshAll() {
    await Promise.all([deals.reload(), contacts.reload(), companies.reload()]);
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const filename = await api.download('deals');
      toast.success(`Exported ${filename}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  async function moveDeal(dealId: string, stage: DealStage) {
    const deal = allDeals.find((item) => item.id === dealId);
    if (!deal || deal.stage === stage) return;
    const previous = allDeals;
    const optimistic: Deal = { ...deal, stage, probability: STAGE_META[stage].probability };
    deals.setData((current) =>
      current
        ? { ...current, items: current.items.map((item) => (item.id === dealId ? optimistic : item)) }
        : current,
    );
    try {
      const result = await api.patch<{ deal: Deal }>(`/deals/${dealId}`, { stage });
      deals.setData((current) =>
        current ? { ...current, items: current.items.map((item) => (item.id === dealId ? result.deal : item)) } : current,
      );
      toast.success(`“${deal.title}” moved to ${STAGE_META[stage].label}.`);
      if (openId === dealId) setDrawerVersion((value) => value + 1);
    } catch (error) {
      deals.setData({ items: previous, total: previous.length });
      toast.error(errorMessage(error));
    }
  }

  function handleDragStart(event: DragEvent<HTMLElement>, deal: Deal) {
    event.dataTransfer.setData('text/plain', deal.id);
    event.dataTransfer.effectAllowed = 'move';
    setDraggingId(deal.id);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDragOverStage(null);
  }

  function handleDragOver(event: DragEvent<HTMLElement>, stage: DealStage) {
    if (!draggingId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverStage !== stage) setDragOverStage(stage);
  }

  function handleDrop(event: DragEvent<HTMLElement>, stage: DealStage) {
    event.preventDefault();
    const dealId = event.dataTransfer.getData('text/plain') || draggingId;
    handleDragEnd();
    if (dealId) void moveDeal(dealId, stage);
  }

  function dealDateClass(deal: Deal): string {
    if (!isOpenStage(deal.stage) || !deal.expected_close_date) return '';
    return deal.expected_close_date < todayIso ? 'is-overdue' : '';
  }

  const loading = deals.loading && !deals.data;
  const loadError = deals.error && !deals.data;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <div className="eyebrow">Pipeline</div>
          <h1>Deals</h1>
          <p className="page-head__sub">Drag deals between stages to keep your forecast honest and your team aligned.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn-secondary" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? <Spinner size={16} /> : <Download size={16} />} Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openNew('new')}>
            <Plus size={16} /> New deal
          </button>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
            <Wallet size={17} />
          </span>
          <div>
            <span>Open pipeline</span>
            <strong>{formatCurrency(stats.openValue, currency, true)}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#f0ecfd', color: '#6b4fd6' }}>
            <Target size={17} />
          </span>
          <div>
            <span>Weighted forecast</span>
            <strong>{formatCurrency(stats.weighted, currency, true)}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#edf1fe', color: '#4265d6' }}>
            <Handshake size={17} />
          </span>
          <div>
            <span>Open deals</span>
            <strong>{stats.openCount}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e5f3eb', color: '#2c8a58' }}>
            <TrendingUp size={17} />
          </span>
          <div>
            <span>Closed won</span>
            <strong>
              {formatCurrency(stats.wonValue, currency, true)}
              <small className="stat-strip__extra">{stats.winRate.toFixed(0)}% win rate</small>
            </strong>
          </div>
        </div>
      </div>

      <div className="card board-toolbar">
        <div className="toolbar__search">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search deals, companies, or contacts…"
            aria-label="Search deals"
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
            value={stageFocus}
            onChange={(event) => setParam('stage', event.target.value || null)}
            aria-label="Filter by stage"
          >
            <option value="">All stages</option>
            {STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_META[stage].label}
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
            className={`select select--compact ${view === 'board' ? 'select--quiet' : ''}`}
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Sort deals"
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
          <div className="view-toggle" role="group" aria-label="Switch view">
            <button
              type="button"
              className={view === 'board' ? 'is-active' : ''}
              onClick={() => switchView('board')}
              aria-pressed={view === 'board'}
            >
              <KanbanSquare size={15} /> Board
            </button>
            <button
              type="button"
              className={view === 'list' ? 'is-active' : ''}
              onClick={() => switchView('list')}
              aria-pressed={view === 'list'}
            >
              <List size={15} /> List
            </button>
          </div>
        </div>
      </div>

      {loadError ? (
        <div className="card">
          <ErrorState message={deals.error} onRetry={() => void deals.reload()} />
        </div>
      ) : loading ? (
        <BoardSkeleton />
      ) : view === 'board' ? (
        filteredDeals.length === 0 && filtered ? (
          <div className="card">
            <EmptyState
              icon={Handshake}
              title="No deals match these filters"
              text="Try clearing the search or choosing a different stage or owner."
              action={
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              }
            />
          </div>
        ) : (
          <>
            <div className="board-scroll">
              <div className={`board ${stageFocus ? 'board--single' : ''} ${draggingId ? 'is-dragging' : ''}`}>
                {visibleStages.map((stage) => {
                  const meta = STAGE_META[stage];
                  const stageDeals = filteredDeals.filter((deal) => deal.stage === stage);
                  const totals = boardTotals[stage];
                  return (
                    <section
                      key={stage}
                      className={`board-col ${dragOverStage === stage ? 'is-over' : ''}`}
                      onDragOver={(event) => handleDragOver(event, stage)}
                      onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                          setDragOverStage((current) => (current === stage ? null : current));
                        }
                      }}
                      onDrop={(event) => handleDrop(event, stage)}
                      aria-label={`${meta.columnLabel} stage`}
                    >
                      <header className="board-col__head">
                        <div className="board-col__title">
                          <span className="board-col__dot" style={{ backgroundColor: meta.color }} />
                          <strong>{meta.columnLabel}</strong>
                          <span className="count-pill">{totals.count}</span>
                        </div>
                        <span className="board-col__total">{formatCurrency(totals.value, currency, true)}</span>
                      </header>

                      <div className="board-col__cards">
                        {stageDeals.map((deal) => (
                          <article
                            key={deal.id}
                            className={`deal-card ${draggingId === deal.id ? 'is-dragging' : ''} ${openId === deal.id ? 'is-selected' : ''}`}
                            draggable
                            onDragStart={(event) => handleDragStart(event, deal)}
                            onDragEnd={handleDragEnd}
                            onClick={() => {
                              if (!draggingId) setParam('open', deal.id);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setParam('open', deal.id);
                              }
                            }}
                            tabIndex={0}
                            role="button"
                            aria-label={`Open deal ${deal.title}`}
                          >
                            <div className="deal-card__top">
                              <span className="deal-card__company">
                                <Building2 size={12} />
                                {deal.company_name || 'No company'}
                              </span>
                              <GripVertical size={15} className="deal-card__grip" aria-hidden="true" />
                            </div>
                            <h3 className="deal-card__title">{deal.title}</h3>
                            <div className="deal-card__value">{formatCurrency(deal.value, currency, true)}</div>
                            <div className="deal-card__meta">
                              <span className={`deal-card__date ${dealDateClass(deal)}`}>
                                <CalendarDays size={12} />
                                {isOpenStage(deal.stage)
                                  ? deal.expected_close_date
                                    ? formatDateShort(deal.expected_close_date)
                                    : 'No close date'
                                  : deal.closed_at
                                    ? formatDateShort(deal.closed_at)
                                    : '—'}
                              </span>
                              <span className="deal-card__prob">{deal.probability}%</span>
                            </div>
                            <div className="deal-card__foot">
                              {deal.contact_name ? (
                                <span className="deal-card__contact">
                                  <Avatar name={deal.contact_name} color={deal.owner_color} size="xs" />
                                  {firstName(deal.contact_name)}
                                </span>
                              ) : (
                                <span className="deal-card__contact deal-card__contact--muted">No contact</span>
                              )}
                              {deal.owner_name && (
                                <Avatar name={deal.owner_name} color={deal.owner_color} size="xs" title={deal.owner_name} />
                              )}
                            </div>
                          </article>
                        ))}
                        {stageDeals.length === 0 && (
                          <div className="board-col__empty">
                            {draggingId ? 'Drop here to move this deal' : 'No deals in this stage'}
                          </div>
                        )}
                      </div>

                      <button type="button" className="board-col__add" onClick={() => openNew(stage)}>
                        <Plus size={14} /> Add deal
                      </button>
                    </section>
                  );
                })}
              </div>
            </div>
            <p className="board-hint">
              <GripVertical size={13} /> Tip: drag a card to another column to update its stage and probability.
            </p>
          </>
        )
      ) : filteredDeals.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Handshake}
            title={filtered ? 'No deals match these filters' : 'No deals yet'}
            text={
              filtered
                ? 'Try clearing the search or choosing a different stage or owner.'
                : 'Create your first opportunity to start tracking pipeline value.'
            }
            action={
              filtered ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openNew('new')}>
                  <Plus size={15} /> New deal
                </button>
              )
            }
          />
        </div>
      ) : (
        <section className="card table-card">
          <div className="table-scroll">
            <table className="data-table deals-table">
              <thead>
                <tr>
                  <th>Deal</th>
                  <th>Stage</th>
                  <th className="num">Value</th>
                  <th className="num">Probability</th>
                  <th>Expected close</th>
                  <th>Owner</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filteredDeals.map((deal) => (
                  <tr
                    key={deal.id}
                    className={`is-clickable ${openId === deal.id ? 'is-selected' : ''}`}
                    tabIndex={0}
                    onClick={() => setParam('open', deal.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setParam('open', deal.id);
                      }
                    }}
                  >
                    <td>
                      <div className="cell-primary">
                        <span
                          className="cell-icon"
                          style={{ backgroundColor: STAGE_META[deal.stage].soft, color: STAGE_META[deal.stage].color }}
                        >
                          <Handshake size={15} />
                        </span>
                        <div>
                          <strong>{deal.title}</strong>
                          <span>{deal.company_name || 'No company'}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <StageBadge stage={deal.stage} />
                    </td>
                    <td className="num">
                      <strong>{formatCurrency(deal.value, currency)}</strong>
                    </td>
                    <td className="num">{deal.probability}%</td>
                    <td>
                      <span className={dealDateClass(deal) === 'is-overdue' ? 'text-danger' : ''}>
                        {formatDateShort(deal.expected_close_date)}
                      </span>
                    </td>
                    <td>
                      {deal.owner_name ? (
                        <div className="cell-owner">
                          <Avatar name={deal.owner_name} color={deal.owner_color} size="xs" />
                          <span>{deal.owner_name}</span>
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
              Showing <strong>{filteredDeals.length}</strong> deal{filteredDeals.length === 1 ? '' : 's'}
            </span>
            <span className="table-foot__note">
              Weighted value in view:{' '}
              {formatCurrency(
                filteredDeals.reduce((total, deal) => total + (deal.value * deal.probability) / 100, 0),
                currency,
                true,
              )}
            </span>
          </div>
        </section>
      )}

      <DealDrawer
        dealId={openId}
        refreshToken={drawerVersion}
        onClose={() => setParam('open', null)}
        onChanged={async () => {
          await refreshAll();
        }}
        onDeleted={async () => {
          await refreshAll();
        }}
        onEdit={(deal) => setEditingDeal(deal)}
        onAddTask={(deal) => setRelated((current) => ({ ...current, task: { dealId: deal.id, contactId: deal.contact_id ?? '' } }))}
        onLogActivity={(deal) =>
          setRelated((current) => ({
            ...current,
            activity: { dealId: deal.id, contactId: deal.contact_id ?? '', companyId: deal.company_id ?? '' },
          }))
        }
      />

      <DealModal
        open={creating || Boolean(editingDeal)}
        deal={creating ? null : editingDeal}
        companies={companyOptions}
        contacts={contactOptions}
        owners={owners}
        defaultStage={creatingStage}
        onClose={() => {
          if (creating) setParam('new', null);
          else setEditingDeal(null);
        }}
        onSaved={async (deal) => {
          const wasEdit = Boolean(editingDeal);
          await refreshAll();
          if (wasEdit) {
            setDrawerVersion((value) => value + 1);
          } else {
            openCreated(deal.id);
          }
        }}
      />

      <RelatedModals
        state={related}
        companies={companyOptions}
        contacts={contactOptions}
        deals={allDeals}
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
