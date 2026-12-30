import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  Clock,
  Handshake,
  ListChecks,
  MessageSquare,
  Pencil,
  Percent,
  Plus,
  Target,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { ACTIVITY_META, STAGES, STAGE_META } from '../../lib/constants';
import { formatCurrency, formatDate, formatDateShort, formatRelative, getDueMeta } from '../../lib/format';
import { useCurrency } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { Drawer } from '../ui/Drawer';
import { Avatar } from '../ui/Avatar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton } from '../ui/States';
import { ActivityTypeIcon } from '../ActivityTypeIcon';
import type { Activity, Deal, DealStage, Task } from '../../types';

interface DealDrawerProps {
  dealId: string | null;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
  onDeleted: () => void | Promise<void>;
  onEdit: (deal: Deal) => void;
  onAddTask: (deal: Deal) => void;
  onLogActivity: (deal: Deal) => void;
  refreshToken?: number;
}

export function DealDrawer({
  dealId,
  onClose,
  onChanged,
  onDeleted,
  onEdit,
  onAddTask,
  onLogActivity,
  refreshToken = 0,
}: DealDrawerProps) {
  const navigate = useNavigate();
  const currency = useCurrency();
  const toast = useToast();
  const open = Boolean(dealId);

  const detail = useApi<{ deal: Deal }>(dealId ? `/deals/${dealId}?v=${refreshToken}` : null);
  const tasks = useApi<{ items: Task[]; total: number }>(
    dealId ? `/tasks?status=all&deal_id=${dealId}&v=${refreshToken}` : null,
  );
  const activities = useApi<{ items: Activity[]; total: number }>(
    dealId ? `/activities?deal_id=${dealId}&limit=50&v=${refreshToken}` : null,
  );

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moving, setMoving] = useState<DealStage | null>(null);

  const deal = detail.data?.deal ?? null;
  const isClosed = deal?.stage === 'won' || deal?.stage === 'lost';

  async function reloadAll() {
    await Promise.all([detail.reload(), tasks.reload(), activities.reload(), onChanged()]);
  }

  async function moveStage(stage: DealStage) {
    if (!deal || moving || stage === deal.stage) return;
    setMoving(stage);
    try {
      await api.patch(`/deals/${deal.id}`, { stage });
      toast.success(`Moved to ${STAGE_META[stage].label}.`);
      await reloadAll();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setMoving(null);
    }
  }

  async function toggleTask(task: Task) {
    try {
      await api.patch(`/tasks/${task.id}`, { status: task.status === 'done' ? 'open' : 'done' });
      toast.success(task.status === 'done' ? 'Task reopened.' : 'Task marked complete.');
      await Promise.all([tasks.reload(), onChanged()]);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function handleDelete() {
    if (!deal || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/deals/${deal.id}`);
      toast.success(`${deal.title} was deleted.`);
      setConfirming(false);
      await onDeleted();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Drawer open={open} onClose={onClose} label="Deal details" width="640px">
        {detail.loading && !deal ? (
          <div className="drawer__loading">
            <Skeleton width={120} height={22} />
            <Skeleton width={300} height={30} style={{ marginTop: 14 }} />
            <Skeleton width={200} height={15} style={{ marginTop: 10 }} />
            <Skeleton width="100%" height={74} radius={16} style={{ marginTop: 26 }} />
            <Skeleton width="100%" height={180} radius={16} style={{ marginTop: 16 }} />
          </div>
        ) : detail.error && !deal ? (
          <div className="drawer__loading">
            <ErrorState message={detail.error} onRetry={() => void detail.reload()} />
          </div>
        ) : deal ? (
          <div className="drawer__inner">
            <div className="drawer__hero">
              <span
                className="deal-mark"
                style={{ backgroundColor: STAGE_META[deal.stage].soft, color: STAGE_META[deal.stage].color }}
                aria-hidden="true"
              >
                <Handshake size={26} />
              </span>
              <div className="drawer__hero-text">
                <div className="eyebrow">Deal</div>
                <h2>{deal.title}</h2>
                <p>{deal.company_name || 'No company linked'}</p>
                <div className="drawer__badges">
                  <span
                    className="badge"
                    style={{ color: STAGE_META[deal.stage].color, backgroundColor: STAGE_META[deal.stage].soft }}
                  >
                    <span className="badge__dot" style={{ backgroundColor: STAGE_META[deal.stage].color }} />
                    {STAGE_META[deal.stage].label}
                  </span>
                  {deal.source && <span className="badge badge--neutral">{deal.source}</span>}
                </div>
              </div>
            </div>

            <div className="drawer__actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onLogActivity(deal)}>
                <MessageSquare size={15} /> Log activity
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onAddTask(deal)}>
                <ListChecks size={15} /> Add task
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEdit(deal)}>
                <Pencil size={15} /> Edit
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-ghost--danger drawer__delete"
                onClick={() => setConfirming(true)}
              >
                <Trash2 size={15} /> Delete
              </button>
            </div>

            <div className="drawer-stats">
              <div className="drawer-stat">
                <span>Deal value</span>
                <strong>{formatCurrency(deal.value, currency)}</strong>
                <small>{formatCurrency((deal.value * deal.probability) / 100, currency, true)} weighted</small>
              </div>
              <div className="drawer-stat">
                <span>Probability</span>
                <strong>{deal.probability}%</strong>
                <small>{STAGE_META[deal.stage].label}</small>
              </div>
              <div className="drawer-stat">
                <span>{isClosed ? 'Closed on' : 'Expected close'}</span>
                <strong className="drawer-stat__text">
                  {formatDateShort(isClosed ? deal.closed_at : deal.expected_close_date)}
                </strong>
                <small>
                  {!isClosed && deal.expected_close_date && deal.expected_close_date < new Date().toISOString().slice(0, 10)
                    ? 'Past due — update the date'
                    : isClosed
                      ? formatDate(deal.closed_at)
                      : 'Forecast date'}
                </small>
              </div>
              <div className="drawer-stat">
                <span>Owner</span>
                <strong className="drawer-stat__person">
                  {deal.owner_name ? (
                    <>
                      <Avatar name={deal.owner_name} color={deal.owner_color} size="xs" />
                      {deal.owner_name}
                    </>
                  ) : (
                    'Unassigned'
                  )}
                </strong>
                <small>Deal owner</small>
              </div>
            </div>

            <section className="detail-card">
              <h3>Move this deal</h3>
              <div className="stage-stepper" role="group" aria-label="Change deal stage">
                {STAGES.map((stage) => {
                  const meta = STAGE_META[stage];
                  const active = deal.stage === stage;
                  return (
                    <button
                      key={stage}
                      type="button"
                      className={`stage-step ${active ? 'is-active' : ''}`}
                      style={active ? { backgroundColor: meta.soft, borderColor: meta.color, color: meta.color } : undefined}
                      onClick={() => void moveStage(stage)}
                      disabled={Boolean(moving) || active}
                      aria-pressed={active}
                    >
                      <span className="stage-step__dot" style={{ backgroundColor: meta.color }} />
                      {meta.columnLabel}
                    </button>
                  );
                })}
              </div>
              {moving && <p className="stage-stepper__hint">Updating stage…</p>}
              {deal.stage === 'lost' && deal.lost_reason && (
                <p className="lost-reason">
                  <strong>Why it was lost:</strong> {deal.lost_reason}
                </p>
              )}
            </section>

            <section className="detail-card">
              <h3>Details</h3>
              <dl className="detail-grid">
                <div>
                  <dt>
                    <Building2 size={14} /> Company
                  </dt>
                  <dd>
                    {deal.company_id ? (
                      <button type="button" className="link-btn" onClick={() => navigate(`/companies?open=${deal.company_id}`)}>
                        {deal.company_name}
                      </button>
                    ) : (
                      <span className="muted">No company</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>
                    <UserRound size={14} /> Primary contact
                  </dt>
                  <dd>
                    {deal.contact_id ? (
                      <button type="button" className="link-btn" onClick={() => navigate(`/contacts?open=${deal.contact_id}`)}>
                        {deal.contact_name}
                      </button>
                    ) : (
                      <span className="muted">No contact</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>
                    <Percent size={14} /> Weighted value
                  </dt>
                  <dd>{formatCurrency((deal.value * deal.probability) / 100, currency)}</dd>
                </div>
                <div>
                  <dt>
                    <Target size={14} /> Source
                  </dt>
                  <dd>{deal.source || <span className="muted">Unknown</span>}</dd>
                </div>
                <div>
                  <dt>
                    <CalendarDays size={14} /> Created
                  </dt>
                  <dd>{formatDate(deal.created_at)}</dd>
                </div>
                <div>
                  <dt>
                    <Clock size={14} /> Last updated
                  </dt>
                  <dd>{formatRelative(deal.updated_at)}</dd>
                </div>
              </dl>
              {deal.notes && (
                <div className="detail-notes">
                  <span>Notes</span>
                  <p>{deal.notes}</p>
                </div>
              )}
            </section>

            <section className="detail-section">
              <div className="detail-section__head">
                <h3>
                  <ListChecks size={16} /> Tasks
                  <span className="count-pill">{tasks.data?.items.filter((task) => task.status === 'open').length ?? 0} open</span>
                </h3>
                <button type="button" className="text-link" onClick={() => onAddTask(deal)}>
                  <Plus size={14} /> Add task
                </button>
              </div>
              {tasks.loading && !tasks.data ? (
                <Skeleton width="100%" height={64} radius={14} />
              ) : (tasks.data?.items.length ?? 0) === 0 ? (
                <p className="detail-empty">No next steps on this deal yet. Add a task to keep it moving.</p>
              ) : (
                <div className="mini-list">
                  {tasks.data!.items.map((task) => {
                    const due = getDueMeta(task.due_date);
                    return (
                      <div key={task.id} className={`mini-task ${task.status === 'done' ? 'is-done' : ''}`}>
                        <button
                          type="button"
                          className={`task-check task-check--sm ${task.status === 'done' ? 'is-checked' : ''}`}
                          onClick={() => void toggleTask(task)}
                          aria-label={task.status === 'done' ? 'Reopen task' : 'Complete task'}
                        >
                          <span />
                        </button>
                        <span className="mini-row__main">
                          <strong>{task.title}</strong>
                          <span>
                            {task.status === 'done' ? (
                              'Completed'
                            ) : (
                              <span className={`due-text due-text--${due.tone}`}>{due.label}</span>
                            )}
                            {task.assignee_name ? ` · ${task.assignee_name}` : ''}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="detail-section">
              <div className="detail-section__head">
                <h3>
                  <MessageSquare size={16} /> Activity
                  <span className="count-pill">{activities.data?.items.length ?? 0}</span>
                </h3>
                <button type="button" className="text-link" onClick={() => onLogActivity(deal)}>
                  <Plus size={14} /> Log activity
                </button>
              </div>
              {activities.loading && !activities.data ? (
                <Skeleton width="100%" height={110} radius={14} />
              ) : (activities.data?.items.length ?? 0) === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No activity on this deal"
                  text="Log the next call or email so everyone stays in the loop."
                />
              ) : (
                <div className="timeline timeline--compact">
                  {activities.data!.items.map((activity) => {
                    const meta = ACTIVITY_META[activity.type];
                    return (
                      <div className="timeline-item" key={activity.id}>
                        <span className="timeline-item__icon" style={{ backgroundColor: meta.soft, color: meta.color }}>
                          <ActivityTypeIcon type={activity.type} size={15} />
                        </span>
                        <div className="timeline-item__body">
                          <div className="timeline-item__top">
                            <strong>{activity.subject}</strong>
                            <span>{formatRelative(activity.occurred_at)}</span>
                          </div>
                          {activity.notes && <p>{activity.notes}</p>}
                          <span className="timeline-item__meta">
                            {activity.user_name || 'System'}
                            {activity.contact_name ? ` · ${activity.contact_name}` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={confirming}
        title="Delete this deal?"
        message={
          deal
            ? `${deal.title} will be permanently removed from your pipeline and reports. Linked tasks and activities will stay, but become unlinked.`
            : ''
        }
        confirmLabel="Delete deal"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
