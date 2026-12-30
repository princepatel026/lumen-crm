import { Router } from 'express';
import type { SQLInputValue } from 'node:sqlite';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { assertCompanyExists, assertUserExists, normalizeRef } from '../references.js';
import { HttpError, likePattern, newId, nowIso, parseBody, str } from '../util.js';

export const companiesRouter = Router();

const COMPANY_SELECT = `
  SELECT co.id, co.name, co.domain, co.industry, co.size, co.location, co.phone, co.notes, co.owner_id,
         co.created_at, co.updated_at,
         COALESCE(u.name, '') AS owner_name,
         COALESCE(u.avatar_color, 'emerald') AS owner_color,
         (SELECT COUNT(*) FROM contacts c WHERE c.company_id = co.id) AS contact_count,
         (SELECT COUNT(*) FROM deals d WHERE d.company_id = co.id) AS deal_count,
         (SELECT COALESCE(SUM(d.value), 0) FROM deals d WHERE d.company_id = co.id AND d.stage NOT IN ('won', 'lost')) AS open_value,
         (SELECT COALESCE(SUM(d.value), 0) FROM deals d WHERE d.company_id = co.id AND d.stage = 'won') AS won_value
    FROM companies co
    LEFT JOIN users u ON u.id = co.owner_id
`;

function getCompanyRow(id: string) {
  return get<Record<string, unknown>>(`${COMPANY_SELECT} WHERE co.id = ?`, id);
}

companiesRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  const industry = str(req.query.industry);
  const owner = str(req.query.owner_id);
  const sort = str(req.query.sort, 'recent');

  const where: string[] = [];
  const params: SQLInputValue[] = [];
  if (q) {
    const pattern = likePattern(q);
    where.push(
      `(co.name LIKE ? ESCAPE '\\' OR co.industry LIKE ? ESCAPE '\\' OR co.domain LIKE ? ESCAPE '\\' OR co.location LIKE ? ESCAPE '\\')`,
    );
    params.push(pattern, pattern, pattern, pattern);
  }
  if (industry) {
    where.push('co.industry = ?');
    params.push(industry);
  }
  if (owner) {
    where.push('co.owner_id = ?');
    params.push(owner);
  }
  const orderBy: Record<string, string> = {
    recent: 'co.created_at DESC',
    name: 'co.name COLLATE NOCASE ASC',
    value: 'open_value DESC, won_value DESC',
    contacts: 'contact_count DESC, co.name COLLATE NOCASE ASC',
  };
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const items = all<Record<string, unknown>>(
    `${COMPANY_SELECT} ${whereSql} ORDER BY ${orderBy[sort] ?? orderBy.recent}`,
    ...params,
  );
  res.json({ items, total: items.length });
});

companiesRouter.get('/:id', (req, res) => {
  const company = getCompanyRow(req.params.id);
  if (!company) throw new HttpError(404, 'Company not found.');
  res.json({ company });
});

const companyFields = {
  name: z.string().trim().min(1, 'Company name is required.').max(140, 'Company name is too long.'),
  domain: z.string().trim().max(200, 'Website is too long.'),
  industry: z.string().trim().max(80, 'Industry is too long.'),
  size: z.string().trim().max(40, 'Company size is too long.'),
  location: z.string().trim().max(120, 'Location is too long.'),
  phone: z.string().trim().max(40, 'Phone is too long.'),
  notes: z.string().trim().max(10_000, 'Notes are too long.'),
  owner_id: z.string().trim().nullable(),
};

const companyCreateSchema = z.object({
  name: companyFields.name,
  domain: companyFields.domain.optional().default(''),
  industry: companyFields.industry.optional().default(''),
  size: companyFields.size.optional().default(''),
  location: companyFields.location.optional().default(''),
  phone: companyFields.phone.optional().default(''),
  notes: companyFields.notes.optional().default(''),
  owner_id: companyFields.owner_id.optional().default(null),
});

const companyUpdateSchema = z.object(companyFields).partial();

/** Accepts "example.com" or "https://example.com" and stores a clean lower-case domain. */
function normalizeDomain(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

companiesRouter.post('/', (req, res) => {
  const body = parseBody(companyCreateSchema, req.body);
  const ownerId = normalizeRef(body.owner_id) ?? req.user!.id;
  assertUserExists(ownerId);
  const id = newId('cmp');
  const now = nowIso();
  run(
    `INSERT INTO companies (id, name, domain, industry, size, location, phone, notes, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    body.name,
    normalizeDomain(body.domain),
    body.industry,
    body.size,
    body.location,
    body.phone,
    body.notes,
    ownerId,
    now,
    now,
  );
  res.status(201).json({ company: getCompanyRow(id) });
});

companiesRouter.patch('/:id', (req, res) => {
  const existing = getCompanyRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Company not found.');
  const body = parseBody(companyUpdateSchema, req.body);
  const merged = {
    name: body.name ?? (existing.name as string),
    domain: normalizeDomain(body.domain ?? (existing.domain as string)),
    industry: body.industry ?? (existing.industry as string),
    size: body.size ?? (existing.size as string),
    location: body.location ?? (existing.location as string),
    phone: body.phone ?? (existing.phone as string),
    notes: body.notes ?? (existing.notes as string),
    owner_id: body.owner_id !== undefined ? normalizeRef(body.owner_id) : (existing.owner_id as string | null),
  };
  assertUserExists(merged.owner_id);
  run(
    `UPDATE companies SET name = ?, domain = ?, industry = ?, size = ?, location = ?, phone = ?, notes = ?, owner_id = ?, updated_at = ? WHERE id = ?`,
    merged.name,
    merged.domain,
    merged.industry,
    merged.size,
    merged.location,
    merged.phone,
    merged.notes,
    merged.owner_id,
    nowIso(),
    req.params.id,
  );
  res.json({ company: getCompanyRow(req.params.id) });
});

companiesRouter.delete('/:id', (req, res) => {
  const existing = getCompanyRow(req.params.id);
  if (!existing) throw new HttpError(404, 'Company not found.');
  assertCompanyExists(req.params.id);
  run('DELETE FROM companies WHERE id = ?', req.params.id);
  res.json({ ok: true });
});
