import { Router } from 'express';
import { all } from '../db.js';
import { addUtcMonths, monthKey, monthLabel, round2 } from '../util.js';
import { getWorkspace } from '../workspace.js';
import { OPEN_STAGES, type DealStage } from '../types.js';
import { ACTIVITY_SELECT } from './activities.js';
import { DEAL_SELECT } from './deals.js';
import { TASK_SELECT } from './tasks.js';

export const dashboardRouter = Router();

interface DealLite {
  id: string;
  value: number;
  stage: DealStage;
  probability: number;
  closed_at: string | null;
  created_at: string;
}

interface CreatedAtRow {
  created_at: string;
}

export function buildRevenueSeries(dealRows: DealLite[], months: number, target: number, now: Date) {
  const buckets = new Map<string, number>();
  for (const deal of dealRows) {
    if (deal.stage !== 'won' || !deal.closed_at) continue;
    const key = monthKey(new Date(deal.closed_at));
    buckets.set(key, (buckets.get(key) ?? 0) + deal.value);
  }
  const series: { key: string; label: string; revenue: number; target: number }[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const key = monthKey(addUtcMonths(now, -i));
    series.push({
      key,
      label: monthLabel(key),
      revenue: round2(buckets.get(key) ?? 0),
      target: round2(target),
    });
  }
  return series;
}

dashboardRouter.get('/', (_req, res) => {
  const workspace = getWorkspace();
  const now = new Date();
  const currentKey = monthKey(now);
  const previousKey = monthKey(addUtcMonths(now, -1));

  const dealRows = all<DealLite>(
    'SELECT id, value, stage, probability, closed_at, created_at FROM deals',
  );
  const openDeals = dealRows.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
  const pipelineValue = round2(openDeals.reduce((sum, d) => sum + d.value, 0));
  const weightedPipeline = round2(openDeals.reduce((sum, d) => sum + (d.value * d.probability) / 100, 0));

  let wonThisMonth = 0;
  let wonLastMonth = 0;
  let totalWon = 0;
  let wonCount = 0;
  let lostCount = 0;
  for (const deal of dealRows) {
    if (deal.stage === 'won') {
      totalWon += deal.value;
      wonCount += 1;
      if (deal.closed_at) {
        const key = monthKey(new Date(deal.closed_at));
        if (key === currentKey) wonThisMonth += deal.value;
        if (key === previousKey) wonLastMonth += deal.value;
      }
    } else if (deal.stage === 'lost') {
      lostCount += 1;
    }
  }
  wonThisMonth = round2(wonThisMonth);
  wonLastMonth = round2(wonLastMonth);
  totalWon = round2(totalWon);
  const closedCount = wonCount + lostCount;

  const contactRows = all<CreatedAtRow>('SELECT created_at FROM contacts');
  let newContactsThisMonth = 0;
  let newContactsLastMonth = 0;
  for (const contact of contactRows) {
    const key = monthKey(new Date(contact.created_at));
    if (key === currentKey) newContactsThisMonth += 1;
    if (key === previousKey) newContactsLastMonth += 1;
  }

  const pipelineByStage = OPEN_STAGES.map((stage) => {
    const items = openDeals.filter((d) => d.stage === stage);
    return {
      stage,
      count: items.length,
      value: round2(items.reduce((sum, d) => sum + d.value, 0)),
      weighted: round2(items.reduce((sum, d) => sum + (d.value * d.probability) / 100, 0)),
    };
  });

  const tasksDue = all<Record<string, unknown>>(
    `${TASK_SELECT} WHERE t.status = 'open' ORDER BY t.due_date IS NULL, t.due_date ASC LIMIT 6`,
  );
  const recentActivities = all<Record<string, unknown>>(`${ACTIVITY_SELECT} ORDER BY a.occurred_at DESC LIMIT 7`);
  const topDeals = all<Record<string, unknown>>(
    `${DEAL_SELECT} WHERE d.stage NOT IN ('won', 'lost') ORDER BY d.value DESC LIMIT 5`,
  );

  res.json({
    workspace: {
      name: workspace.name,
      currency: workspace.currency,
      monthly_target: workspace.monthly_target,
    },
    metrics: {
      pipelineValue,
      weightedPipeline,
      openDeals: openDeals.length,
      wonThisMonth,
      wonLastMonth,
      revenueTrendPct: wonLastMonth > 0 ? round2(((wonThisMonth - wonLastMonth) / wonLastMonth) * 100) : null,
      targetAttainment: workspace.monthly_target > 0 ? round2((wonThisMonth / workspace.monthly_target) * 100) : null,
      winRate: closedCount > 0 ? round2((wonCount / closedCount) * 100) : 0,
      wonCount,
      lostCount,
      newContactsThisMonth,
      newContactsLastMonth,
      newContactsTrendPct:
        newContactsLastMonth > 0 ? round2(((newContactsThisMonth - newContactsLastMonth) / newContactsLastMonth) * 100) : null,
      totalWon,
      avgDealSize: wonCount > 0 ? round2(totalWon / wonCount) : 0,
    },
    revenueSeries: buildRevenueSeries(dealRows, 8, workspace.monthly_target, now),
    pipelineByStage,
    tasksDue,
    recentActivities,
    topDeals,
  });
});
