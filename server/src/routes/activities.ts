import { Router } from 'express';
import type { SQLInputValue } from 'node:sqlite';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { assertCompanyExists, assertContactExists, assertDealExists, normalizeRef } from '../references.js';
import { HttpError, intStr, isValidIsoDate, likePattern, newId, nowIso, parseBody, str } from '../util.js';
import { activityTypeSchema } from '../validation.js';

export const activitiesRouter = Router();

export const ACTIVITY_SELECT = `
  SELECT a.id, a.type, a.subject, a.notes, a.contact_id, a.company_id, a.deal_id, a.user_id, a.occurred_at, a.created_at,
         COALESCE(ct.first_name || ' ' || ct.last_name, '') AS contact_name,
         COALESCE(co.name, '') AS company_name,
         COALESCE(d.title, '') AS deal_name,
         COALESCE(u.name, '') AS user_name,
         COALESCE(u.avatar_color, 'emerald') AS user_color
    FROM activities a
    LEFT JOIN contacts ct ON ct.id = a.contact_id
    LEFT JOIN companies co ON co.id = a.company_id
    LEFT JOIN deals d ON d.id = a.deal_id
    LEFT JOIN users u ON u.id = a.user_id
`;

function getActivityRow(id: string) {
  return get<Record<string, unknown>>(`${ACTIVITY_SELECT} WHERE a.id = ?`, id);
}

