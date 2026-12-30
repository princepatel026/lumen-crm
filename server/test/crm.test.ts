import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, login, ADMIN, MEMBER, type Agent, type TestContext } from './helpers.js';

let ctx: TestContext;
let agent: Agent;
let mayaId: string;

beforeEach(async () => {
  ctx = createTestContext();
  const session = await login(ctx.app);
  agent = session.agent;
  mayaId = String(session.user.id);
});

afterEach(() => {
  ctx.cleanup();
});

async function createCompany(name = 'Acme Robotics') {
  const res = await agent.post('/api/companies').send({ name, industry: 'Manufacturing' });
  expect(res.status).toBe(201);
  return res.body.company as Record<string, any>;
}

async function createContact(overrides: Record<string, unknown> = {}) {
  const res = await agent
    .post('/api/contacts')
    .send({ first_name: 'Ada', last_name: 'Lovelace', email: 'ada@acme.example', ...overrides });
  expect(res.status).toBe(201);
  return res.body.contact as Record<string, any>;
}

async function createDeal(overrides: Record<string, unknown> = {}) {
  const res = await agent.post('/api/deals').send({ title: 'Analytics rollout', value: 25000, ...overrides });
  expect(res.status).toBe(201);
  return res.body.deal as Record<string, any>;
}

