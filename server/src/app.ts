import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { attachUser, requireAuth } from './auth.js';
import { setDatabase } from './db.js';
import { HttpError, nowIso } from './util.js';
import { activitiesRouter } from './routes/activities.js';
import { authRouter } from './routes/auth.js';
import { companiesRouter } from './routes/companies.js';
import { contactsRouter } from './routes/contacts.js';
import { dashboardRouter } from './routes/dashboard.js';
import { dealsRouter } from './routes/deals.js';
import { exportRouter } from './routes/export.js';
import { reportsRouter } from './routes/reports.js';
import { searchRouter } from './routes/search.js';
import { tasksRouter } from './routes/tasks.js';
import { teamRouter } from './routes/team.js';
import { workspaceRouter } from './routes/workspace.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function allowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const host = req.get('host');
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  for (const value of (process.env.APP_ORIGIN ?? '').split(',')) {
    const origin = value.trim().replace(/\/+$/, '');
    if (origin) allowed.add(origin);
  }
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
  }
  return allowed;
}

export function createApp(db: DatabaseSync): express.Express {
  setDatabase(db);

  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // ---- API -----------------------------------------------------------------
  app.use('/api', attachUser);

  // Basic same-origin protection for state-changing requests.
  app.use('/api', (req, res, next) => {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) return next();
    const origin = req.get('origin');
    if (origin && !allowedOrigins(req).has(origin)) {
      res.status(403).json({ error: 'Request origin is not allowed.' });
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: nowIso() });
  });

  app.use('/api/auth', authRouter);

  // Everything below this line requires a signed-in user.
  app.use('/api', requireAuth);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/contacts', contactsRouter);
  app.use('/api/companies', companiesRouter);
  app.use('/api/deals', dealsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/activities', activitiesRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/team', teamRouter);
  app.use('/api/workspace', workspaceRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/export', exportRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // ---- Static SPA (production build) ---------------------------------------
  const serverDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const clientDist = path.resolve(serverDir, '..', 'client', 'dist');
  const indexFile = path.join(clientDist, 'index.html');

  if (existsSync(indexFile)) {
    app.use(
      express.static(clientDist, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
  }

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api')) return next();
    if (existsSync(indexFile)) {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexFile);
      return;
    }
    res
      .status(503)
      .type('text/plain')
      .send('Lumen CRM API is running. Run "npm run build" from the crm/ folder to build and serve the web app.');
  });

  // ---- Error handling -------------------------------------------------------
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, ...(err.fields ? { fields: err.fields } : {}) });
      return;
    }
    const candidate = err as { status?: number; type?: string; message?: string; code?: string };
    if (candidate?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'The request body is not valid JSON.' });
      return;
    }
    if (candidate?.type === 'entity.too.large') {
      res.status(413).json({ error: 'The request body is too large.' });
      return;
    }
    const status = typeof candidate?.status === 'number' ? candidate.status : 500;
    if (status >= 500) {
      console.error('[lumen-crm] Unhandled error:', err);
    }
    res.status(status).json({
      error: status >= 500 ? 'Something went wrong on our end. Please try again.' : candidate?.message ?? 'Request failed.',
    });
  });

  return app;
}
