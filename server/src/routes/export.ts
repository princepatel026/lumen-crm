import { Router } from 'express';
import { all } from '../db.js';
import { HttpError, toCsv } from '../util.js';
import { CONTACT_SELECT } from './contacts.js';
import { DEAL_SELECT } from './deals.js';
import { TASK_SELECT } from './tasks.js';

export const exportRouter = Router();

type Row = Record<string, unknown>;

function sendCsv(res: import('express').Response, name: string, headers: string[], rows: unknown[][]): void {
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="lumen-${name}-${date}.csv"`);
  res.send(toCsv(headers, rows));
}

exportRouter.get('/:type', (req, res) => {
  const type = req.params.type;
  if (type === 'contacts') {
    const rows = all<Row>(`${CONTACT_SELECT} ORDER BY c.first_name COLLATE NOCASE ASC`);
    sendCsv(
      res,
      'contacts',
      ['Name', 'Email', 'Phone', 'Job Title', 'Company', 'Status', 'Source', 'Owner', 'Open Deals', 'Open Pipeline Value', 'Won Value', 'Created At', 'Notes'],
      rows.map((r) => [
        r.name, r.email, r.phone, r.title, r.company_name, r.status, r.source, r.owner_name,
        r.open_deals, r.open_value, r.won_value, r.created_at, r.notes,
      ]),
    );
    return;
  }
  if (type === 'companies') {
    const rows = all<Row>(`
      SELECT co.name, co.domain, co.industry, co.size, co.location, co.phone, co.notes, co.created_at,
             COALESCE(u.name, '') AS owner_name,
             (SELECT COUNT(*) FROM contacts c WHERE c.company_id = co.id) AS contact_count,
             (SELECT COUNT(*) FROM deals d WHERE d.company_id = co.id) AS deal_count,
             (SELECT COALESCE(SUM(d.value), 0) FROM deals d WHERE d.company_id = co.id AND d.stage NOT IN ('won', 'lost')) AS open_value,
             (SELECT COALESCE(SUM(d.value), 0) FROM deals d WHERE d.company_id = co.id AND d.stage = 'won') AS won_value
        FROM companies co LEFT JOIN users u ON u.id = co.owner_id
       ORDER BY co.name COLLATE NOCASE ASC
    `);
    sendCsv(
      res,
      'companies',
      ['Name', 'Website', 'Industry', 'Size', 'Location', 'Phone', 'Owner', 'Contacts', 'Deals', 'Open Pipeline Value', 'Won Value', 'Created At', 'Notes'],
      rows.map((r) => [
        r.name, r.domain, r.industry, r.size, r.location, r.phone, r.owner_name, r.contact_count,
        r.deal_count, r.open_value, r.won_value, r.created_at, r.notes,
      ]),
    );
    return;
  }
  if (type === 'deals') {
    const rows = all<Row>(`${DEAL_SELECT} ORDER BY d.updated_at DESC`);
    sendCsv(
      res,
      'deals',
      ['Deal', 'Company', 'Contact', 'Owner', 'Stage', 'Value', 'Probability %', 'Expected Close', 'Closed At', 'Lost Reason', 'Source', 'Created At', 'Notes'],
      rows.map((r) => [
        r.title, r.company_name, r.contact_name, r.owner_name, r.stage, r.value, r.probability,
        r.expected_close_date, r.closed_at, r.lost_reason, r.source, r.created_at, r.notes,
      ]),
    );
    return;
  }
  if (type === 'tasks') {
    const rows = all<Row>(`${TASK_SELECT} ORDER BY t.due_date IS NULL, t.due_date ASC`);
    sendCsv(
      res,
      'tasks',
      ['Task', 'Notes', 'Due Date', 'Priority', 'Status', 'Assignee', 'Contact', 'Deal', 'Created At', 'Completed At'],
      rows.map((r) => [
        r.title, r.notes, r.due_date, r.priority, r.status, r.assignee_name, r.contact_name,
        r.deal_name, r.created_at, r.completed_at,
      ]),
    );
    return;
  }
  throw new HttpError(404, 'Unknown export type. Use contacts, companies, deals, or tasks.');
});
