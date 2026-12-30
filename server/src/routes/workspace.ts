import { Router } from 'express';
import { z } from 'zod';
import { run } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { nowIso, parseBody } from '../util.js';
import { getWorkspace } from '../workspace.js';

export const workspaceRouter = Router();

workspaceRouter.get('/', requireAuth, (_req, res) => {
  res.json({ workspace: getWorkspace() });
});

const workspaceUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Workspace name is required.').max(100, 'Workspace name is too long.').optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, 'Use a three-letter currency code, e.g. USD.')
    .transform((value) => value.toUpperCase())
    .optional(),
  monthly_target: z.coerce
    .number()
    .finite('Monthly target must be a number.')
    .min(0, 'Monthly target cannot be negative.')
    .max(1_000_000_000_000, 'Monthly target is too large.')
    .optional(),
});

workspaceRouter.patch('/', requireRole('owner', 'admin'), (req, res) => {
  const current = getWorkspace();
  const body = parseBody(workspaceUpdateSchema, req.body);
  const name = body.name ?? current.name;
  const currency = body.currency ?? current.currency;
  const monthlyTarget = body.monthly_target ?? current.monthly_target;
  run('UPDATE workspace SET name = ?, currency = ?, monthly_target = ?, updated_at = ? WHERE id = 1', name, currency, monthlyTarget, nowIso());
  res.json({ workspace: getWorkspace() });
});
