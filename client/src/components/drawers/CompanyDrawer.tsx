import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Globe,
  Handshake,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, errorMessage } from '../../lib/api';
import { ACTIVITY_META, STAGE_META } from '../../lib/constants';
import { formatCurrency, formatDate, formatDateShort, formatRelative } from '../../lib/format';
import { useCurrency } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { Drawer } from '../ui/Drawer';
import { Avatar } from '../ui/Avatar';
import { ContactStatusBadge } from '../ui/Badge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton } from '../ui/States';
import { ActivityTypeIcon } from '../ActivityTypeIcon';
import type { Activity, Company, Contact, Deal } from '../../types';

interface CompanyDrawerProps {
  companyId: string | null;
  onClose: () => void;
  onDeleted: () => void | Promise<void>;
  onEdit: (company: Company) => void;
  onAddContact: (company: Company) => void;
  onAddDeal: (company: Company) => void;
  onLogActivity: (company: Company) => void;
  refreshToken?: number;
}

export function CompanyDrawer({
  companyId,
  onClose,
  onDeleted,
  onEdit,
  onAddContact,
  onAddDeal,
  onLogActivity,
  refreshToken = 0,
}: CompanyDrawerProps) {
  const navigate = useNavigate();
  const currency = useCurrency();
  const toast = useToast();
  const open = Boolean(companyId);

  const detail = useApi<{ company: Company }>(companyId ? `/companies/${companyId}?v=${refreshToken}` : null);
  const contacts = useApi<{ items: Contact[]; total: number }>(
    companyId ? `/contacts?company_id=${companyId}&sort=recent&v=${refreshToken}` : null,
  );
  const deals = useApi<{ items: Deal[]; total: number }>(
    companyId ? `/deals?company_id=${companyId}&sort=recent&v=${refreshToken}` : null,
  );
  const activities = useApi<{ items: Activity[]; total: number }>(
    companyId ? `/activities?company_id=${companyId}&limit=50&v=${refreshToken}` : null,
  );

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const company = detail.data?.company ?? null;

  async function handleDelete() {
    if (!company || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/companies/${company.id}`);
      toast.success(`${company.name} was deleted.`);
      setConfirming(false);
      await onDeleted();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  const openDeals = (deals.data?.items ?? []).filter((deal) => deal.stage !== 'won' && deal.stage !== 'lost');
  const closedDeals = (deals.data?.items ?? []).filter((deal) => deal.stage === 'won' || deal.stage === 'lost');
  const domainUrl = company?.domain ? `https://${company.domain}` : '';

  return (
    <>
      <Drawer open={open} onClose={onClose} label="Company details" width="640px">
        {detail.loading && !company ? (
          <div className="drawer__loading">
            <Skeleton width={64} height={64} radius={20} />
            <Skeleton width={240} height={26} style={{ marginTop: 18 }} />
            <Skeleton width={180} height={15} style={{ marginTop: 10 }} />
            <Skeleton width="100%" height={96} radius={16} style={{ marginTop: 28 }} />
            <Skeleton width="100%" height={200} radius={16} style={{ marginTop: 16 }} />
          </div>
        ) : detail.error && !company ? (
          <div className="drawer__loading">
            <ErrorState message={detail.error} onRetry={() => void detail.reload()} />
          </div>
        ) : company ? (
          <div className="drawer__inner">
            <div className="drawer__hero">
              <span className="company-mark company-mark--lg" aria-hidden="true">
                {company.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="drawer__hero-text">
                <div className="eyebrow">Company</div>
                <h2>{company.name}</h2>
                <p>{[company.industry, company.location].filter(Boolean).join(' · ') || 'Account profile'}</p>
                <div className="drawer__badges">
                  {company.industry && <span className="badge badge--neutral">{company.industry}</span>}
                  {company.size && <span className="badge badge--neutral">{company.size} employees</span>}
                </div>
              </div>
            </div>

            <div className="drawer__actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onAddContact(company)}>
                <UserPlus size={15} /> Add contact
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onAddDeal(company)}>
                <Plus size={15} /> Add deal
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onLogActivity(company)}>
                <MessageSquare size={15} /> Log activity
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEdit(company)}>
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
                <strong>{formatCurrency(company.open_value, currency, true)}</strong>
                <small>{company.deal_count} total deal{company.deal_count === 1 ? '' : 's'}</small>
              </div>
              <div className="drawer-stat">
                <span>Won revenue</span>
                <strong>{formatCurrency(company.won_value, currency, true)}</strong>
                <small>All time</small>
              </div>
              <div className="drawer-stat">
                <span>Contacts</span>
                <strong>{company.contact_count}</strong>
                <small>People on this account</small>
              </div>
              <div className="drawer-stat">
                <span>Owner</span>
                <strong className="drawer-stat__person">
                  {company.owner_name ? (
                    <>
                      <Avatar name={company.owner_name} color={company.owner_color} size="xs" />
                      {company.owner_name}
                    </>
                  ) : (
                    'Unassigned'
                  )}
                </strong>
                <small>Account executive</small>
              </div>
            </div>

            <section className="detail-card">
              <h3>Account details</h3>
              <dl className="detail-grid">
                <div>
                  <dt>
                    <Globe size={14} /> Website
                  </dt>
                  <dd>
                    {company.domain ? (
                      <a href={domainUrl} target="_blank" rel="noreferrer noopener">
                        {company.domain}
                      </a>
                    ) : (
                      <span className="muted">Not provided</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>
                    <Phone size={14} /> Phone
                  </dt>
                  <dd>{company.phone || <span className="muted">Not provided</span>}</dd>
                </div>
                <div>
                  <dt>
                    <MapPin size={14} /> Location
                  </dt>
                  <dd>{company.location || <span className="muted">Not provided</span>}</dd>
                </div>
                <div>
                  <dt>
                    <CalendarDays size={14} /> Added
                  </dt>
                  <dd>{formatDate(company.created_at)}</dd>
                </div>
              </dl>
              {company.notes && (
                <div className="detail-notes">
                  <span>Account notes</span>
                  <p>{company.notes}</p>
                </div>
              )}
            </section>

            <section className="detail-section">
              <div className="detail-section__head">
                <h3>
                  <Users size={16} /> Contacts
                  <span className="count-pill">{contacts.data?.items.length ?? 0}</span>
                </h3>
                <button type="button" className="text-link" onClick={() => onAddContact(company)}>
                  <Plus size={14} /> Add contact
                </button>
              </div>
              {contacts.loading && !contacts.data ? (
                <Skeleton width="100%" height={74} radius={14} />
              ) : (contacts.data?.items.length ?? 0) === 0 ? (
                <p className="detail-empty">No contacts at this company yet.</p>
              ) : (
                <div className="mini-list">
                  {contacts.data!.items.map((contact) => (
                    <button
                      key={contact.id}
                      type="button"
                      className="mini-row"
                      onClick={() => navigate(`/contacts?open=${contact.id}`)}
                    >
                      <span className="mini-row__person">
                        <Avatar name={contact.name} color={contact.owner_color} size="sm" />
                        <span className="mini-row__main">
                          <strong>{contact.name}</strong>
                          <span>{contact.title || contact.email || 'Contact'}</span>
                        </span>
                      </span>
                      <ContactStatusBadge status={contact.status} />
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="detail-section">
              <div className="detail-section__head">
                <h3>
                  <Handshake size={16} /> Deals
                  <span className="count-pill">{deals.data?.items.length ?? 0}</span>
                </h3>
                <button type="button" className="text-link" onClick={() => onAddDeal(company)}>
                  <Plus size={14} /> Add deal
                </button>
              </div>
              {deals.loading && !deals.data ? (
                <Skeleton width="100%" height={74} radius={14} />
              ) : (deals.data?.items.length ?? 0) === 0 ? (
                <p className="detail-empty">No deals for this account yet.</p>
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
                          {deal.contact_name || 'No primary contact'} · {formatCurrency(deal.value, currency, true)} · closes{' '}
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
                  <MessageSquare size={16} /> Activity
                  <span className="count-pill">{activities.data?.items.length ?? 0}</span>
                </h3>
                <button type="button" className="text-link" onClick={() => onLogActivity(company)}>
                  <Plus size={14} /> Log activity
                </button>
              </div>
              {activities.loading && !activities.data ? (
                <Skeleton width="100%" height={110} radius={14} />
              ) : (activities.data?.items.length ?? 0) === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No activity logged"
                  text="Capture calls, emails, and meetings to keep the account story clear."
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
        title="Delete this company?"
        message={
          company
            ? `${company.name} will be permanently removed. Its ${company.contact_count} contact${company.contact_count === 1 ? '' : 's'} and ${company.deal_count} deal${company.deal_count === 1 ? '' : 's'} will stay in your workspace but become unlinked.`
            : ''
        }
        confirmLabel="Delete company"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
