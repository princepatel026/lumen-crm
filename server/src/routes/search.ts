import { Router } from 'express';
import { all } from '../db.js';
import { likePattern, str } from '../util.js';
import { CONTACT_SELECT } from './contacts.js';
import { DEAL_SELECT } from './deals.js';
import { TASK_SELECT } from './tasks.js';

export const searchRouter = Router();

searchRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  if (q.length < 1) {
    res.json({ contacts: [], companies: [], deals: [], tasks: [] });
    return;
  }
  const pattern = likePattern(q);
  const contacts = all<Record<string, unknown>>(
    `${CONTACT_SELECT}
      WHERE c.first_name || ' ' || c.last_name LIKE ? ESCAPE '\\'
         OR c.email LIKE ? ESCAPE '\\'
         OR c.title LIKE ? ESCAPE '\\'
         OR COALESCE(co.name, '') LIKE ? ESCAPE '\\'
      ORDER BY c.first_name COLLATE NOCASE ASC LIMIT 5`,
    pattern,
    pattern,
    pattern,
    pattern,
  );
  const companies = all<Record<string, unknown>>(
    `SELECT co.id, co.name, co.industry, co.location, co.domain,
            (SELECT COUNT(*) FROM contacts c WHERE c.company_id = co.id) AS contact_count
       FROM companies co
      WHERE co.name LIKE ? ESCAPE '\\' OR co.industry LIKE ? ESCAPE '\\' OR co.domain LIKE ? ESCAPE '\\' OR co.location LIKE ? ESCAPE '\\'
      ORDER BY co.name COLLATE NOCASE ASC LIMIT 5`,
    pattern,
    pattern,
    pattern,
    pattern,
  );
  const deals = all<Record<string, unknown>>(
    `${DEAL_SELECT}
      WHERE d.title LIKE ? ESCAPE '\\' OR COALESCE(co.name, '') LIKE ? ESCAPE '\\' OR COALESCE(ct.first_name || ' ' || ct.last_name, '') LIKE ? ESCAPE '\\'
      ORDER BY d.updated_at DESC LIMIT 5`,
    pattern,
    pattern,
    pattern,
  );
  const tasks = all<Record<string, unknown>>(
    `${TASK_SELECT}
      WHERE t.title LIKE ? ESCAPE '\\' OR t.notes LIKE ? ESCAPE '\\'
      ORDER BY t.status ASC, t.due_date IS NULL, t.due_date ASC LIMIT 5`,
    pattern,
    pattern,
  );
  res.json({ contacts, companies, deals, tasks });
});
