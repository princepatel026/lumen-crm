import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Handshake,
  ListChecks,
  MessageSquare,
  Plus,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { ACTIVITY_META, STAGE_META } from '../lib/constants';
import {
  firstName,
  formatCurrency,
  formatDateShort,
  formatRelative,
  getDueMeta,
  greeting,
  parseDate,
  todayLabel,
} from '../lib/format';
import { useAuth, useCurrency } from '../context/AuthContext';
import { useToast } from '../components/ui/Toast';
import { RevenueChart } from '../components/charts/RevenueChart';
import { Sparkline } from '../components/charts/Sparkline';
import { Avatar } from '../components/ui/Avatar';
import { StageBadge } from '../components/ui/Badge';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { ActivityTypeIcon } from '../components/ActivityTypeIcon';
import type { DashboardData, Task } from '../types';

function isPastDate(value: string | null): boolean {
  if (!value) return false;
  const date = parseDate(value);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return date.getTime() < start;
}

function DashboardSkeleton() {
  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <Skeleton width={150} height={13} />
          <Skeleton width={340} height={42} style={{ marginTop: 12 }} />
          <Skeleton width={280} height={15} style={{ marginTop: 10 }} />
        </div>
        <Skeleton width={220} height={40} radius={12} />
      </div>
      <div className="kpi-grid">
        {[0, 1, 2, 3].map((item) => (
          <div className="card kpi-card" key={item}>
            <Skeleton width={120} height={14} />
            <Skeleton width={160} height={36} style={{ marginTop: 18 }} />
            <Skeleton width="85%" height={13} style={{ marginTop: 14 }} />
            <Skeleton width="100%" height={6} style={{ marginTop: 18 }} />
          </div>
        ))}
      </div>
      <div className="dash-grid dash-grid--main">
        <div className="card"><Skeleton width="100%" height={300} /></div>
        <div className="card"><Skeleton width="100%" height={300} /></div>
      </div>
      <div className="dash-grid dash-grid--split">
        <div className="card"><Skeleton width="100%" height={280} /></div>
        <div className="card"><Skeleton width="100%" height={280} /></div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const workspaceCurrency = useCurrency();
  const { data, loading, error, reload } = useApi<DashboardData>('/dashboard');
  const [completing, setCompleting] = useState<string | null>(null);

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void reload()} />;
  if (!data) return null;

  const currency = data.workspace.currency || workspaceCurrency;
  const { metrics, revenueSeries, pipelineByStage, tasksDue, recentActivities, topDeals } = data;
  const maxStageValue = Math.max(...pipelineByStage.map((stage) => stage.value), 1);
  const maxSeriesValue = Math.max(...revenueSeries.map((point) => point.revenue), 1);

  async function completeTask(task: Task) {
    if (completing) return;
    setCompleting(task.id);
    try {
      await api.patch(`/tasks/${task.id}`, { status: 'done' });
      toast.success('Task marked complete.');
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCompleting(null);
    }
  }

  function openActivity(activityId: string, contactId: string | null, dealId: string | null, companyId: string | null) {
    if (dealId) navigate(`/deals?open=${dealId}`);
    else if (contactId) navigate(`/contacts?open=${contactId}`);
    else if (companyId) navigate(`/companies?open=${companyId}`);
    else navigate(`/activity?focus=${activityId}`);
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <div className="eyebrow">{todayLabel()}</div>
          <h1>
            {greeting()}, {firstName(user?.name ?? 'there')}.
          </h1>
          <p className="page-head__sub">Here&rsquo;s what&rsquo;s moving across your pipeline today.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/activity?new=1')}>
            <MessageSquare size={16} /> Log activity
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/deals?new=1')}>
            <Plus size={16} /> Add deal
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <article className="card kpi-card">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
              <Wallet size={18} />
            </span>
            <span className="kpi-card__label">Open pipeline</span>
          </div>
          <div className="kpi-card__value">{formatCurrency(metrics.pipelineValue, currency, true)}</div>
          <div className="kpi-card__meta">
            <strong>{formatCurrency(metrics.weightedPipeline, currency, true)}</strong> weighted across{' '}
            {metrics.openDeals} active deal{metrics.openDeals === 1 ? '' : 's'}
          </div>
          <div className="kpi-card__footer">
            <span className="kpi-card__tag">Avg. deal {formatCurrency(metrics.avgDealSize, currency, true)}</span>
            <Link to="/deals" className="kpi-card__link">
              View pipeline <ArrowRight size={14} />
            </Link>
          </div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#e5f3eb', color: '#2c8a58' }}>
              <Target size={18} />
            </span>
            <span className="kpi-card__label">Won this month</span>
            {metrics.revenueTrendPct !== null && (
              <span className={`trend-chip ${metrics.revenueTrendPct >= 0 ? 'is-up' : 'is-down'}`}>
                {metrics.revenueTrendPct >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {metrics.revenueTrendPct >= 0 ? '+' : ''}
                {metrics.revenueTrendPct.toFixed(1)}%
              </span>
            )}
          </div>
          <div className="kpi-card__value">{formatCurrency(metrics.wonThisMonth, currency)}</div>
          <div className="kpi-card__meta">
            vs. {formatCurrency(metrics.wonLastMonth, currency, true)} closed last month
          </div>
          <div className="kpi-progress">
            <div className="kpi-progress__top">
              <span>
                {metrics.targetAttainment !== null ? `${Math.round(metrics.targetAttainment)}%` : '—'} of monthly target
              </span>
              <strong>{formatCurrency(data.workspace.monthly_target, currency, true)}</strong>
            </div>
            <div className="progress">
              <span style={{ width: `${Math.min(100, Math.max(2, metrics.targetAttainment ?? 0))}%` }} />
            </div>
          </div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#f0ecfd', color: '#6b4fd6' }}>
              <Trophy size={18} />
            </span>
            <span className="kpi-card__label">Win rate</span>
            <span className="kpi-card__aside">All time</span>
          </div>
          <div className="kpi-card__value">
            {metrics.winRate.toFixed(1)}
            <span className="kpi-card__unit">%</span>
          </div>
          <div className="kpi-card__meta">
            <strong>{metrics.wonCount} won</strong> · {metrics.lostCount} lost · {formatCurrency(metrics.totalWon, currency, true)} closed
          </div>
          <div className="kpi-card__footer kpi-card__footer--chart">
            <div className="progress progress--purple">
              <span style={{ width: `${Math.max(3, Math.min(100, metrics.winRate))}%` }} />
            </div>
            <span className="kpi-card__tag">Healthy benchmark is 60%+</span>
          </div>
        </article>

        <article className="card kpi-card">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#edf1fe', color: '#4265d6' }}>
              <UserPlus size={18} />
            </span>
            <span className="kpi-card__label">New contacts</span>
            {metrics.newContactsTrendPct !== null && (
              <span className={`trend-chip ${metrics.newContactsTrendPct >= 0 ? 'is-up' : 'is-down'}`}>
                {metrics.newContactsTrendPct >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {metrics.newContactsTrendPct >= 0 ? '+' : ''}
                {metrics.newContactsTrendPct.toFixed(0)}%
              </span>
            )}
          </div>
          <div className="kpi-card__value-row">
            <div className="kpi-card__value">{metrics.newContactsThisMonth}</div>
            <Sparkline values={revenueSeries.map((point) => point.revenue)} color="#4f73e8" width={92} height={36} />
          </div>
          <div className="kpi-card__meta">
            added this month · {metrics.newContactsLastMonth} last month
          </div>
          <div className="kpi-card__footer">
            <span className="kpi-card__tag">Keep the top of funnel full</span>
            <Link to="/contacts?new=1" className="kpi-card__link">
              Add contact <ArrowRight size={14} />
            </Link>
          </div>
        </article>
      </div>

      <div className="dash-grid dash-grid--main">
        <section className="card chart-card">
          <div className="card__head">
            <div>
              <h2>Revenue momentum</h2>
              <p>Closed-won revenue against your monthly target</p>
            </div>
            <div className="chart-card__aside">
              <span>Best month</span>
              <strong>
                {formatCurrency(maxSeriesValue, currency, true)}
              </strong>
            </div>
          </div>
          <RevenueChart data={revenueSeries} currency={currency} />
        </section>

        <section className="card pipeline-card">
          <div className="card__head">
            <div>
              <h2>Pipeline by stage</h2>
              <p>{metrics.openDeals} open deals in motion</p>
            </div>
            <Link to="/deals" className="icon-btn" aria-label="Open deals board">
              <ArrowUpRight size={17} />
            </Link>
          </div>

          <div className="stage-bars">
            {pipelineByStage.map((stage) => {
              const meta = STAGE_META[stage.stage];
              return (
                <Link to={`/deals?stage=${stage.stage}`} className="stage-bar" key={stage.stage}>
                  <div className="stage-bar__top">
                    <span>
                      <i style={{ backgroundColor: meta.color }} />
                      {meta.label}
                    </span>
                    <strong>{formatCurrency(stage.value, currency, true)}</strong>
                  </div>
                  <div className="stage-bar__track">
                    <span style={{ width: `${Math.max(4, (stage.value / maxStageValue) * 100)}%`, backgroundColor: meta.color }} />
                  </div>
                  <div className="stage-bar__meta">
                    {stage.count} deal{stage.count === 1 ? '' : 's'} · {formatCurrency(stage.weighted, currency, true)} weighted
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="pipeline-card__foot">
            <div>
              <span>Total open pipeline</span>
              <strong>{formatCurrency(metrics.pipelineValue, currency)}</strong>
            </div>
            <Link to="/deals" className="text-link">
              View board <ArrowRight size={14} />
            </Link>
          </div>
        </section>
      </div>

      <div className="dash-grid dash-grid--split">
        <section className="card table-card">
          <div className="card__head">
            <div>
              <h2>Top open deals</h2>
              <p>Biggest opportunities to move forward this week</p>
            </div>
            <Link to="/deals" className="text-link">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {topDeals.length === 0 ? (
            <EmptyState
              icon={Handshake}
              title="No open deals yet"
              text="Add your first opportunity and start building momentum."
              action={
                <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/deals?new=1')}>
                  <Plus size={15} /> Add deal
                </button>
              }
            />
          ) : (
            <div className="table-scroll">
              <table className="data-table data-table--compact">
                <thead>
                  <tr>
                    <th>Deal</th>
                    <th>Stage</th>
                    <th className="num">Value</th>
                    <th>Expected close</th>
                    <th>Owner</th>
                  </tr>
                </thead>
                <tbody>
                  {topDeals.map((deal) => (
                    <tr
                      key={deal.id}
                      className="is-clickable"
                      tabIndex={0}
                      onClick={() => navigate(`/deals?open=${deal.id}`)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') navigate(`/deals?open=${deal.id}`);
                      }}
                    >
                      <td>
                        <div className="cell-primary">
                          <span className="cell-icon">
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
                        <strong>{formatCurrency(deal.value, currency, true)}</strong>
                      </td>
                      <td>
                        <span className={isPastDate(deal.expected_close_date) ? 'text-danger' : ''}>
                          {formatDateShort(deal.expected_close_date)}
                        </span>
                      </td>
                      <td>
                        <div className="cell-owner">
                          <Avatar name={deal.owner_name || 'Unassigned'} color={deal.owner_color} size="xs" />
                          <span>{deal.owner_name || 'Unassigned'}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card tasks-card">
          <div className="card__head">
            <div>
              <h2>Tasks due</h2>
              <p>The next follow-ups that need you</p>
            </div>
            <Link to="/tasks" className="text-link">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {tasksDue.length === 0 ? (
            <EmptyState icon={ListChecks} title="You're all caught up" text="No open tasks right now. A rare and beautiful thing." />
          ) : (
            <div className="dash-tasks">
              {tasksDue.map((task) => {
                const due = getDueMeta(task.due_date);
                return (
                  <div className={`dash-task ${due.tone === 'overdue' ? 'is-overdue' : ''}`} key={task.id}>
                    <button
                      type="button"
                      className="task-check"
                      aria-label={`Mark "${task.title}" as complete`}
                      onClick={() => void completeTask(task)}
                      disabled={completing === task.id}
                    >
                      <CheckCircle2 size={19} />
                    </button>
                    <button type="button" className="dash-task__body" onClick={() => navigate(`/tasks?open=${task.id}`)}>
                      <strong>{task.title}</strong>
                      <span className="dash-task__meta">
                        <span className={`due-pill due-pill--${due.tone}`}>
                          <Clock size={12} /> {due.label}
                        </span>
                        {task.deal_name && <span className="dash-task__deal">{task.deal_name}</span>}
                      </span>
                    </button>
                    <Avatar name={task.assignee_name || 'Unassigned'} color={task.assignee_color} size="xs" />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="card activity-card">
        <div className="card__head">
          <div>
            <h2>Recent activity</h2>
            <p>The latest conversations and updates across your team</p>
          </div>
          <Link to="/activity" className="text-link">
            View timeline <ArrowRight size={14} />
          </Link>
        </div>
        {recentActivities.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No activity yet"
            text="Log a call, email, meeting, or note to start building your shared history."
          />
        ) : (
          <div className="activity-preview-grid">
            {recentActivities.map((activity) => {
              const meta = ACTIVITY_META[activity.type];
              return (
                <button
                  key={activity.id}
                  type="button"
                  className="activity-preview"
                  onClick={() => openActivity(activity.id, activity.contact_id, activity.deal_id, activity.company_id)}
                >
                  <span className="activity-preview__icon" style={{ backgroundColor: meta.soft, color: meta.color }}>
                    <ActivityTypeIcon type={activity.type} size={17} />
                  </span>
                  <span className="activity-preview__body">
                    <strong>{activity.subject}</strong>
                    {activity.notes && <span className="activity-preview__notes">{activity.notes}</span>}
                    <span className="activity-preview__meta">
                      <Avatar name={activity.user_name || 'System'} color={activity.user_color} size="xs" />
                      {activity.user_name || 'System'} · {formatRelative(activity.occurred_at)}
                      {(activity.deal_name || activity.contact_name || activity.company_name) && (
                        <span className="activity-preview__link">
                          <Building2 size={12} />
                          {activity.deal_name || activity.contact_name || activity.company_name}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
