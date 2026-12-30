import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  CircleDollarSign,
  Clock,
  Download,
  Handshake,
  Percent,
  RefreshCw,
  Target,
  TrendingDown,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, errorMessage } from '../lib/api';
import { LEAD_SOURCE_COLORS, STAGE_META } from '../lib/constants';
import { formatCurrency, formatDate, formatPercent, pluralize, roleLabel } from '../lib/format';
import { useToast } from '../components/ui/Toast';
import { RevenueChart } from '../components/charts/RevenueChart';
import { DonutChart } from '../components/charts/DonutChart';
import { Avatar } from '../components/ui/Avatar';
import { StageBadge } from '../components/ui/Badge';
import { EmptyState, ErrorState, Skeleton, Spinner } from '../components/ui/States';
import type { ReportData } from '../types';

const RANGES = [3, 6, 12, 24];

function ReportsSkeleton() {
  return (
    <div className="page-stack">
      <div className="report-kpis">
        {[0, 1, 2, 3].map((item) => (
          <div className="card kpi-card" key={item}>
            <Skeleton width={120} height={14} />
            <Skeleton width={150} height={34} style={{ marginTop: 18 }} />
            <Skeleton width="80%" height={12} style={{ marginTop: 14 }} />
          </div>
        ))}
      </div>
      <div className="card"><Skeleton width="100%" height={320} /></div>
      <div className="dash-grid dash-grid--split">
        <div className="card"><Skeleton width="100%" height={280} /></div>
        <div className="card"><Skeleton width="100%" height={280} /></div>
      </div>
    </div>
  );
}

