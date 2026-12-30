import { Router } from 'express';
import type { SQLInputValue } from 'node:sqlite';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { assertCompanyExists, assertContactExists, assertUserExists, normalizeRef } from '../references.js';
import { HttpError, isValidDateString, likePattern, newId, nowIso, parseBody, str } from '../util.js';
import { dealStageSchema } from '../validation.js';
import { STAGE_PROBABILITY, type DealStage } from '../types.js';

export const dealsRouter = Router();

export const DEAL_SELECT = `
  SELECT d.id, d.title, d.value, d.stage, d.probability, d.expected_close_date, d.closed_at, d.lost_reason,
         d.source, d.notes, d.company_id, d.contact_id, d.owner_id, d.created_at, d.updated_at,
         COALESCE(co.name, '') AS company_name,
         COALESCE(ct.first_name || ' ' || ct.last_name, '') AS contact_name,
         COALESCE(u.name, '') AS owner_name,
         COALESCE(u.avatar_color, 'emerald') AS owner_color
    FROM deals d
    LEFT JOIN companies co ON co.id = d.company_id
    LEFT JOIN contacts ct ON ct.id = d.contact_id
    LEFT JOIN users u ON u.id = d.owner_id
`;

function getDealRow(id: string) {
  return get<Record<string, unknown>>(`${DEAL_SELECT} WHERE d.id = ?`, id);
}

dealsRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  const stage = str(req.query.stage);
  const owner = str(req.query.owner_id);
  const company = str(req.query.company_id);
  const contact = str(req.query.contact_id);
  const source = str(req.query.source);
  const sort = str(req.query.sort, 'recent');

  const where: string[] = [];
  const params: SQLInputValue[] = [];
  if (q) {
    const pattern = likePattern(q);
    where.push(
      `(d.title LIKE ? ESCAPE '\\' OR COALESCE(co.name, '') LIKE ? ESCAPE '\\' OR COALESCE(ct.first_name || ' ' || ct.last_name, '') LIKE ? ESCAPE '\\')`,
    );
    params.push(pattern, pattern, pattern);
  }
  if (stage === 'open') {
    where.push("d.stage NOT IN ('won', 'lost')");
  } else if (stage === 'closed') {
    where.push("d.stage IN ('won', 'lost')");
  } else if (stage) {
    where.push('d.stage = ?');
    params.push(stage);
  }
  if (owner) {
    where.push('d.owner_id = ?');
    params.push(owner);
  }
  if (company) {
    where.push('d.company_id = ?');
    params.push(company);
  }
  if (contact) {
    where.push('d.contact_id = ?');
    params.push(contact);
  }
  if (source) {
    where.push('d.source = ?');
    params.push(source);
  }

  const orderBy: Record<string, string> = {
    recent: 'd.updated_at DESC',
    value: 'd.value DESC',
    close_date: 'd.expected_close_date IS NULL, d.expected_close_date ASC',
    created: 'd.created_at DESC',
    title: 'd.title COLLATE NOCASE ASC',
  };
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = all<Record<string, unknown>>(
    `${DEAL_SELECT} ${whereSql} ORDER BY ${orderBy[sort] ?? orderBy.recent}`,
    ...params,
  );
  res.json({ items, total: items.length });
});

dealsRouter.get('/:id', (req, res) => {
  const deal = getDealRow(req.params.id);
  if (!deal) throw new HttpError(404, 'Deal not found.');
  res.json({ deal });
});

const dateField = z
  .string()
  .trim()
  .refine((value) => isValidDateString(value), 'Enter a valid date.')
  .nullable();

const dealFields = {
  title: z.string().trim().min(1, 'Deal name is required.').max(160, 'Deal name is too long.'),
  value: z.coerce.number().finite('Deal value must be a number.').min(0, 'Deal value cannot be negative.').max(1_000_000_000_000, 'Deal value is too large.'),
  stage: dealStageSchema,
  probability: z.coerce.number().int('Probability must be a whole number.').min(0, 'Probability must be 0–100.').max(100, 'Probability must be 0–100.'),
  expected_close_date: dateField,
  lost_reason: z.string().trim().max(300, 'Lost reason is too long.'),
  source: z.string().trim().min(1, 'Source is required.').max(60, 'Source is too long.'),
  notes: z.string().trim().max(10_000, 'Notes are too long.'),
  company_id: z.string().trim().nullable(),
  contact_id: z.string().trim().nullable(),
  owner_id: z.string().trim().nullable(),
};

