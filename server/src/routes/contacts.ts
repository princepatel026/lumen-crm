import { Router } from 'express';
import type { SQLInputValue } from 'node:sqlite';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { assertCompanyExists, assertUserExists, normalizeRef } from '../references.js';
import { HttpError, likePattern, newId, nowIso, parseBody, str } from '../util.js';
import { contactStatusSchema, emailSchema } from '../validation.js';

export const contactsRouter = Router();

export const CONTACT_SELECT = `
  SELECT c.id, c.first_name, c.last_name, c.first_name || ' ' || c.last_name AS name,
         c.email, c.phone, c.title, c.company_id, c.owner_id, c.status, c.source, c.notes,
         c.created_at, c.updated_at,
         COALESCE(co.name, '') AS company_name,
         COALESCE(u.name, '') AS owner_name,
         COALESCE(u.avatar_color, 'emerald') AS owner_color,
         (SELECT COUNT(*) FROM deals d WHERE d.contact_id = c.id AND d.stage NOT IN ('won', 'lost')) AS open_deals,
         (SELECT COALESCE(SUM(d.value), 0) FROM deals d WHERE d.contact_id = c.id AND d.stage NOT IN ('won', 'lost')) AS open_value,
         (SELECT COALESCE(SUM(d.value), 0) FROM deals d WHERE d.contact_id = c.id AND d.stage = 'won') AS won_value,
         (SELECT MAX(a.occurred_at) FROM activities a WHERE a.contact_id = c.id) AS last_activity_at,
         (SELECT COUNT(*) FROM tasks t WHERE t.contact_id = c.id AND t.status = 'open') AS open_tasks
    FROM contacts c
    LEFT JOIN companies co ON co.id = c.company_id
    LEFT JOIN users u ON u.id = c.owner_id
`;

export function getContactRow(id: string) {
  return get<Record<string, unknown>>(`${CONTACT_SELECT} WHERE c.id = ?`, id);
}

contactsRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  const status = str(req.query.status);
  const owner = str(req.query.owner_id);
  const company = str(req.query.company_id);
  const source = str(req.query.source);
  const sort = str(req.query.sort, 'recent');

  const where: string[] = [];
  const params: SQLInputValue[] = [];
  if (q) {
    const pattern = likePattern(q);
    where.push(
      `(c.first_name || ' ' || c.last_name LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\' OR c.title LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\' OR COALESCE(co.name, '') LIKE ? ESCAPE '\\')`,
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (status) {
    where.push('c.status = ?');
    params.push(status);
  }
  if (owner) {
    where.push('c.owner_id = ?');
    params.push(owner);
  }
  if (company) {
    where.push('c.company_id = ?');
    params.push(company);
  }
  if (source) {
    where.push('c.source = ?');
    params.push(source);
  }

  const orderBy: Record<string, string> = {
    recent: 'c.created_at DESC',
    oldest: 'c.created_at ASC',
    name: 'c.first_name COLLATE NOCASE ASC, c.last_name COLLATE NOCASE ASC',
    company: "COALESCE(co.name, 'zzzz') COLLATE NOCASE ASC, c.first_name COLLATE NOCASE ASC",
    value: 'open_value DESC, won_value DESC',
    activity: 'COALESCE(last_activity_at, c.created_at) DESC',
  };
  const order = orderBy[sort] ?? orderBy.recent;
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = all<Record<string, unknown>>(`${CONTACT_SELECT} ${whereSql} ORDER BY ${order}`, ...params);
  res.json({ items, total: items.length });
});

contactsRouter.get('/:id', (req, res) => {
  const contact = getContactRow(req.params.id);
  if (!contact) throw new HttpError(404, 'Contact not found.');
  res.json({ contact });
});

const contactFields = {
  first_name: z.string().trim().min(1, 'First name is required.').max(80, 'First name is too long.'),
  last_name: z.string().trim().min(1, 'Last name is required.').max(80, 'Last name is too long.'),
  email: z.union([emailSchema, z.literal('')]),
  phone: z.string().trim().max(40, 'Phone is too long.'),
  title: z.string().trim().max(120, 'Job title is too long.'),
  company_id: z.string().trim().nullable(),
  owner_id: z.string().trim().nullable(),
  status: contactStatusSchema,
  source: z.string().trim().min(1, 'Source is required.').max(60, 'Source is too long.'),
  notes: z.string().trim().max(10_000, 'Notes are too long.'),
};

const contactCreateSchema = z.object({
  first_name: contactFields.first_name,
  last_name: contactFields.last_name,
  email: contactFields.email.optional().default(''),
  phone: contactFields.phone.optional().default(''),
  title: contactFields.title.optional().default(''),
  company_id: contactFields.company_id.optional().default(null),
  owner_id: contactFields.owner_id.optional().default(null),
  status: contactFields.status.optional().default('lead'),
  source: contactFields.source.optional().default('Website'),
  notes: contactFields.notes.optional().default(''),
});

const contactUpdateSchema = z.object(contactFields).partial();

contactsRouter.post('/', (req, res) => {
  const body = parseBody(contactCreateSchema, req.body);
  const companyId = normalizeRef(body.company_id);
  const ownerId = normalizeRef(body.owner_id) ?? req.user!.id;
  assertCompanyExists(companyId);
  assertUserExists(ownerId);
  const id = newId('ct');
  const now = nowIso();
  run(
    `INSERT INTO contacts (id, first_name, last_name, email, phone, title, company_id, owner_id, status, source, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    body.first_name,
    body.last_name,
    body.email,
    body.phone,
    body.title,
    companyId,
    ownerId,
    body.status,
    body.source,
    body.notes,
    now,
    now,
  );
  res.status(201).json({ contact: getContactRow(id) });
});

contactsRouter.patch('/:id', (req, res) => {
  const existing = getContactRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Contact not found.');
  const body = parseBody(contactUpdateSchema, req.body);
  const merged = {
    first_name: body.first_name ?? (existing.first_name as string),
    last_name: body.last_name ?? (existing.last_name as string),
    email: body.email ?? (existing.email as string),
    phone: body.phone ?? (existing.phone as string),
    title: body.title ?? (existing.title as string),
    company_id: body.company_id !== undefined ? normalizeRef(body.company_id) : (existing.company_id as string | null),
    owner_id: body.owner_id !== undefined ? normalizeRef(body.owner_id) : (existing.owner_id as string | null),
    status: body.status ?? (existing.status as string),
    source: body.source ?? (existing.source as string),
    notes: body.notes ?? (existing.notes as string),
  };
  assertCompanyExists(merged.company_id);
  assertUserExists(merged.owner_id);
  run(
    `UPDATE contacts SET first_name = ?, last_name = ?, email = ?, phone = ?, title = ?, company_id = ?, owner_id = ?,
            status = ?, source = ?, notes = ?, updated_at = ? WHERE id = ?`,
    merged.first_name,
    merged.last_name,
    merged.email,
    merged.phone,
    merged.title,
    merged.company_id,
    merged.owner_id,
    merged.status,
    merged.source,
    merged.notes,
    nowIso(),
    req.params.id,
  );
  res.json({ contact: getContactRow(req.params.id) });
});

contactsRouter.delete('/:id', (req, res) => {
  const existing = getContactRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Contact not found.');
  run('DELETE FROM contacts WHERE id = ?', req.params.id);
  res.json({ ok: true });
});
