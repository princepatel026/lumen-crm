import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Clock,
  Handshake,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { ACTIVITY_META } from '../lib/constants';
import { dayKey, formatDayHeading, formatTime, pluralize } from '../lib/format';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { ActivityModal } from '../components/modals/ActivityModal';
import { ActivityTypeIcon } from '../components/ActivityTypeIcon';
import type { Activity, ActivityType, Company, Contact, Deal, TeamMember } from '../types';

const TYPE_FILTERS: { value: '' | ActivityType; label: string }[] = [
  { value: '', label: 'All activity' },
  { value: 'call', label: 'Calls' },
  { value: 'email', label: 'Emails' },
  { value: 'meeting', label: 'Meetings' },
  { value: 'note', label: 'Notes' },
];

function TimelineSkeleton() {
  return (
    <div className="activity-skeleton">
      {[0, 1, 2, 3].map((item) => (
        <div className="activity-skeleton__item" key={item}>
          <Skeleton width={40} height={40} radius={13} />
          <div className="table-skeleton__grow">
            <Skeleton width="36%" height={15} />
            <Skeleton width="72%" height={12} style={{ marginTop: 9 }} />
            <Skeleton width="26%" height={11} style={{ marginTop: 9 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ActivitiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [type, setType] = useState<'' | ActivityType>('');
  const [user, setUser] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const creating = searchParams.get('new') === '1';

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim().toLowerCase()), 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  const activities = useApi<{ items: Activity[]; total: number }>('/activities?limit=500');
  const team = useApi<{ items: TeamMember[] }>('/team');
  const contacts = useApi<{ items: Contact[]; total: number }>('/contacts?sort=name');
  const companies = useApi<{ items: Company[]; total: number }>('/companies?sort=name');
  const deals = useApi<{ items: Deal[]; total: number }>('/deals?sort=recent');

  const allActivities = useMemo(() => activities.data?.items ?? [], [activities.data]);
  const owners = team.data?.items ?? [];
  const contactOptions = contacts.data?.items ?? [];
  const companyOptions = companies.data?.items ?? [];
  const dealOptions = deals.data?.items ?? [];

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { '': allActivities.length, call: 0, email: 0, meeting: 0, note: 0 };
    for (const activity of allActivities) counts[activity.type] = (counts[activity.type] ?? 0) + 1;
    return counts;
  }, [allActivities]);

  const filtered = useMemo(() => {
    return allActivities.filter((activity) => {
      if (type && activity.type !== type) return false;
      if (user && activity.user_id !== user) return false;
      if (debouncedSearch) {
        const haystack = `${activity.subject} ${activity.notes} ${activity.contact_name} ${activity.company_name} ${activity.deal_name} ${activity.user_name}`.toLowerCase();
        if (!haystack.includes(debouncedSearch)) return false;
      }
      return true;
    });
  }, [allActivities, type, user, debouncedSearch]);

  const stats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86_400_000;
    return {
      last7Days: filtered.filter((activity) => new Date(activity.occurred_at).getTime() >= weekAgo).length,
      calls: filtered.filter((activity) => activity.type === 'call').length,
      meetings: filtered.filter((activity) => activity.type === 'meeting').length,
    };
  }, [filtered]);

  const groups = useMemo(() => {
    const map = new Map<string, Activity[]>();
    for (const activity of filtered) {
      const key = dayKey(new Date(activity.occurred_at));
      const bucket = map.get(key);
      if (bucket) bucket.push(activity);
      else map.set(key, [activity]);
    }
    return [...map.entries()].map(([key, items]) => ({
      key,
      label: formatDayHeading(key),
      items: items.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
    }));
  }, [filtered]);

  const filtersActive = Boolean(type || user || debouncedSearch);
  const loading = activities.loading && !activities.data;
  const loadError = activities.error && !activities.data;

  function setParam(key: string, value: string | null) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  }

  function clearFilters() {
    setType('');
    setUser('');
    setSearch('');
  }

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/activities/${deleting.id}`);
      toast.success('Activity removed from the timeline.');
      setDeleting(null);
      await activities.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <div className="eyebrow">Timeline</div>
          <h1>Activity</h1>
          <p className="page-head__sub">Every call, email, meeting, and note — a shared memory for your whole team.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn-primary" onClick={() => setParam('new', '1')}>
            <Plus size={16} /> Log activity
          </button>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
            <MessageSquare size={17} />
          </span>
          <div>
            <span>Touchpoints in view</span>
            <strong>{filtered.length}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#edf1fe', color: '#4265d6' }}>
            <Clock size={17} />
          </span>
          <div>
            <span>Last 7 days</span>
            <strong>{stats.last7Days}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
            <ActivityTypeIcon type="call" size={17} />
          </span>
          <div>
            <span>Calls</span>
            <strong>{stats.calls}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#f0ecfd', color: '#6b4fd6' }}>
            <ActivityTypeIcon type="meeting" size={17} />
          </span>
          <div>
            <span>Meetings</span>
            <strong>{stats.meetings}</strong>
          </div>
        </div>
      </div>

      <section className="card activity-panel">
        <div className="toolbar toolbar--wrap">
          <div className="chip-tabs" role="tablist" aria-label="Filter activity by type">
            {TYPE_FILTERS.map((option) => (
              <button
                key={option.value || 'all'}
                type="button"
                role="tab"
                aria-selected={type === option.value}
                className={`chip-tab ${type === option.value ? 'is-active' : ''}`}
                onClick={() => setType(option.value)}
              >
                {option.label}
                <span>{typeCounts[option.value] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="toolbar__filters">
            <div className="toolbar__search toolbar__search--compact">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search activity…"
                aria-label="Search activity"
              />
              {search && (
                <button type="button" className="toolbar__clear" onClick={() => setSearch('')} aria-label="Clear search">
                  <X size={13} />
                </button>
              )}
            </div>
            <select
              className="select select--compact"
              value={user}
              onChange={(event) => setUser(event.target.value)}
              aria-label="Filter by team member"
            >
              <option value="">Everyone</option>
              {owners.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
            {filtersActive && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                Clear
              </button>
            )}
          </div>
        </div>

        {loadError ? (
          <ErrorState message={activities.error} onRetry={() => void activities.reload()} />
        ) : loading ? (
          <TimelineSkeleton />
        ) : groups.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title={filtersActive ? 'No activity matches these filters' : 'No activity logged yet'}
            text={
              filtersActive
                ? 'Try a different type, teammate, or search phrase.'
                : 'Log your first call, email, meeting, or note to start building the shared story of your customer relationships.'
            }
            action={
              filtersActive ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setParam('new', '1')}>
                  <Plus size={15} /> Log activity
                </button>
              )
            }
          />
        ) : (
          <div className="day-groups">
            {groups.map((group) => (
              <section className="day-group" key={group.key}>
                <header className="day-group__head">
                  <span className="day-group__label">{group.label}</span>
                  <span className="day-group__line" aria-hidden="true" />
                  <span className="day-group__count">{pluralize(group.items.length, 'touchpoint')}</span>
                </header>
                <div className="day-group__items">
                  {group.items.map((activity) => {
                    const meta = ACTIVITY_META[activity.type];
                    return (
                      <article className={`activity-row activity-row--${activity.type}`} key={activity.id}>
                        <span className="activity-row__icon" style={{ backgroundColor: meta.soft, color: meta.color }}>
                          <ActivityTypeIcon type={activity.type} size={18} />
                        </span>
                        <div className="activity-row__body">
                          <div className="activity-row__head">
                            <h3>{activity.subject}</h3>
                            <span className="activity-row__time">
                              <Clock size={12} /> {formatTime(activity.occurred_at)}
                            </span>
                          </div>
                          {activity.notes && <p className="activity-row__notes">{activity.notes}</p>}
                          <div className="activity-row__meta">
                            <span className="activity-row__author">
                              <Avatar name={activity.user_name || 'System'} color={activity.user_color} size="xs" />
                              {activity.user_name || 'System'}
                            </span>
                            {activity.deal_id && activity.deal_name && (
                              <button type="button" className="meta-link" onClick={() => navigate(`/deals?open=${activity.deal_id}`)}>
                                <Handshake size={13} /> {activity.deal_name}
                              </button>
                            )}
                            {activity.contact_id && activity.contact_name && (
                              <button
                                type="button"
                                className="meta-link"
                                onClick={() => navigate(`/contacts?open=${activity.contact_id}`)}
                              >
                                <UserRound size={13} /> {activity.contact_name}
                              </button>
                            )}
                            {activity.company_id && activity.company_name && (
                              <button
                                type="button"
                                className="meta-link"
                                onClick={() => navigate(`/companies?open=${activity.company_id}`)}
                              >
                                <Building2 size={13} /> {activity.company_name}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="activity-row__side">
                          <span className="badge" style={{ color: meta.color, backgroundColor: meta.soft }}>
                            {meta.label}
                          </span>
                          <div className="activity-row__actions">
                            <button
                              type="button"
                              className="icon-btn icon-btn--sm"
                              onClick={() => setEditing(activity)}
                              aria-label={`Edit activity "${activity.subject}"`}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn icon-btn--sm icon-btn--danger"
                              onClick={() => setDeleting(activity)}
                              aria-label={`Delete activity "${activity.subject}"`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      <ActivityModal
        open={creating || Boolean(editing)}
        activity={creating ? null : editing}
        contacts={contactOptions}
        companies={companyOptions}
        deals={dealOptions}
        onClose={() => {
          if (creating) setParam('new', null);
          else setEditing(null);
        }}
        onSaved={async () => {
          await activities.reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this activity?"
        message={deleting ? `“${deleting.subject}” will be removed from the timeline for everyone.` : ''}
        confirmLabel="Delete activity"
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
