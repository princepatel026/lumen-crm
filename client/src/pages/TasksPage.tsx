import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  CircleAlert,
  Clock,
  Download,
  Handshake,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { getDueMeta, pluralize } from '../lib/format';
import { useToast } from '../components/ui/Toast';
import { Avatar } from '../components/ui/Avatar';
import { PriorityBadge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton, Spinner } from '../components/ui/States';
import { TaskModal } from '../components/modals/TaskModal';
import type { Contact, Deal, Task, TeamMember } from '../types';

type Tab = 'open' | 'done' | 'all';

const TABS: { value: Tab; label: string }[] = [
  { value: 'open', label: 'Open' },
 { value: 'done', label: 'Completed' },
  { value: 'all', label: 'All tasks' },
];

const PRIORITY_ORDER: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 };

function bucketFor(task: Task): 'overdue' | 'today' | 'upcoming' | 'none' | 'done' {
  if (task.status === 'done') return 'done';
  if (!task.due_date) return 'none';
  const date = new Date(task.due_date);
  if (Number.isNaN(date.getTime())) return 'none';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startDue = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (startDue < startToday) return 'overdue';
  if (startDue === startToday) return 'today';
  return 'upcoming';
}

const BUCKETS: { key: 'overdue' | 'today' | 'upcoming' | 'none' | 'done'; label: string; hint: string }[] = [
  { key: 'overdue', label: 'Overdue', hint: 'Needs attention first' },
  { key: 'today', label: 'Due today', hint: 'Close these out today' },
  { key: 'upcoming', label: 'Upcoming', hint: 'Scheduled follow-ups' },
  { key: 'none', label: 'No due date', hint: 'Give these a date when you can' },
  { key: 'done', label: 'Completed', hint: 'Recently finished' },
];

function TasksSkeleton() {
  return (
    <div className="task-skeleton">
      {[0, 1, 2, 3, 4].map((row) => (
        <div className="task-skeleton__row" key={row}>
          <Skeleton width={20} height={20} radius={999} />
          <div className="table-skeleton__grow">
            <Skeleton width="38%" height={15} />
            <Skeleton width="24%" height={12} style={{ marginTop: 8 }} />
          </div>
          <Skeleton width={72} height={22} radius={999} />
          <Skeleton width={26} height={26} radius={999} />
        </div>
      ))}
    </div>
  );
}

interface TaskRowProps {
  task: Task;
  busy: boolean;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
  onDelete: (task: Task) => void;
}

