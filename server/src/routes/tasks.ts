import { Router } from 'express';
import type { SQLInputValue } from 'node:sqlite';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { assertContactExists, assertDealExists, assertUserExists, normalizeRef } from '../references.js';
import { HttpError, isValidIsoDate, likePattern, newId, nowIso, parseBody, str } from '../util.js';
import { taskPrioritySchema, taskStatusSchema } from '../validation.js';

export const tasksRouter = Router();

export const TASK_SELECT = `
  SELECT t.id, t.title, t.notes, t.due_date, t.priority, t.status, t.contact_id, t.deal_id, t.assignee_id,
         t.created_at, t.completed_at,
         COALESCE(ct.first_name || ' ' || ct.last_name, '') AS contact_name,
         COALESCE(co.name, '') AS company_name,
         COALESCE(d.title, '') AS deal_name,
         COALESCE(u.name, '') AS assignee_name,
         COALESCE(u.avatar_color, 'emerald') AS assignee_color
    FROM tasks t
    LEFT JOIN contacts ct ON ct.id = t.contact_id
    LEFT JOIN companies co ON co.id = ct.company_id
    LEFT JOIN deals d ON d.id = t.deal_id
    LEFT JOIN users u ON u.id = t.assignee_id
`;

function getTaskRow(id: string) {
  return get<Record<string, unknown>>(`${TASK_SELECT} WHERE t.id = ?`, id);
}

tasksRouter.get('/', (req, res) => {
  const status = str(req.query.status);
  const assignee = str(req.query.assignee_id);
  const priority = str(req.query.priority);
  const contact = str(req.query.contact_id);
  const deal = str(req.query.deal_id);
  const q = str(req.query.q);
  const sort = str(req.query.sort, 'due');

  const where: string[] = [];
  const params: SQLInputValue[] = [];
  if (status === 'open' || status === 'done') {
    where.push('t.status = ?');
    params.push(status);
  } else if (status !== 'all') {
    where.push("t.status = 'open'");
  }
  if (assignee) {
    where.push('t.assignee_id = ?');
    params.push(assignee);
  }
  if (priority) {
    where.push('t.priority = ?');
    params.push(priority);
  }
  if (contact) {
    where.push('t.contact_id = ?');
    params.push(contact);
  }
  if (deal) {
    where.push('t.deal_id = ?');
    params.push(deal);
  }
  if (q) {
    const pattern = likePattern(q);
    where.push(`(t.title LIKE ? ESCAPE '\\' OR t.notes LIKE ? ESCAPE '\\' OR COALESCE(d.title, '') LIKE ? ESCAPE '\\')`);
    params.push(pattern, pattern, pattern);
  }
  const orderBy: Record<string, string> = {
    due: "t.due_date IS NULL, t.due_date ASC, CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END",
    created: 't.created_at DESC',
    priority: "CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, t.due_date IS NULL, t.due_date ASC",
  };
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = all<Record<string, unknown>>(`${TASK_SELECT} ${whereSql} ORDER BY ${orderBy[sort] ?? orderBy.due}`, ...params);
  res.json({ items, total: items.length });
});

tasksRouter.get('/:id', (req, res) => {
  const task = getTaskRow(req.params.id);
  if (!task) throw new HttpError(404, 'Task not found.');
  res.json({ task });
});

const dueDateField = z
  .string()
  .trim()
  .refine((value) => isValidIsoDate(value), 'Enter a valid due date.')
  .nullable();

const taskFields = {
  title: z.string().trim().min(1, 'Task title is required.').max(200, 'Task title is too long.'),
  notes: z.string().trim().max(5000, 'Notes are too long.'),
  due_date: dueDateField,
  priority: taskPrioritySchema,
  status: taskStatusSchema,
  contact_id: z.string().trim().nullable(),
  deal_id: z.string().trim().nullable(),
  assignee_id: z.string().trim().nullable(),
};

const taskCreateSchema = z.object({
  title: taskFields.title,
  notes: taskFields.notes.optional().default(''),
  due_date: taskFields.due_date.optional().default(null),
  priority: taskFields.priority.optional().default('medium'),
  status: taskFields.status.optional().default('open'),
  contact_id: taskFields.contact_id.optional().default(null),
  deal_id: taskFields.deal_id.optional().default(null),
  assignee_id: taskFields.assignee_id.optional().default(null),
});

const taskUpdateSchema = z.object(taskFields).partial();

function dealContact(dealId: string | null): string | null {
  if (!dealId) return null;
  return get<{ contact_id: string | null }>('SELECT contact_id FROM deals WHERE id = ?', dealId)?.contact_id ?? null;
}

tasksRouter.post('/', (req, res) => {
  const body = parseBody(taskCreateSchema, req.body);
  const assigneeId = normalizeRef(body.assignee_id) ?? req.user!.id;
  const dealId = normalizeRef(body.deal_id);
  let contactId = normalizeRef(body.contact_id);
  if (dealId) {
    assertDealExists(dealId);
    if (!contactId) contactId = dealContact(dealId);
  }
  assertContactExists(contactId);
  assertUserExists(assigneeId, 'assignee_id');
  const id = newId('tsk');
  const now = nowIso();
  run(
    `INSERT INTO tasks (id, title, notes, due_date, priority, status, contact_id, deal_id, assignee_id, created_at, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    body.title,
    body.notes,
    body.due_date,
    body.priority,
    body.status,
    contactId,
    dealId,
    assigneeId,
    now,
    body.status === 'done' ? now : null,
  );
  res.status(201).json({ task: getTaskRow(id) });
});

tasksRouter.patch('/:id', (req, res) => {
  const existing = getTaskRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Task not found.');
  const body = parseBody(taskUpdateSchema, req.body);

  const status = body.status ?? (existing.status as string);
  const dealId = body.deal_id !== undefined ? normalizeRef(body.deal_id) : (existing.deal_id as string | null);
  let contactId = body.contact_id !== undefined ? normalizeRef(body.contact_id) : (existing.contact_id as string | null);
  if (dealId && (dealId !== existing.deal_id || body.deal_id !== undefined)) assertDealExists(dealId);
  if (contactId !== existing.contact_id || body.contact_id !== undefined) assertContactExists(contactId);
  if (body.deal_id !== undefined && dealId && !body.contact_id) {
    const linked = dealContact(dealId);
    if (linked && !contactId) contactId = linked;
  }
  const assigneeId = body.assignee_id !== undefined ? normalizeRef(body.assignee_id) : (existing.assignee_id as string | null);
  if (assigneeId !== existing.assignee_id) assertUserExists(assigneeId, 'assignee_id');

  let completedAt = existing.completed_at as string | null;
  if (status === 'done' && existing.status !== 'done') completedAt = nowIso();
  if (status === 'open') completedAt = null;

  run(
    `UPDATE tasks SET title = ?, notes = ?, due_date = ?, priority = ?, status = ?, contact_id = ?, deal_id = ?, assignee_id = ?, completed_at = ?
      WHERE id = ?`,
    body.title ?? (existing.title as string),
    body.notes ?? (existing.notes as string),
    body.due_date !== undefined ? body.due_date : (existing.due_date as string | null),
    body.priority ?? (existing.priority as string),
    status,
    contactId,
    dealId,
    assigneeId,
    completedAt,
    req.params.id,
  );
  res.json({ task: getTaskRow(req.params.id) });
});

tasksRouter.delete('/:id', (req, res) => {
  const existing = getTaskRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Task not found.');
  run('DELETE FROM tasks WHERE id = ?', req.params.id);
  res.json({ ok: true });
});