export function ReportsPage() {
  const toast = useToast();
  const [months, setMonths] = useState(6);
  const [exporting, setExporting] = useState(false);
  const { data, loading, error, reload } = useApi<ReportData>(`/reports?months=${months}`);

  async function exportDeals() {
    if (exporting) return;
    setExporting(true);
    try {
      const filename = await api.download('deals');
      toast.success(`Exported ${filename}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  const rangeLabel = RANGES.includes(months) ? `Last ${months} months` : `Last ${months} months`;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <div className="eyebrow">Insights</div>
          <h1>Reports</h1>
          <p className="page-head__sub">
            Revenue, pipeline health, and team performance — {rangeLabel.toLowerCase()}
            {data ? ` · ${formatDate(data.range.from)} – ${formatDate(data.range.to)}` : ''}.
          </p>
        </div>
        <div className="page-head__actions">
          <div className="segmented segmented--range" role="group" aria-label="Report range">
            {RANGES.map((option) => (
              <button
                key={option}
                type="button"
                className={`segmented__btn ${months === option ? 'is-active' : ''}`}
                onClick={() => setMonths(option)}
                aria-pressed={months === option}
              >
                {option === 12 ? '1Y' : option === 24 ? '2Y' : `${option}M`}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void exportDeals()} disabled={exporting}>
            {exporting ? <Spinner size={16} /> : <Download size={16} />} Export deals
          </button>
        </div>
      </div>

      {error && !data ? (
        <div className="card">
          <ErrorState message={error} onRetry={() => void reload()} />
        </div>
      ) : loading && !data ? (
        <ReportsSkeleton />
      ) : data ? (
        <ReportsContent data={data} onRefresh={() => void reload()} />
      ) : null}
    </div>
  );
}

function ReportsContent({ data, onRefresh }: { data: ReportData; onRefresh: () => void }) {
  const navigate = useNavigate();
  const currency = data.currency;
  const { summary, revenueSeries, pipelineByStage, leadSources, ownerPerformance, industryBreakdown, lossReasons, topOpenDeals } = data;

  const pipelineTotal = pipelineByStage.reduce((total, stage) => total + stage.value, 0);
  const pipelineSlices = pipelineByStage.map((stage) => ({
    label: STAGE_META[stage.stage].label,
    value: stage.value,
    color: STAGE_META[stage.stage].color,
  }));
  const sourceTotal = leadSources.reduce((total, source) => total + source.count, 0);
  const sourceSlices = leadSources.map((source, index) => ({
    label: source.source,
    value: source.count,
    color: LEAD_SOURCE_COLORS[index % LEAD_SOURCE_COLORS.length],
  }));
  const maxIndustry = Math.max(...industryBreakdown.map((item) => item.value), 1);
  const maxOwnerWon = Math.max(...ownerPerformance.map((owner) => owner.wonValue), 1);

  return (
    <>
      <div className="report-kpis">
        <article className="card kpi-card kpi-card--report">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#e5f3eb', color: '#2c8a58' }}>
              <CircleDollarSign size={18} />
            </span>
            <span className="kpi-card__label">Closed-won revenue</span>
          </div>
          <div className="kpi-card__value">{formatCurrency(summary.wonValue, currency)}</div>
          <div className="kpi-card__meta">
            <strong>{pluralize(summary.wonCount, 'deal')}</strong> won in this period · {formatCurrency(summary.lostValue, currency, true)} lost
          </div>
        </article>

        <article className="card kpi-card kpi-card--report">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#f0ecfd', color: '#6b4fd6' }}>
              <Award size={18} />
            </span>
            <span className="kpi-card__label">Win rate</span>
          </div>
          <div className="kpi-card__value">
            {summary.winRate.toFixed(1)}
            <span className="kpi-card__unit">%</span>
          </div>
          <div className="kpi-progress">
            <div className="progress progress--purple">
              <span style={{ width: `${Math.max(3, Math.min(100, summary.winRate))}%` }} />
            </div>
            <div className="kpi-progress__top" style={{ marginTop: 8 }}>
              <span>{pluralize(summary.closedCount, 'closed deal')}</span>
              <span>
                {summary.wonCount}W · {summary.lostCount}L
              </span>
            </div>
          </div>
        </article>

        <article className="card kpi-card kpi-card--report">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#edf1fe', color: '#4265d6' }}>
              <Handshake size={18} />
            </span>
            <span className="kpi-card__label">Avg. deal size</span>
          </div>
          <div className="kpi-card__value">{formatCurrency(summary.avgDealSize, currency)}</div>
          <div className="kpi-card__meta">Average value of deals closed won in this period</div>
        </article>

        <article className="card kpi-card kpi-card--report">
          <div className="kpi-card__head">
            <span className="kpi-card__icon" style={{ backgroundColor: '#fbf2e1', color: '#b87316' }}>
              <Clock size={18} />
            </span>
            <span className="kpi-card__label">Avg. sales cycle</span>
          </div>
          <div className="kpi-card__value">
            {summary.avgCycleDays.toFixed(0)}
            <span className="kpi-card__unit">days</span>
          </div>
          <div className="kpi-card__meta">From deal creation to closed-won</div>
        </article>
      </div>

      <div className="stat-strip">
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#e6f4f1', color: '#1c7569' }}>
            <Wallet size={17} />
          </span>
          <div>
            <span>Open pipeline</span>
            <strong>{formatCurrency(summary.pipelineValue, currency, true)}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#f0ecfd', color: '#6b4fd6' }}>
            <Target size={17} />
          </span>
          <div>
            <span>Weighted forecast</span>
            <strong>{formatCurrency(summary.weightedPipeline, currency, true)}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#edf1fe', color: '#4265d6' }}>
            <Handshake size={17} />
          </span>
          <div>
            <span>Open deals</span>
            <strong>{summary.openDeals}</strong>
          </div>
        </div>
        <div className="stat-strip__item">
          <span className="stat-strip__icon" style={{ backgroundColor: '#fbf2e1', color: '#b87316' }}>
            <UserPlus size={17} />
          </span>
          <div>
            <span>New contacts</span>
            <strong>{summary.newContacts}</strong>
          </div>
        </div>
      </div>

      <section className="card chart-card">
        <div className="card__head">
          <div>
            <h2>Revenue vs. target</h2>
            <p>
              Closed-won revenue by month against your {formatCurrency(data.monthlyTarget, currency, true)} monthly target
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onRefresh} aria-label="Refresh report">
            <RefreshCw size={16} />
          </button>
        </div>
        <RevenueChart data={revenueSeries} currency={currency} height={310} />
      </section>

      <div className="dash-grid dash-grid--split">
        <section className="card donut-card">
          <div className="card__head">
            <div>
              <h2>Open pipeline by stage</h2>
              <p>{pluralize(summary.openDeals, 'open deal')} worth {formatCurrency(pipelineTotal, currency, true)}</p>
            </div>
            <button type="button" className="text-link" onClick={() => navigate('/deals')}>
              Open board <ArrowRight size={14} />
            </button>
          </div>
          {pipelineTotal === 0 ? (
            <EmptyState icon={Handshake} title="No open pipeline" text="Create a deal to see your pipeline split by stage." />
          ) : (
            <div className="donut-layout">
              <DonutChart slices={pipelineSlices} total={pipelineTotal} centerLabel="Open pipeline" currency={currency} />
              <div className="donut-legend">
                {pipelineByStage.map((stage) => {
                  const meta = STAGE_META[stage.stage];
                  return (
                    <button
                      key={stage.stage}
                      type="button"
                      className="legend-row"
                      onClick={() => navigate(`/deals?stage=${stage.stage}`)}
                    >
                      <span className="legend-row__swatch" style={{ backgroundColor: meta.color }} />
                      <span className="legend-row__label">
                        {meta.label}
                        <small>{pluralize(stage.count, 'deal')}</small>
                      </span>
                      <span className="legend-row__value">
                        {formatCurrency(stage.value, currency, true)}
                        <small>{formatCurrency(stage.weighted, currency, true)} weighted</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="card donut-card">
          <div className="card__head">
            <div>
              <h2>Lead sources</h2>
              <p>{pluralize(summary.newContacts, 'new contact')} added in this period</p>
            </div>
            <button type="button" className="text-link" onClick={() => navigate('/contacts')}>
              View contacts <ArrowRight size={14} />
            </button>
          </div>
          {leadSources.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title="No new contacts in this period"
              text="New contacts and where they came from will appear here."
            />
          ) : (
            <div className="donut-layout">
              <DonutChart
                slices={sourceSlices}
                total={sourceTotal}
                centerLabel="New contacts"
                formatValue={(value) => `${value}`}
              />
              <div className="donut-legend">
                {leadSources.map((source, index) => (
                  <div className="legend-row legend-row--static" key={source.source}>
                    <span
                      className="legend-row__swatch"
                      style={{ backgroundColor: LEAD_SOURCE_COLORS[index % LEAD_SOURCE_COLORS.length] }}
                    />
                    <span className="legend-row__label">
                      {source.source}
                      <small>{pluralize(source.count, 'contact')}</small>
                    </span>
                    <span className="legend-row__value">{formatPercent(source.share, 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="dash-grid dash-grid--split">
        <section className="card">
          <div className="card__head">
            <div>
              <h2>Won revenue by industry</h2>
              <p>Where your closed-won revenue came from</p>
            </div>
          </div>
          {industryBreakdown.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No won revenue in this period"
              text="Close a deal in the selected range to see the industry split."
            />
          ) : (
            <div className="hbar-list">
              {industryBreakdown.map((item, index) => (
                <div className="hbar-row" key={item.industry}>
                  <div className="hbar-row__top">
                    <span className="hbar-row__name">
                      <i style={{ backgroundColor: LEAD_SOURCE_COLORS[index % LEAD_SOURCE_COLORS.length] }} />
                      {item.industry}
                    </span>
                    <span className="hbar-row__value">
                      <strong>{formatCurrency(item.value, currency, true)}</strong>
                      <small>
                        {pluralize(item.deals, 'deal')} · {formatPercent(item.share, 0)}
                      </small>
                    </span>
                  </div>
                  <div className="hbar-row__track">
                    <span
                      style={{
                        width: `${Math.max(3, (item.value / maxIndustry) * 100)}%`,
                        backgroundColor: LEAD_SOURCE_COLORS[index % LEAD_SOURCE_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card__head">
            <div>
              <h2>Why deals are lost</h2>
              <p>Patterns from {pluralize(summary.lostCount, 'lost deal')} in this period</p>
            </div>
          </div>
          {lossReasons.length === 0 ? (
            <EmptyState
              icon={TrendingDown}
              title="No lost deals in this period"
              text="When a deal is marked closed-lost, add a reason to spot patterns here."
            />
          ) : (
            <div className="loss-list">
              {lossReasons.map((item) => (
                <div className="loss-row" key={item.reason}>
                  <span className="loss-row__icon">
                    <TrendingDown size={15} />
                  </span>
                  <div className="loss-row__main">
                    <strong>{item.reason}</strong>
                    <span>{pluralize(item.count, 'deal')} lost</span>
                  </div>
                  <strong className="loss-row__value">{formatCurrency(item.value, currency, true)}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card table-card">
        <div className="card__head card__head--padded">
          <div>
            <h2>Team performance</h2>
            <p>Closed-won revenue, open pipeline, and win rate by owner</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Team member</th>
                <th className="num">Won revenue</th>
                <th className="num">Open pipeline</th>
                <th>Deals won / lost</th>
                <th>Win rate</th>
              </tr>
            </thead>
            <tbody>
              {ownerPerformance.map((owner) => (
                <tr key={owner.id}>
                  <td>
                    <div className="cell-primary">
                      <Avatar name={owner.name} color={owner.avatar_color} size="sm" />
                      <div>
                        <strong>{owner.name}</strong>
                        <span>
                          {owner.title || roleLabel(owner.role)} · {roleLabel(owner.role)}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="num">
                    <div className="cell-stack cell-stack--right">
                      <strong>{formatCurrency(owner.wonValue, currency, true)}</strong>
                      <span className="owner-bar">
                        <i style={{ width: `${Math.max(2, (owner.wonValue / maxOwnerWon) * 100)}%` }} />
                      </span>
                    </div>
                  </td>
                  <td className="num">
                    <div className="cell-stack cell-stack--right">
                      <strong>{formatCurrency(owner.openValue, currency, true)}</strong>
                      <span>{pluralize(owner.openCount, 'open deal')}</span>
                    </div>
                  </td>
                  <td>
                    <span className="win-loss">
                      <span className="win-loss__won">{owner.wonCount} won</span>
                      <span className="win-loss__lost">{owner.lostCount} lost</span>
                    </span>
                  </td>
                  <td>
                    <div className="inline-progress">
                      <div className="progress progress--narrow">
                        <span style={{ width: `${Math.max(2, Math.min(100, owner.winRate))}%` }} />
                      </div>
                      <span>{owner.wonCount + owner.lostCount > 0 ? formatPercent(owner.winRate, 0) : '—'}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card table-card">
        <div className="card__head card__head--padded">
          <div>
            <h2>Top open deals</h2>
            <p>The largest opportunities currently in your pipeline</p>
          </div>
          <button type="button" className="text-link" onClick={() => navigate('/deals')}>
            View board <ArrowRight size={14} />
          </button>
        </div>
        {topOpenDeals.length === 0 ? (
          <EmptyState icon={Handshake} title="No open deals" text="Open opportunities will be listed here." />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Deal</th>
                  <th>Stage</th>
                  <th className="num">Value</th>
                  <th className="num">Probability</th>
                  <th>Expected close</th>
                  <th>Owner</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {topOpenDeals.map((deal) => (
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
                    <td className="num">{deal.probability}%</td>
                    <td>{formatDate(deal.expected_close_date, { month: 'short', day: 'numeric' })}</td>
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
                      <ArrowUpRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="list-footnote">
        <Percent size={13} /> Report generated {formatDate(data.generatedAt, { month: 'short', day: 'numeric', year: 'numeric' })} · figures update
        the moment deals or contacts change.
      </p>
    </>
  );
}