function TaskRow({ task, busy, onToggle, onOpen, onDelete }: TaskRowProps) {
  const due = getDueMeta(task.due_date);
  const done = task.status === 'done';
  return (
    <div className={`task-row ${done ? 'is-done' : ''}`}>
      <button
        type="button"
        className={`task-check task-check--box ${done ? 'is-checked' : ''}`}
        onClick={() => onToggle(task)}
        disabled={busy}
        aria-label={done ? `Reopen "${task.title}"` : `Mark "${task.title}" complete`}
        aria-pressed={done}
      >
        <Check size={13} strokeWidth={3} />
      </button>
      <button type="button" className="task-row__main" onClick={() => onOpen(task)}>
        <strong>{task.title}</strong>
        {task.notes && <span className="task-row__notes">{task.notes}</span>}
        <span className="task-row__meta">
          <PriorityBadge priority={task.priority} />
          {!done && task.due_date && (
            <span className={`due-pill due-pill--${due.tone}`}>
              <Clock size={12} /> {due.label}
            </span>
          )}
          {task.deal_name && (
            <span className="task-row__link">
              <Handshake size={12} /> {task.deal_name}
            </span>
          )}
          {task.contact_name && (
            <span className="task-row__link">
              <UserRound size={12} /> {task.contact_name}
            </span>
          )}
        </span>
      </button>
      <div className="task-row__side">
        {task.assignee_name ? (
          <Avatar name={task.assignee_name} color={task.assignee_color} size="xs" title={`Assigned to ${task.assignee_name}`} />
        ) : (
          <span className="task-row__unassigned">Unassigned</span>
        )}
        <button type="button" className="icon-btn icon-btn--sm" onClick={() => onOpen(task)} aria-label={`Edit "${task.title}"`}>
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn--sm icon-btn--danger"
          onClick={() => onDelete(task)}
          aria-label={`Delete "${task.title}"`}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}

export function TasksPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [tab, setTab] = useState<Tab>('open');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [sort, setSort] = useState('due');
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const creating = searchParams.get('new') === '1';
  const openId = searchParams.get('open');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim().toLowerCase()), 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  const tasks = useApi<{ items: Task[]; total: number }>('/tasks?status=all');
  const team = useApi<{ items: TeamMember[] }>('/team');
  const contacts = useApi<{ items: Contact[]; total: number }>('/contacts?sort=name');
  const deals = useApi<{ items: Deal[]; total: number }>('/deals?sort=recent');

  const allTasks = useMemo(() => tasks.data?.items ?? [], [tasks.data]);
  const owners = team.data?.items ?? [];
  const contactOptions = contacts.data?.items ?? [];
  const dealOptions = deals.data?.items ?? [];

  // Deep link from search or dashboard: /tasks?open=tsk_123
  useEffect(() => {
    if (!openId || !tasks.data) return;
    const match = tasks.data.items.find((task) => task.id === openId);
    if (match) setEditing((current) => (current?.id === match.id ? current : match));
  }, [openId, tasks.data]);

  const stats = useMemo(() => {
    const open = allTasks.filter((task) => task.status === 'open');
    return {
      open: open.length,
      overdue: open.filter((task) => bucketFor(task) === 'overdue').length,
      today: open.filter((task) => bucketFor(task) === 'today').length,
      done: allTasks.filter((task) => task.status === 'done').length,
    };
  }, [allTasks]);

  const filteredTasks = useMemo(() => {
    const list = allTasks.filter((task) => {
      if (tab === 'open' && task.status !== 'open') return false;
      if (tab === 'done' && task.status !== 'done') return false;
      if (priority && task.priority !== priority) return false;
      if (assignee && task.assignee_id !== assignee) return false;
      if (debouncedSearch) {
        const haystack = `${task.title} ${task.notes} ${task.deal_name} ${task.contact_name} ${task.company_name}`.toLowerCase();
        if (!haystack.includes(debouncedSearch)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      if (sort === 'priority') {
        return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999');
      }
      if (sort === 'created') return b.created_at.localeCompare(a.created_at);
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    });
  }, [allTasks, tab, priority, assignee, debouncedSearch, sort]);

  const grouped = useMemo(() => {
    return BUCKETS.map((bucket) => ({
      ...bucket,
      items: filteredTasks.filter((task) => bucketFor(task) === bucket.key),
    })).filter((bucket) => bucket.items.length > 0);
  }, [filteredTasks]);

  const filtered = Boolean(debouncedSearch || priority || assignee || sort !== 'due');
  const loading = tasks.loading && !tasks.data;
  const loadError = tasks.error && !tasks.data;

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
    setSearch('');
    setPriority('');
    setAssignee('');
    setSort('due');
  }

  function openTask(task: Task) {
    setEditing(task);
    setParam('open', task.id);
  }

  function closeEditor() {
    setEditing(null);
    if (openId) setParam('open', null);
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const filename = await api.download('tasks');
      toast.success(`Exported ${filename}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  async function toggleTask(task: Task) {
    if (togglingId || task.id === togglingId) return;
    setTogglingId(task.id);
    try {
      await api.patch(`/tasks/${task.id}`, { status: task.status === 'done' ? 'open' : 'done' });
      toast.success(task.status === 'done' ? 'Task reopened.' : 'Nice work — task completed.');
      await tasks.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/tasks/${deleting.id}`);
      toast.success('Task deleted.');
      setDeleting(null);
      if (openId === deleting.id) setEditing(null);
      await tasks.reload();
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
          <div className="eyebrow">Follow-ups</div>
          <h1>Tasks</h1>
          <p className="page-head__sub">Small next steps that keep every deal and relationship moving forward.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn-secondary" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? <Spinner size={16} /> : <Download size={16} />} Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setParam('new', '1')}>
            <Plus size={16} /> Add task
          </button>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
            <ListChecks size={17} />
          </span>
          <div>
            <span>Open tasks</span>
            <strong>{stats.open}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#fbeae7', color: '#c54c3c' }}>
            <CircleAlert size={17} />
          </span>
          <div>
            <span>Overdue</span>
            <strong>{stats.overdue}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#fbf2e1', color: '#b87316' }}>
            <Clock size={17} />
          </span>
          <div>
            <span>Due today</span>
            <strong>{stats.today}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e5f3eb', color: '#2c8a58' }}>
            <CheckCircle2 size={17} />
          </span>
          <div>
            <span>Completed</span>
            <strong>{stats.done}</strong>
          </div>
        </div>
      </div>

      <section className="card tasks-panel">
        <div className="task-tabs" role="tablist" aria-label="Task status">
          {TABS.map((item) => {
            const count = item.value === 'open' ? stats.open : item.value === 'done' ? stats.done : allTasks.length;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={tab === item.value}
                className={`task-tab ${tab === item.value ? 'is-active' : ''}`}
                onClick={() => setTab(item.value)}
              >
                {item.label}
                <span className="task-tab__count">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="toolbar toolbar--flush">
          <div className="toolbar__search">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tasks, deals, or contacts…"
              aria-label="Search tasks"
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
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
              aria-label="Filter by priority"
            >
              <option value="">All priorities</option>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
            <select
              className="select select--compact"
              value={assignee}
              onChange={(event) => setAssignee(event.target.value)}
              aria-label="Filter by assignee"
            >
              <option value="">All assignees</option>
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
              aria-label="Sort tasks"
            >
              <option value="due">Due date</option>
              <option value="priority">Priority</option>
              <option value="created">Newest</option>
            </select>
            {filtered && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                Clear
              </button>
            )}
          </div>
        </div>

        {loadError ? (
          <ErrorState message={tasks.error} onRetry={() => void tasks.reload()} />
        ) : loading ? (
          <TasksSkeleton />
        ) : grouped.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={
              filtered
                ? 'No tasks match these filters'
                : tab === 'done'
                  ? 'Nothing completed yet'
                  : tab === 'open'
                    ? 'You’re all caught up'
                    : 'No tasks yet'
            }
            text={
              filtered
                ? 'Try a different search term, priority, or assignee.'
                : tab === 'done'
                  ? 'Completed tasks will collect here so you can look back on what you shipped.'
                  : tab === 'open'
                    ? 'No open tasks right now. Add a follow-up whenever something needs doing.'
                    : 'Add your first task to start tracking follow-ups.'
            }
            action={
              filtered ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setParam('new', '1')}>
                  <Plus size={15} /> Add task
                </button>
              )
            }
          />
        ) : (
          <div className="task-groups">
            {grouped.map((group) => (
              <section className={`task-group task-group--${group.key}`} key={group.key}>
                <header className="task-group__head">
                  <span className="task-group__dot" />
                  <h3>{group.label}</h3>
                  <span className="count-pill">{group.items.length}</span>
                  <span className="task-group__hint">{group.hint}</span>
                </header>
                <div className="task-group__list">
                  {group.items.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      busy={togglingId === task.id}
                      onToggle={(item) => void toggleTask(item)}
                      onOpen={openTask}
                      onDelete={(item) => setDeleting(item)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      {filteredTasks.length > 0 && (
        <p className="list-footnote">
          Showing {pluralize(filteredTasks.length, 'task')} · {pluralize(stats.overdue, 'overdue task')}
        </p>
      )}

      <TaskModal
        open={creating || Boolean(editing)}
        task={creating ? null : editing}
        contacts={contactOptions}
        deals={dealOptions}
        owners={owners}
        onClose={() => {
          if (creating) setParam('new', null);
          else closeEditor();
        }}
        onSaved={async () => {
          await tasks.reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this task?"
        message={deleting ? `“${deleting.title}” will be permanently removed.` : ''}
        confirmLabel="Delete task"
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
