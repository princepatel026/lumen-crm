import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  Clock,
  Handshake,
  ListChecks,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { ACTIVITY_META, STAGE_META } from '../../lib/constants';
import {
  formatCurrency,
  formatDate,
  formatDateShort,
  formatRelative,
  getDueMeta,
} from '../../lib/format';
import { useCurrency } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { Drawer } from '../ui/Drawer';
import { Avatar } from '../ui/Avatar';
import { ContactStatusBadge } from '../ui/Badge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton } from '../ui/States';
import { ActivityTypeIcon } from '../ActivityTypeIcon';
import type { Activity, Contact, Deal, Task } from '../../types';

interface ContactDrawerProps {
  contactId: string | null;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
  onDeleted: () => void | Promise<void>;
  onEdit: (contact: Contact) => void;
  onAddDeal: (contact: Contact) => void;
  onAddTask: (contact: Contact) => void;
  onLogActivity: (contact: Contact) => void;
  refreshToken?: number;
}

export function ContactDrawer({
  contactId,
  onClose,
  onChanged,
  onDeleted,
  onEdit,
  onAddDeal,
  onAddTask,
  onLogActivity,
  refreshToken = 0,
}: ContactDrawerProps) {
  const navigate = useNavigate();
  const currency = useCurrency();
  const toast = useToast();
  const open = Boolean(contactId);

  const detail = useApi<{ contact: Contact }>(contactId ? `/contacts/${contactId}?v=${refreshToken}` : null);
  const deals = useApi<{ items: Deal[]; total: number }>(
    contactId ? `/deals?contact_id=${contactId}&sort=recent&v=${refreshToken}` : null,
  );
  const tasks = useApi<{ items: Task[]; total: number }>(
    contactId ? `/tasks?status=all&contact_id=${contactId}&v=${refreshToken}` : null,
  );
  const activities = useApi<{ items: Activity[]; total: number }>(
    contactId ? `/activities?contact_id=${contactId}&limit=50&v=${refreshToken}` : null,
  );

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const contact = detail.data?.contact ?? null;

  async function handleDelete() {
    if (!contact || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/contacts/${contact.id}`);
      toast.success(`${contact.name} was deleted.`);
      setConfirming(false);
      await onDeleted();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeleting(false);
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

  const openDeals = (deals.data?.items ?? []).filter((deal) => deal.stage !== 'won' && deal.stage !== 'lost');
  const closedDeals = (deals.data?.items ?? []).filter((deal) => deal.stage === 'won' || deal.stage === 'lost');

  return (
    <>
      <Drawer open={open} onClose={onClose} label="Contact details" width="620px">
        {detail.loading && !contact ? (
          <div className="drawer__loading">
            <Skeleton width={72} height={72} radius={24} />
            <Skeleton width={220} height={26} style={{ marginTop: 18 }} />
            <Skeleton width={170} height={15} style={{ marginTop: 10 }} />
            <Skeleton width="100%" height={96} radius={16} style={{ marginTop: 28 }} />
            <Skeleton width="100%" height={180} radius={16} style={{ marginTop: 16 }} />
          </div>
        ) : detail.error && !contact ? (
          <div className="drawer__loading">
            <ErrorState message={detail.error} onRetry={() => void detail.reload()} />
          </div>
        ) : contact ? (
          <div className="drawer__inner">
            <div className="drawer__hero">
              <Avatar name={contact.name} color={contact.owner_color} size="xl" />
              <div className="drawer__hero-text">
                <div className="eyebrow">Contact</div>
                <h2>{contact.name}</h2>
                <p>
                  {[contact.title, contact.company_name].filter(Boolean).join(' at ') || 'No job title yet'}
                </p>
                <div className="drawer__badges">
                  <ContactStatusBadge status={contact.status} />
                  {contact.source && <span className="badge badge--neutral">{contact.source}</span>}
                </div>
              </div>
            </div>

            <div className="drawer__actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onLogActivity(contact)}>
                <MessageSquare size={15} /> Log activity
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onAddTask(contact)}>
                <ListChecks size={15} /> Add task
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onAddDeal(contact)}>
                <Plus size={15} /> Add deal
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEdit(contact)}>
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
                <span>Open pipeline</span>
                <strong>{formatCurrency(contact.open_value, currency, true)}</strong>
                <small>{contact.open_deals} open deal{contact.open_deals === 1 ? '' : 's'}</small>
              </div>
              <div className="drawer-stat">
                <span>Won revenue</span>
                <strong>{formatCurrency(contact.won_value, currency, true)}</strong>
                <small>All time</small>
              </div>
              <div className="drawer-stat">
                <span>Open tasks</span>
                <strong>{contact.open_tasks}</strong>
                <small>{contact.open_tasks === 1 ? 'Follow-up pending' : 'Follow-ups pending'}</small>
              </div>
              <div className="drawer-stat">
                <span>Last touch</span>
                <strong className="drawer-stat__text">{formatRelative(contact.last_activity_at)}</strong>
                <small>{contact.last_activity_at ? formatDate(contact.last_activity_at) : 'No activity yet'}</small>
              </div>
            </div>

            <section className="detail-card">
              <h3>Details</h3>
              <dl className="detail-grid">
                <div>
                  <dt>
                    <Mail size={14} /> Email
                  </dt>
                  <dd>
                    {contact.email ? (
                      <a href={`mailto:${contact.email}`}>{contact.email}</a>
                    ) : (
                      <span className="muted">Not provided</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>
                    <Phone size={14} /> Phone
                  </dt>
                  <dd>{contact.phone || <span className="muted">Not provided</span>}</dd>
                </div>
                <div>
                  <dt>
                    <Building2 size={14} /> Company
                  </dt>
                  <dd>
                    {contact.company_id ? (
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => navigate(`/companies?open=${contact.company_id}`)}
                      >
                        {contact.company_name}
                      </button>
                    ) : (
                      <span className="muted">No company</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>
                    <UserRound size={14} /> Owner
                  </dt>
                  <dd>
                    {contact.owner_name ? (
                      <span className="inline-person">
                        <Avatar name={contact.owner_name} color={contact.owner_color} size="xs" />
                        {contact.owner_name}
                      </span>
                    ) : (
                      <span className="muted">Unassigned</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>
                    <CalendarDays size={14} /> Added
                  </dt>
                  <dd>{formatDate(contact.created_at)}</dd>
                </div>
                <div>
                  <dt>
                    <Clock size={14} /> Source
                  </dt>
                  <dd>{contact.source || <span className="muted">Unknown</span>}</dd>
                </div>
              </dl>
              {contact.notes && (
                <div className="detail-notes">
                  <span>Notes</span>
                  <p>{contact.notes}</p>
                </div>
              )}
            </section>

            <section className="detail-section">
              <div className="detail-section__head">
                <h3>
                  <Handshake size={16} /> Deals
                  <span className="count-pill">{deals.data?.items.length ?? 0}</span>
                </h3>
                <button type="button" className="text-link" onClick={() => onAddDeal(contact)}>
                  <Plus size={14} /> Add deal
                </button>
              </div>
              {deals.loading && !deals.data ? (
                <Skeleton width="100%" height={74} radius={14} />
              ) : (deals.data?.items.length ?? 0) === 0 ? (
                <p className="detail-empty">No deals linked to this contact yet.</p>
              ) : (
                <div className="mini-list">
                  {[...openDeals, ...closedDeals].map((deal) => (
                    <button
                      key={deal.id}
                      type="button"
                      className="mini-row"
                      onClick={() => navigate(`/deals?open=${deal.id}`)}
                    >
                      <span className="mini-row__main">
                        <strong>{deal.title}</strong>
                        <span>
                          {formatCurrency(deal.value, currency, true)} · {deal.probability}% · closes{' '}
                          {formatDateShort(deal.expected_close_date)}
                        </span>
                      </span>
                      <span className="mini-row__side">
                        <span className="stage-dot" style={{ backgroundColor: STAGE_META[deal.stage].color }} />
                        {STAGE_META[deal.stage].label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="detail-section">
              <div className="detail-section__head">
                <h3>
                  <ListChecks size={16} /> Tasks
                  <span className="count-pill">{tasks.data?.items.filter((task) => task.status === 'open').length ?? 0} open</span>
                </h3>
                <button type="button" className="text-link" onClick={() => onAddTask(contact)}>
                  <Plus size={14} /> Add task
                </button>
              </div>
              {tasks.loading && !tasks.data ? (
                <Skeleton width="100%" height={64} radius={14} />
              ) : (tasks.data?.items.length ?? 0) === 0 ? (
                <p className="detail-empty">No tasks for this contact. Add a follow-up so nothing slips.</p>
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
                <button type="button" className="text-link" onClick={() => onLogActivity(contact)}>
                  <Plus size={14} /> Log activity
                </button>
              </div>
              {activities.loading && !activities.data ? (
                <Skeleton width="100%" height={110} radius={14} />
              ) : (activities.data?.items.length ?? 0) === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No conversations logged"
                  text="Log a call, email, or meeting to build a shared history."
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
                            {activity.deal_name ? ` · ${activity.deal_name}` : ''}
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
        title="Delete this contact?"
        message={
          contact
            ? `${contact.name} will be permanently removed. Any deals will stay, but they will no longer have a primary contact.`
            : ''
        }
        confirmLabel="Delete contact"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