describe('contacts', () => {
  it('lists, filters and searches seeded contacts', async () => {
    const all = await agent.get('/api/contacts');
    expect(all.status).toBe(200);
    expect(all.body.total).toBeGreaterThan(10);
    expect(all.body.items.length).toBe(all.body.total);

    const customers = await agent.get('/api/contacts?status=customer');
    expect(customers.body.items.length).toBeGreaterThan(0);
    expect(customers.body.items.every((c: any) => c.status === 'customer')).toBe(true);

    const search = await agent.get('/api/contacts?q=Elena');
    expect(search.body.items.some((c: any) => c.first_name === 'Elena')).toBe(true);

    const sorted = await agent.get('/api/contacts?sort=name');
    const names = sorted.body.items.map((c: any) => c.name);
    expect(names).toEqual([...names].sort((a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
  });

  it('creates, reads, updates and deletes a contact', async () => {
    const company = await createCompany();
    const invalid = await agent.post('/api/contacts').send({ first_name: '', last_name: '', email: 'nope' });
    expect(invalid.status).toBe(422);
    expect(invalid.body.fields).toHaveProperty('first_name');
    expect(invalid.body.fields).toHaveProperty('last_name');
    expect(invalid.body.fields).toHaveProperty('email');

    const contact = await createContact({ company_id: company.id, status: 'qualified', source: 'Event' });
    expect(contact.owner_id).toBe(mayaId);
    expect(contact.company_name).toBe('Acme Robotics');
    expect(contact.status).toBe('qualified');

    const fetched = await agent.get(`/api/contacts/${contact.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.contact.email).toBe('ada@acme.example');

    const patched = await agent.patch(`/api/contacts/${contact.id}`).send({ status: 'customer', title: 'CTO' });
    expect(patched.status).toBe(200);
    expect(patched.body.contact.status).toBe('customer');
    expect(patched.body.contact.title).toBe('CTO');
    expect(patched.body.contact.first_name).toBe('Ada');

    const badRef = await agent.patch(`/api/contacts/${contact.id}`).send({ company_id: 'cmp_missing' });
    expect(badRef.status).toBe(422);

    const removed = await agent.delete(`/api/contacts/${contact.id}`);
    expect(removed.status).toBe(200);
    expect((await agent.get(`/api/contacts/${contact.id}`)).status).toBe(404);
    expect((await agent.delete(`/api/contacts/${contact.id}`)).status).toBe(404);
  });
});

describe('companies', () => {
  it('normalises the website domain and supports updates', async () => {
    const res = await agent.post('/api/companies').send({
      name: 'Northstar Labs',
      domain: 'https://www.Northstar.example/',
      industry: 'Software',
      location: 'Austin, TX',
    });
    expect(res.status).toBe(201);
    const company = res.body.company;
    expect(company.domain).toBe('northstar.example');
    expect(company.owner_id).toBe(mayaId);

    const patched = await agent.patch(`/api/companies/${company.id}`).send({ size: '51-200', domain: 'northstar.io' });
    expect(patched.status).toBe(200);
    expect(patched.body.company.size).toBe('51-200');
    expect(patched.body.company.domain).toBe('northstar.io');

    const list = await agent.get('/api/companies?q=northstar');
    expect(list.body.items.some((c: any) => c.id === company.id)).toBe(true);

    expect((await agent.delete(`/api/companies/${company.id}`)).status).toBe(200);
    expect((await agent.get(`/api/companies/${company.id}`)).status).toBe(404);
  });

  it('returns 422 with field errors when the name is missing', async () => {
    const res = await agent.post('/api/companies').send({ industry: 'Software' });
    expect(res.status).toBe(422);
    expect(res.body.fields).toHaveProperty('name');
  });
});

describe('deals', () => {
  it('creates a deal from a contact and derives the company', async () => {
    const company = await createCompany();
    const contact = await createContact({ company_id: company.id });

    const deal = await createDeal({ contact_id: contact.id, stage: 'qualified', company_id: null, value: '42000' });
    expect(deal.company_id).toBe(company.id);
    expect(deal.contact_id).toBe(contact.id);
    expect(deal.value).toBe(42000);
    expect(deal.stage).toBe('qualified');
    expect(deal.probability).toBe(35);
    expect(deal.owner_id).toBe(mayaId);
    expect(deal.company_name).toBe('Acme Robotics');
  });

  it('auto-calculates probability and closed_at as the stage changes', async () => {
    const deal = await createDeal();
    expect(deal.stage).toBe('new');
    expect(deal.probability).toBe(10);
    expect(deal.closed_at).toBeNull();

    const proposal = await agent.patch(`/api/deals/${deal.id}`).send({ stage: 'proposal' });
    expect(proposal.body.deal.probability).toBe(60);
    expect(proposal.body.deal.closed_at).toBeNull();

    const won = await agent.patch(`/api/deals/${deal.id}`).send({ stage: 'won' });
    expect(won.body.deal.probability).toBe(100);
    expect(won.body.deal.closed_at).toBeTruthy();
    expect(won.body.deal.expected_close_date).toBeTruthy();

    const reopened = await agent.patch(`/api/deals/${deal.id}`).send({ stage: 'negotiation' });
    expect(reopened.body.deal.probability).toBe(80);
    expect(reopened.body.deal.closed_at).toBeNull();

    const lost = await agent.patch(`/api/deals/${deal.id}`).send({ stage: 'lost', lost_reason: 'Budget freeze' });
    expect(lost.body.deal.probability).toBe(0);
    expect(lost.body.deal.lost_reason).toBe('Budget freeze');
    expect(lost.body.deal.closed_at).toBeTruthy();

    const moved = await agent.patch(`/api/deals/${deal.id}`).send({ stage: 'qualified' });
    expect(moved.body.deal.lost_reason).toBe('');
    expect(moved.body.deal.closed_at).toBeNull();
  });

  it('validates deal input and filters by stage and sort order', async () => {
    const negative = await agent.post('/api/deals').send({ title: 'Bad', value: -5 });
    expect(negative.status).toBe(422);
    expect(negative.body.fields).toHaveProperty('value');

    const noTitle = await agent.post('/api/deals').send({ value: 100 });
    expect(noTitle.status).toBe(422);

    const open = await agent.get('/api/deals?stage=open');
    expect(open.body.items.length).toBeGreaterThan(0);
    expect(open.body.items.every((d: any) => d.stage !== 'won' && d.stage !== 'lost')).toBe(true);

    const closed = await agent.get('/api/deals?stage=closed');
    expect(closed.body.items.length).toBeGreaterThan(0);
    expect(closed.body.items.every((d: any) => d.stage === 'won' || d.stage === 'lost')).toBe(true);

    const byValue = await agent.get('/api/deals?sort=value');
    const values = byValue.body.items.map((d: any) => d.value);
    expect(values).toEqual([...values].sort((a: number, b: number) => b - a));

    const wonOnly = await agent.get('/api/deals?stage=won');
    expect(wonOnly.body.items.every((d: any) => d.stage === 'won')).toBe(true);
  });

  it('deletes a deal', async () => {
    const deal = await createDeal();
    expect((await agent.delete(`/api/deals/${deal.id}`)).status).toBe(200);
    expect((await agent.get(`/api/deals/${deal.id}`)).status).toBe(404);
  });
});

describe('tasks', () => {
  it('validates due dates and supports create, complete, reopen and delete', async () => {
    const badDate = await agent.post('/api/tasks').send({ title: 'Bad date', due_date: 'tomorrow' });
    expect(badDate.status).toBe(422);
    expect(badDate.body.fields).toHaveProperty('due_date');

    const noTitle = await agent.post('/api/tasks').send({ due_date: null });
    expect(noTitle.status).toBe(422);

    const created = await agent.post('/api/tasks').send({
      title: 'Send pricing sheet',
      due_date: '2026-06-01T09:00:00.000Z',
      priority: 'high',
    });
    expect(created.status).toBe(201);
    const task = created.body.task;
    expect(task.status).toBe('open');
    expect(task.assignee_id).toBe(mayaId);
    expect(task.completed_at).toBeNull();

    const done = await agent.patch(`/api/tasks/${task.id}`).send({ status: 'done' });
    expect(done.status).toBe(200);
    expect(done.body.task.status).toBe('done');
    expect(done.body.task.completed_at).toBeTruthy();

    const reopened = await agent.patch(`/api/tasks/${task.id}`).send({ status: 'open' });
    expect(reopened.body.task.completed_at).toBeNull();

    expect((await agent.delete(`/api/tasks/${task.id}`)).status).toBe(200);
    expect((await agent.get(`/api/tasks/${task.id}`)).status).toBe(404);
  });

  it('inherits the contact from a linked deal and filters by status', async () => {
    const company = await createCompany();
    const contact = await createContact({ company_id: company.id });
    const deal = await createDeal({ contact_id: contact.id });

    const created = await agent
      .post('/api/tasks')
      .send({ title: 'Follow up on proposal', deal_id: deal.id, due_date: null, priority: 'low' });
    expect(created.status).toBe(201);
    expect(created.body.task.contact_id).toBe(contact.id);
    expect(created.body.task.deal_name).toBe('Analytics rollout');

    const doneTask = await agent.post('/api/tasks').send({ title: 'Done thing', due_date: null });
    await agent.patch(`/api/tasks/${doneTask.body.task.id}`).send({ status: 'done' });

    const open = await agent.get('/api/tasks');
    expect(open.body.items.every((t: any) => t.status === 'open')).toBe(true);
    expect(open.body.items.some((t: any) => t.id === created.body.task.id)).toBe(true);

    const done = await agent.get('/api/tasks?status=done');
    expect(done.body.items.every((t: any) => t.status === 'done')).toBe(true);

    const all = await agent.get('/api/tasks?status=all');
    expect(all.body.total).toBe(open.body.total + done.body.total);

    const forDeal = await agent.get(`/api/tasks?status=all&deal_id=${deal.id}`);
    expect(forDeal.body.items.length).toBe(1);
  });
});

describe('activities', () => {
  it('auto-links contact and company and filters by type, contact and limit', async () => {
    const company = await createCompany();
    const contact = await createContact({ company_id: company.id });
    const deal = await createDeal({ contact_id: contact.id });

    const fromDeal = await agent.post('/api/activities').send({ type: 'call', subject: 'Discovery call', deal_id: deal.id });
    expect(fromDeal.status).toBe(201);
    expect(fromDeal.body.activity.contact_id).toBe(contact.id);
    expect(fromDeal.body.activity.company_id).toBe(company.id);
    expect(fromDeal.body.activity.user_id).toBe(mayaId);

    const note = await agent.post('/api/activities').send({ type: 'note', subject: 'Internal note', notes: 'Pricing concern' });
    expect(note.status).toBe(201);
    expect(note.body.activity.occurred_at).toBeTruthy();

    const calls = await agent.get('/api/activities?type=call,meeting');
    expect(calls.body.items.length).toBeGreaterThan(0);
    expect(calls.body.items.every((a: any) => a.type === 'call' || a.type === 'meeting')).toBe(true);

    const forContact = await agent.get(`/api/activities?contact_id=${contact.id}`);
    expect(forContact.body.items.map((a: any) => a.id)).toContain(fromDeal.body.activity.id);

    const limited = await agent.get('/api/activities?limit=2');
    expect(limited.body.items.length).toBe(2);

    const patched = await agent.patch(`/api/activities/${note.body.activity.id}`).send({ subject: 'Updated note' });
    expect(patched.status).toBe(200);
    expect(patched.body.activity.subject).toBe('Updated note');

    expect((await agent.delete(`/api/activities/${note.body.activity.id}`)).status).toBe(200);
    expect((await agent.delete(`/api/activities/${note.body.activity.id}`)).status).toBe(404);
  });

  it('rejects invalid activity types', async () => {
    const res = await agent.post('/api/activities').send({ type: 'carrier-pigeon', subject: 'Hello' });
    expect(res.status).toBe(422);
    expect(res.body.fields).toHaveProperty('type');
  });
});

describe('search and export', () => {
  it('searches across contacts, companies, deals and tasks', async () => {
    const empty = await agent.get('/api/search?q=');
    expect(empty.body).toEqual({ contacts: [], companies: [], deals: [], tasks: [] });

    const results = await agent.get('/api/search?q=Halcyon');
    expect(results.status).toBe(200);
    expect(results.body.companies.length).toBeGreaterThan(0);
    expect(results.body.contacts.length).toBeGreaterThan(0);
    expect(results.body.deals.length).toBeGreaterThan(0);

    const deal = await createDeal({ title: 'Zephyr migration', value: 9000 });
    const task = await agent.post('/api/tasks').send({ title: 'Zephyr kickoff', due_date: null });
    const zephyr = await agent.get('/api/search?q=zephyr');
    expect(zephyr.body.deals.some((d: any) => d.id === deal.id)).toBe(true);
    expect(zephyr.body.tasks.some((t: any) => t.id === task.body.task.id)).toBe(true);
  });

  it('exports CSV files for every dataset', async () => {
    for (const [type, header] of [
      ['contacts', 'Name,Email'],
      ['companies', 'Name,Website'],
      ['deals', 'Deal,Company'],
      ['tasks', 'Task,Notes,Due Date,Priority,Status'],
    ] as const) {
      const res = await agent.get(`/api/export/${type}`);
      expect(res.status, type).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-disposition']).toMatch(new RegExp(`attachment; filename="lumen-${type}-`));
      expect(res.text.replace(/^\uFEFF/, '').split('\r\n')[0]).toContain(header);
      expect(res.text.split('\r\n').length).toBeGreaterThan(2);
    }

    const unknown = await agent.get('/api/export/payroll');
    expect(unknown.status).toBe(404);
  });
});

describe('workspace and team', () => {
  it('lets owners update the workspace but blocks members', async () => {
    const updated = await agent
      .patch('/api/workspace')
      .send({ name: 'Lumen Labs EU', currency: 'eur', monthly_target: 150000 });
    expect(updated.status).toBe(200);
    expect(updated.body.workspace.name).toBe('Lumen Labs EU');
    expect(updated.body.workspace.currency).toBe('EUR');
    expect(updated.body.workspace.monthly_target).toBe(150000);

    const invalid = await agent.patch('/api/workspace').send({ currency: 'euros' });
    expect(invalid.status).toBe(422);

    const member = await login(ctx.app, MEMBER.email, MEMBER.password);
    const forbidden = await member.agent.patch('/api/workspace').send({ name: 'Hijacked' });
    expect(forbidden.status).toBe(403);
  });

  it('manages team members with role rules and reassigns records on removal', async () => {
    const listed = await agent.get('/api/team');
    expect(listed.status).toBe(200);
    expect(listed.body.items.length).toBe(3);
    expect(listed.body.items[0].role).toBe('owner');

    // Members and admins cannot manage the team.
    const member = await login(ctx.app, MEMBER.email, MEMBER.password);
    const memberCreate = await member.agent
      .post('/api/team')
      .send({ name: 'Blocked', email: 'blocked@lumen.demo', password: 'password123' });
    expect(memberCreate.status).toBe(403);

    const admin = await login(ctx.app, ADMIN.email, ADMIN.password);
    const adminCreate = await admin.agent
      .post('/api/team')
      .send({ name: 'Hired By Admin', email: 'hired@lumen.demo', password: 'password123', role: 'member' });
    expect(adminCreate.status).toBe(201);

    const duplicate = await agent
      .post('/api/team')
      .send({ name: 'Duplicate', email: 'hired@lumen.demo', password: 'password123' });
    expect(duplicate.status).toBe(409);

    const invalid = await agent.post('/api/team').send({ name: 'No Email', password: 'short' });
    expect(invalid.status).toBe(422);

    const memberId = adminCreate.body.member.id as string;
    const adminUpdate = await admin.agent.patch(`/api/team/${memberId}`).send({ role: 'admin' });
    expect(adminUpdate.status).toBe(403);

    const promoted = await agent.patch(`/api/team/${memberId}`).send({ role: 'admin', title: 'Team Lead' });
    expect(promoted.status).toBe(200);
    expect(promoted.body.member.role).toBe('admin');
    expect(promoted.body.member.title).toBe('Team Lead');

    const ownerTarget = listed.body.items[0].id as string;
    const changeOwner = await agent.patch(`/api/team/${ownerTarget}`).send({ role: 'admin' });
    expect(changeOwner.status).toBe(422);
    expect((await agent.delete(`/api/team/${ownerTarget}`)).status).toBe(422);
    expect((await agent.delete('/api/team/usr_maya')).status).toBe(422);

    // Records owned by the new teammate should move to the owner when they are removed.
    const ownedContact = await agent
      .post('/api/contacts')
      .send({ first_name: 'Owned', last_name: 'By Teammate', owner_id: memberId });
    expect(ownedContact.status).toBe(201);
    const ownedTask = await agent.post('/api/tasks').send({ title: 'Teammate task', due_date: null, assignee_id: memberId });

    const removed = await agent.delete(`/api/team/${memberId}`);
    expect(removed.status).toBe(200);
    expect(removed.body.reassigned_to).toBe(mayaId);

    const contactAfter = await agent.get(`/api/contacts/${ownedContact.body.contact.id}`);
    expect(contactAfter.body.contact.owner_id).toBe(mayaId);
    const taskAfter = await agent.get(`/api/tasks/${ownedTask.body.task.id}`);
    expect(taskAfter.body.task.assignee_id).toBe(mayaId);
    expect((await agent.get('/api/team')).body.items.length).toBe(3);
  });
});

describe('dashboard and reports', () => {
  it('returns dashboard metrics consistent with the seeded pipeline', async () => {
    const res = await agent.get('/api/dashboard');
    expect(res.status).toBe(200);
    const metrics = res.body.metrics;
    expect(metrics.pipelineValue).toBe(821000);
    expect(metrics.weightedPipeline).toBe(432550);
    expect(metrics.openDeals).toBe(16);
    expect(metrics.totalWon).toBe(749500);
    expect(metrics.wonThisMonth).toBe(84000);
    expect(metrics.wonLastMonth).toBe(78000);
    expect(metrics.winRate).toBe(69.57);
    expect(res.body.workspace.currency).toBeTruthy();
    expect(Array.isArray(res.body.pipelineByStage)).toBe(true);
    expect(res.body.pipelineByStage.length).toBe(4);
    expect(Array.isArray(res.body.tasksDue)).toBe(true);
    expect(Array.isArray(res.body.recentActivities)).toBe(true);
    expect(Array.isArray(res.body.topDeals)).toBe(true);
    expect(res.body.revenueSeries.length).toBe(8);

    const stageSum = res.body.pipelineByStage.reduce((sum: number, s: any) => sum + s.value, 0);
    expect(stageSum).toBe(metrics.pipelineValue);
  });

  it('keeps dashboard totals up to date after deal changes', async () => {
    const deal = await createDeal({ value: 50000, stage: 'proposal' });
    const after = await agent.get('/api/dashboard');
    expect(after.body.metrics.pipelineValue).toBe(821000 + 50000);
    expect(after.body.metrics.weightedPipeline).toBe(432550 + 50000 * 0.6);
    expect(after.body.metrics.openDeals).toBe(17);

    await agent.patch(`/api/deals/${deal.id}`).send({ stage: 'won' });
    const closed = await agent.get('/api/dashboard');
    expect(closed.body.metrics.pipelineValue).toBe(821000);
    expect(closed.body.metrics.openDeals).toBe(16);
  });

  it('returns a full report and honours the months range', async () => {
    const res = await agent.get('/api/reports?months=3');
    expect(res.status).toBe(200);
    const report = res.body;
    expect(report.range.months).toBe(3);
    expect(report.revenueSeries.length).toBe(3);
    expect(report.currency).toBeTruthy();
    expect(report.summary.wonValue).toBeGreaterThan(0);
    expect(report.summary.winRate).toBeGreaterThanOrEqual(0);
    expect(report.summary.winRate).toBeLessThanOrEqual(100);
    expect(report.pipelineByStage.length).toBeGreaterThan(0);
    expect(report.leadSources.length).toBeGreaterThan(0);
    expect(report.leadSources.reduce((sum: number, s: any) => sum + s.share, 0)).toBeCloseTo(100, 0);
    expect(report.ownerPerformance.length).toBe(3);
    expect(report.industryBreakdown.length).toBeGreaterThan(0);
    expect(report.topOpenDeals.length).toBeGreaterThan(0);
    expect(Array.isArray(report.lossReasons)).toBe(true);
    expect(report.generatedAt).toBeTruthy();

    const clampedHigh = await agent.get('/api/reports?months=99');
    expect(clampedHigh.body.range.months).toBe(24);
    expect(clampedHigh.body.revenueSeries.length).toBe(24);

    const clampedLow = await agent.get('/api/reports?months=0');
    expect(clampedLow.body.range.months).toBe(1);
  });
});