activitiesRouter.get('/', (req, res) => {
  const type = str(req.query.type);
  const contact = str(req.query.contact_id);
  const company = str(req.query.company_id);
  const deal = str(req.query.deal_id);
  const user = str(req.query.user_id);
  const q = str(req.query.q);
  const limit = intStr(req.query.limit, 100, 1, 500);

  const where: string[] = [];
  const params: SQLInputValue[] = [];
  if (type) {
    const types = type.split(',').map((t) => t.trim()).filter(Boolean);
    if (types.length > 0) {
      where.push(`a.type IN (${types.map(() => '?').join(', ')})`);
      params.push(...types);
    }
  }
  if (contact) {
    where.push('a.contact_id = ?');
    params.push(contact);
  }
  if (company) {
    where.push('a.company_id = ?');
    params.push(company);
  }
  if (deal) {
    where.push('a.deal_id = ?');
    params.push(deal);
  }
  if (user) {
    where.push('a.user_id = ?');
    params.push(user);
  }
  if (q) {
    const pattern = likePattern(q);
    where.push(
      `(a.subject LIKE ? ESCAPE '\\' OR a.notes LIKE ? ESCAPE '\\' OR COALESCE(ct.first_name || ' ' || ct.last_name, '') LIKE ? ESCAPE '\\' OR COALESCE(co.name, '') LIKE ? ESCAPE '\\')`,
    );
    params.push(pattern, pattern, pattern, pattern);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = all<Record<string, unknown>>(
    `${ACTIVITY_SELECT} ${whereSql} ORDER BY a.occurred_at DESC LIMIT ?`,
    ...params,
    limit,
  );
  res.json({ items, total: items.length });
});

const activityFields = {
  type: activityTypeSchema,
  subject: z.string().trim().min(1, 'Subject is required.').max(200, 'Subject is too long.'),
  notes: z.string().trim().max(10_000, 'Notes are too long.'),
  occurred_at: z.string().trim().refine((value) => isValidIsoDate(value), 'Enter a valid date and time.'),
  contact_id: z.string().trim().nullable(),
  company_id: z.string().trim().nullable(),
  deal_id: z.string().trim().nullable(),
};

const activityCreateSchema = z.object({
  type: activityFields.type,
  subject: activityFields.subject,
  notes: activityFields.notes.optional().default(''),
  occurred_at: activityFields.occurred_at.optional(),
  contact_id: activityFields.contact_id.optional().default(null),
  company_id: activityFields.company_id.optional().default(null),
  deal_id: activityFields.deal_id.optional().default(null),
});

const activityUpdateSchema = z.object(activityFields).partial();

interface LinkedRefs {
  contactId: string | null;
  companyId: string | null;
  dealId: string | null;
}

/** Fills in contact/company from linked records so the timeline stays coherent. */
function resolveActivityLinks(
  input: { contactId: string | null; companyId: string | null; dealId: string | null },
  autoFill: boolean,
): LinkedRefs {
  let { contactId, companyId, dealId } = input;
  let dealCompany: string | null = null;
  let dealContact: string | null = null;
  if (dealId) {
    const deal = get<{ contact_id: string | null; company_id: string | null }>(
      'SELECT contact_id, company_id FROM deals WHERE id = ?',
      dealId,
    );
    if (!deal) throw new HttpError(422, 'Selected deal no longer exists.', { deal_id: 'Selected deal no longer exists.' });
    dealCompany = deal.company_id;
    dealContact = deal.contact_id;
    if (autoFill && !contactId) contactId = dealContact;
  }
  let contactCompany: string | null = null;
  if (contactId) {
    const contact = get<{ company_id: string | null }>('SELECT company_id FROM contacts WHERE id = ?', contactId);
    if (!contact) throw new HttpError(422, 'Selected contact no longer exists.', { contact_id: 'Selected contact no longer exists.' });
    contactCompany = contact.company_id;
  }
  if (autoFill && !companyId) companyId = contactCompany ?? dealCompany;
  if (companyId) assertCompanyExists(companyId);
  return { contactId, companyId, dealId };
}

activitiesRouter.post('/', (req, res) => {
  const body = parseBody(activityCreateSchema, req.body);
  const links = resolveActivityLinks(
    {
      contactId: normalizeRef(body.contact_id),
      companyId: normalizeRef(body.company_id),
      dealId: normalizeRef(body.deal_id),
    },
    true,
  );
  const id = newId('act');
  const occurredAt = body.occurred_at ? new Date(body.occurred_at).toISOString() : nowIso();
  run(
    `INSERT INTO activities (id, type, subject, notes, contact_id, company_id, deal_id, user_id, occurred_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    body.type,
    body.subject,
    body.notes,
    links.contactId,
    links.companyId,
    links.dealId,
    req.user!.id,
    occurredAt,
    nowIso(),
  );
  res.status(201).json({ activity: getActivityRow(id) });
});

activitiesRouter.patch('/:id', (req, res) => {
  const existing = getActivityRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Activity not found.');
  const body = parseBody(activityUpdateSchema, req.body);
  const linksChanged = body.contact_id !== undefined || body.company_id !== undefined || body.deal_id !== undefined;
  const links = resolveActivityLinks(
    {
      contactId: body.contact_id !== undefined ? normalizeRef(body.contact_id) : (existing.contact_id as string | null),
      companyId: body.company_id !== undefined ? normalizeRef(body.company_id) : (existing.company_id as string | null),
      dealId: body.deal_id !== undefined ? normalizeRef(body.deal_id) : (existing.deal_id as string | null),
    },
    linksChanged,
  );
  if (linksChanged && !links.companyId && existing.company_id && body.company_id === undefined) {
    links.companyId = existing.company_id as string;
  }
  const occurredAt = body.occurred_at ? new Date(body.occurred_at).toISOString() : (existing.occurred_at as string);
  run(
    `UPDATE activities SET type = ?, subject = ?, notes = ?, contact_id = ?, company_id = ?, deal_id = ?, occurred_at = ? WHERE id = ?`,
    body.type ?? (existing.type as string),
    body.subject ?? (existing.subject as string),
    body.notes ?? (existing.notes as string),
    links.contactId,
    links.companyId,
    links.dealId,
    occurredAt,
    req.params.id,
  );
  res.json({ activity: getActivityRow(req.params.id) });
});

activitiesRouter.delete('/:id', (req, res) => {
  const existing = getActivityRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Activity not found.');
  run('DELETE FROM activities WHERE id = ?', req.params.id);
  res.json({ ok: true });
});
