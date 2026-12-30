import { Router } from 'express';
import { all } from '../db.js';
import { addUtcMonths, intStr, monthKey, round2, startOfUtcMonth } from '../util.js';
import { getWorkspace } from '../workspace.js';
import { DEAL_SELECT } from './deals.js';
import { buildRevenueSeries } from './dashboard.js';
import { OPEN_STAGES, type DealStage } from '../types.js';

export const reportsRouter = Router();

interface DealLite {
  id: string;
  title: string;
  value: number;
  stage: DealStage;
  probability: number;
  closed_at: string | null;
  created_at: string;
  owner_id: string | null;
  company_id: string | null;
  lost_reason: string;
}

interface ContactLite {
  id: string;
  source: string;
  created_at: string;
}

interface UserLite {
  id: string;
  name: string;
  title: string;
  role: string;
  avatar_color: string;
}

interface CompanyLite {
  id: string;
  industry: string;
}

reportsRouter.get('/', (req, res) => {
  const workspace = getWorkspace();
  const months = intStr(req.query.months, 6, 1, 24);
  const now = new Date();
  const rangeStart = addUtcMonths(startOfUtcMonth(now), -(months - 1));
  const rangeStartIso = rangeStart.toISOString();
  const nowIso = now.toISOString();

  const deals = all<DealLite>(
    'SELECT id, title, value, stage, probability, closed_at, created_at, owner_id, company_id, lost_reason FROM deals',
  );
  const contacts = all<ContactLite>('SELECT id, source, created_at FROM contacts');
  const users = all<UserLite>('SELECT id, name, title, role, avatar_color FROM users');
  const companies = all<CompanyLite>('SELECT id, industry FROM companies');
  const industryById = new Map(companies.map((c) => [c.id, c.industry || 'Other']));

  const inRange = (iso: string | null): boolean => !!iso && iso >= rangeStartIso && iso <= nowIso;

  const wonDeals = deals.filter((d) => d.stage === 'won' && inRange(d.closed_at));
  const lostDeals = deals.filter((d) => d.stage === 'lost' && inRange(d.closed_at));
  const closedDeals = [...wonDeals, ...lostDeals];
  const openDeals = deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');

  const wonValue = round2(wonDeals.reduce((sum, d) => sum + d.value, 0));
  const lostValue = round2(lostDeals.reduce((sum, d) => sum + d.value, 0));
  const pipelineValue = round2(openDeals.reduce((sum, d) => sum + d.value, 0));
  const weightedPipeline = round2(openDeals.reduce((sum, d) => sum + (d.value * d.probability) / 100, 0));
  const avgDealSize = wonDeals.length > 0 ? round2(wonValue / wonDeals.length) : 0;
  const avgCycleDays =
    wonDeals.length > 0
      ? round2(
          wonDeals.reduce((sum, d) => {
            const closed = d.closed_at ? new Date(d.closed_at).getTime() : now.getTime();
            return sum + Math.max(0, (closed - new Date(d.created_at).getTime()) / 86_400_000);
          }, 0) / wonDeals.length,
        )
      : 0;
  const newContacts = contacts.filter((c) => inRange(c.created_at));

  // ---- Revenue series ------------------------------------------------------
  const revenueSeries = buildRevenueSeries(deals, months, workspace.monthly_target, now);

  // ---- Pipeline by stage (current snapshot) --------------------------------
  const pipelineByStage = OPEN_STAGES.map((stage) => {
    const items = openDeals.filter((d) => d.stage === stage);
    return {
      stage,
      count: items.length,
      value: round2(items.reduce((sum, d) => sum + d.value, 0)),
      weighted: round2(items.reduce((sum, d) => sum + (d.value * d.probability) / 100, 0)),
    };
  });

  // ---- Lead sources (new contacts in range) --------------------------------
  const sourceCounts = new Map<string, number>();
  for (const contact of newContacts) {
    const source = contact.source || 'Unknown';
    sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1);
  }
  const leadSources = [...sourceCounts.entries()]
    .map(([source, count]) => ({ source, count, share: newContacts.length > 0 ? round2((count / newContacts.length) * 100) : 0 }))
    .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source));

  // ---- Owner performance ---------------------------------------------------
  const ownerPerformance = users
    .map((user) => {
      const userWon = wonDeals.filter((d) => d.owner_id === user.id);
      const userLost = lostDeals.filter((d) => d.owner_id === user.id);
      const userOpen = openDeals.filter((d) => d.owner_id === user.id);
      const closedCount = userWon.length + userLost.length;
      return {
        id: user.id,
        name: user.name,
        title: user.title,
        role: user.role,
        avatar_color: user.avatar_color,
        wonValue: round2(userWon.reduce((sum, d) => sum + d.value, 0)),
        wonCount: userWon.length,
        lostCount: userLost.length,
        openValue: round2(userOpen.reduce((sum, d) => sum + d.value, 0)),
        openCount: userOpen.length,
        winRate: closedCount > 0 ? round2((userWon.length / closedCount) * 100) : 0,
      };
    })
    .sort((a, b) => b.wonValue - a.wonValue || b.openValue - a.openValue);

  // ---- Revenue by industry -------------------------------------------------
  const industryMap = new Map<string, { value: number; deals: number }>();
  for (const deal of wonDeals) {
    const industry = (deal.company_id && industryById.get(deal.company_id)) || 'Other';
    const entry = industryMap.get(industry) ?? { value: 0, deals: 0 };
    entry.value += deal.value;
    entry.deals += 1;
    industryMap.set(industry, entry);
  }
  const industryBreakdown = [...industryMap.entries()]
    .map(([industry, entry]) => ({
      industry,
      value: round2(entry.value),
      deals: entry.deals,
      share: wonValue > 0 ? round2((entry.value / wonValue) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  // ---- Loss reasons --------------------------------------------------------
  const lossMap = new Map<string, { count: number; value: number }>();
  for (const deal of lostDeals) {
    const reason = deal.lost_reason.trim() || 'Not recorded';
    const entry = lossMap.get(reason) ?? { count: 0, value: 0 };
    entry.count += 1;
    entry.value += deal.value;
    lossMap.set(reason, entry);
  }
  const lossReasons = [...lossMap.entries()]
    .map(([reason, entry]) => ({ reason, count: entry.count, value: round2(entry.value) }))
    .sort((a, b) => b.count - a.count || b.value - a.value);

  const topOpenDeals = all<Record<string, unknown>>(
    `${DEAL_SELECT} WHERE d.stage NOT IN ('won', 'lost') ORDER BY d.value DESC LIMIT 5`,
  );

  res.json({
    range: {
      months,
      from: rangeStart.toISOString().slice(0, 10),
      to: nowIso.slice(0, 10),
    },
    currency: workspace.currency,
    monthlyTarget: workspace.monthly_target,
    summary: {
      wonValue,
      lostValue,
      wonCount: wonDeals.length,
      lostCount: lostDeals.length,
      closedCount: closedDeals.length,
      winRate: closedDeals.length > 0 ? round2((wonDeals.length / closedDeals.length) * 100) : 0,
      avgDealSize,
      avgCycleDays,
      pipelineValue,
      weightedPipeline,
      openDeals: openDeals.length,
      newContacts: newContacts.length,
    },
    revenueSeries,
    pipelineByStage,
    leadSources,
    ownerPerformance,
    industryBreakdown,
    lossReasons,
    topOpenDeals,
    generatedAt: nowIso,
  });
});