const dealCreateSchema = z.object({
  title: dealFields.title,
  value: dealFields.value,
  stage: dealFields.stage.optional().default('new'),
  probability: dealFields.probability.optional(),
  expected_close_date: dealFields.expected_close_date.optional().default(null),
  lost_reason: dealFields.lost_reason.optional().default(''),
  source: dealFields.source.optional().default('Inbound'),
  notes: dealFields.notes.optional().default(''),
  company_id: dealFields.company_id.optional().default(null),
  contact_id: dealFields.contact_id.optional().default(null),
  owner_id: dealFields.owner_id.optional().default(null),
});

const dealUpdateSchema = z.object(dealFields).partial();

function contactCompany(contactId: string | null): string | null {
  if (!contactId) return null;
  return get<{ company_id: string | null }>('SELECT company_id FROM contacts WHERE id = ?', contactId)?.company_id ?? null;
}

dealsRouter.post('/', (req, res) => {
  const body = parseBody(dealCreateSchema, req.body);
  let companyId = normalizeRef(body.company_id);
  const contactId = normalizeRef(body.contact_id);
  const ownerId = normalizeRef(body.owner_id) ?? req.user!.id;
  if (contactId) {
    assertContactExists(contactId);
    if (!companyId) companyId = contactCompany(contactId);
  }
  assertCompanyExists(companyId);
  assertUserExists(ownerId);

  const now = nowIso();
  const closed = body.stage === 'won' || body.stage === 'lost';
  const probability = body.probability ?? STAGE_PROBABILITY[body.stage];
  const expectedDate = body.expected_close_date ?? (closed ? now.slice(0, 10) : null);
  const id = newId('dl');
  run(
    `INSERT INTO deals (id, title, value, stage, probability, expected_close_date, closed_at, lost_reason, source, notes,
                        company_id, contact_id, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    body.title,
    body.value,
    body.stage,
    probability,
    expectedDate,
    closed ? now : null,
    body.stage === 'lost' ? body.lost_reason : '',
    body.source,
    body.notes,
    companyId,
    contactId,
    ownerId,
    now,
    now,
  );
  res.status(201).json({ deal: getDealRow(id) });
});

dealsRouter.patch('/:id', (req, res) => {
  const existing = getDealRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Deal not found.');
  const body = parseBody(dealUpdateSchema, req.body);

  const existingStage = existing.stage as DealStage;
  const stage = body.stage ?? existingStage;
  const stageChanged = body.stage !== undefined && body.stage !== existingStage;

  let contactId = body.contact_id !== undefined ? normalizeRef(body.contact_id) : (existing.contact_id as string | null);
  let companyId = body.company_id !== undefined ? normalizeRef(body.company_id) : (existing.company_id as string | null);
  if (body.contact_id !== undefined && body.contact_id !== existing.contact_id) {
    assertContactExists(contactId);
    const linkedCompany = contactCompany(contactId);
    if (linkedCompany) companyId = linkedCompany;
  }
  if (companyId && companyId !== existing.company_id) assertCompanyExists(companyId);
  else if (companyId && body.company_id !== undefined) assertCompanyExists(companyId);
  const ownerId = body.owner_id !== undefined ? normalizeRef(body.owner_id) : (existing.owner_id as string | null);
  if (ownerId !== existing.owner_id) assertUserExists(ownerId);

  const now = nowIso();
  const closed = stage === 'won' || stage === 'lost';
  let probability = body.probability ?? (existing.probability as number);
  let closedAt = existing.closed_at as string | null;
  if (stageChanged) {
    probability = body.probability ?? STAGE_PROBABILITY[stage];
  }
  if (closed) {
    if (stageChanged || !closedAt) closedAt = now;
  } else {
    closedAt = null;
  }

  let expectedDate = body.expected_close_date !== undefined ? body.expected_close_date : (existing.expected_close_date as string | null);
  if (closed && !expectedDate) expectedDate = closedAt!.slice(0, 10);
  let lostReason = body.lost_reason !== undefined ? body.lost_reason : (existing.lost_reason as string);
  if (stage !== 'lost') lostReason = '';

  run(
    `UPDATE deals SET title = ?, value = ?, stage = ?, probability = ?, expected_close_date = ?, closed_at = ?, lost_reason = ?,
            source = ?, notes = ?, company_id = ?, contact_id = ?, owner_id = ?, updated_at = ? WHERE id = ?`,
    body.title ?? (existing.title as string),
    body.value ?? (existing.value as number),
    stage,
    probability,
    expectedDate,
    closedAt,
    lostReason,
    body.source ?? (existing.source as string),
    body.notes ?? (existing.notes as string),
    companyId,
    contactId,
    ownerId,
    now,
    req.params.id,
  );
  res.json({ deal: getDealRow(req.params.id) });
});

dealsRouter.delete('/:id', (req, res) => {
  const existing = getDealRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Deal not found.');
  run('DELETE FROM deals WHERE id = ?', req.params.id);
  res.json({ ok: true });
});
