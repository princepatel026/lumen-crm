# Lumen CRM

A complete, production-ready CRM web application for small sales teams: contacts, companies, a drag-and-drop deal pipeline, tasks, activity history, reports, CSV exports, team management and workspace settings — in one polished, responsive app.

Built as two npm workspaces:

| Workspace | Path | Stack |
| --- | --- | --- |
| Server (API + static hosting) | `server/` | Node.js 22+, Express 5, TypeScript, built-in `node:sqlite`, Zod |
| Client (web app) | `client/` | React 19, TypeScript, Vite 7, React Router 7, hand-written CSS, self-hosted fonts |

Everything ships in this repository: no external database, no external services, no API keys. The only requirement is **Node.js 22.13 or newer**.

---

## Feature highlights

- **Authentication** — email + password sign-in with scrypt password hashing, opaque session tokens stored hashed at rest in `HttpOnly`, `SameSite=Lax` cookies, login rate limiting, optional lock-out of self-service sign-up, profile + password management.
- **Dashboard** — headline KPIs (pipeline value, weighted pipeline, revenue won this month with trend, win rate, new contacts), revenue chart, pipeline-by-stage donut, tasks due, recent activity and top open deals.
- **Contacts** — searchable, filterable, sortable table; quick detail drawer showing company, deals, tasks and activity; create/edit modal with validation; CSV export.
- **Companies** — directory table with industry/owner filters, company drawer with related contacts, deals and activity, create/edit modal, CSV export.
- **Deals** — six-stage Kanban board (New, Qualified, Proposal, Negotiation, Won, Lost) with drag-and-drop stage changes, automatic close dates, win probability defaults and lost reasons; list view; weighted totals; stage-aware create buttons; deal drawer with company/contact links, tasks and activity; CSV export.
- **Tasks** — grouped task list (overdue, today, upcoming, completed), priority and assignee filters, inline complete/reopen, edit/delete, linking to contacts/companies/deals.
- **Activity** — unified timeline of calls, emails, meetings and notes with filtering by type and links to the related record.
- **Reports** — selectable reporting window (last 3, 6, 12 or 24 months) with closed-won revenue, win rate, average deal size, new contacts, revenue chart, lead sources, industry breakdown, owner performance and top deals; export the deals list as CSV.
- **Team & workspace** — manage workspace name, currency and defaults; invite (create) team members; owners can change roles, remove members and reassign their records.
- **Global search** — `Ctrl/Cmd + K` command palette for quick navigation and instant search across contacts, companies and deals.
- **UX details** — responsive layouts down to mobile (collapsible navigation), toasts, inline form errors, empty/loading/error states, custom 404 page, accessible overlays (Escape to close, focus handling), reduced-motion support.

---

## Quick start

Requirements: **Node.js >= 22.13.0** and npm.

```bash
cd crm
npm install
```

### Development

```bash
npm run dev
```

- Web app: <http://localhost:5173> (Vite dev server with HMR, proxies `/api` to the API)
- API: <http://localhost:4000>
- The SQLite database is created and seeded automatically on first start at `server/data/crm.db`.

### Production

```bash
npm run build
npm run start            # macOS / Linux
# PowerShell: $env:NODE_ENV='production'; $env:PORT='4000'; npm run start
```

Then open <http://localhost:4000>. The Express server serves the built SPA (`client/dist`) with SPA fallback routing, long-lived immutable caching for hashed assets and `no-cache` for `index.html`. The database is created and seeded automatically if empty.

### Demo accounts

All demo accounts use the password **`demo1234`**.

| Role | Email | Notes |
| --- | --- | --- |
| Owner | `maya@lumen.demo` | Full access, including team management |
| Admin | `jordan@lumen.demo` | Can add team members and edit workspace settings |
| Member | `priya@lumen.demo` | Day-to-day sales access |

The login screen also has a one-click **Enter demo** button for the owner account. New accounts can self-register from the login page unless `ALLOW_SIGNUP=false`.

To populate an empty database with the demo workspace, run `npm run seed`. To **reset an existing database** back to the demo data (this deletes all current records):

```bash
npm run seed -w server -- --force
```

---

## Scripts

Run from the `crm/` folder.

| Command | Description |
| --- | --- |
| `npm run dev` | Start API (`tsx watch`, port 4000) and Vite dev server (port 5173) together |
| `npm run build` | Type-check/build the client bundle and compile the server to `server/dist` |
| `npm run start` | Run the compiled production server (serves API + built client) |
| `npm run seed` | Seed the demo workspace into an empty database (use `npm run seed -w server -- --force` to wipe and reseed) |
| `npm test` | Run the backend test suite (Vitest + Supertest, in-memory SQLite) |
| `npm run typecheck` | TypeScript checks for both workspaces |

---

## Environment variables

All variables are optional — sensible defaults apply out of the box.

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | — | Set to `production` for deployments. Enables production behaviour (in production only same-host / `APP_ORIGIN` origins are accepted for state-changing requests). |
| `PORT` | `4000` | HTTP port for the API / production server. |
| `HOST` | `0.0.0.0` | Interface the server binds to. Use `127.0.0.1` when running behind a local reverse proxy. |
| `DATABASE_PATH` | `server/data/crm.db` | Path to the SQLite database file. |
| `APP_ORIGIN` | — | Comma-separated list of extra allowed origins for state-changing API requests (e.g. `https://crm.example.com`). Only needed when the browser origin differs from the request `Host` (such as certain reverse-proxy setups). |
| `COOKIE_SECURE` | `false` | Set to `true` when serving over HTTPS so the session cookie carries the `Secure` flag. |
| `TRUST_PROXY` | `false` | Set to `true` when behind one reverse proxy so Express trusts `X-Forwarded-*` headers. |
| `ALLOW_SIGNUP` | enabled | Set to `false` to disable self-service registration (`POST /api/auth/register`). |

The client needs no build-time environment variables; in development Vite proxies `/api` to `http://localhost:4000`.

---

## Project structure

```text
crm/
├── package.json                 # npm workspaces + top-level scripts
├── server/
│   ├── src/
│   │   ├── index.ts             # HTTP server entry (prod build: dist/index.js)
│   │   ├── app.ts               # Express app factory: security headers, API, SPA serving, errors
│   │   ├── auth.ts              # Password hashing, sessions, cookies, role middleware
│   │   ├── db.ts                # node:sqlite wrapper + transaction helpers
│   │   ├── schema.ts            # SQLite schema (tables, constraints, indexes)
│   │   ├── seed.ts / seed-cli.ts# Demo workspace + data seeding
│   │   ├── validation.ts        # Zod request schemas
│   │   └── routes/              # auth, dashboard, contacts, companies, deals, tasks,
│   │                            # activities, reports, team, workspace, search, export
│   ├── test/                    # Vitest integration tests (auth.test.ts, crm.test.ts)
│   └── data/                    # Local SQLite database (created at runtime, git-ignored)
└── client/
    ├── src/
    │   ├── App.tsx              # Routes
    │   ├── pages/               # Login, Dashboard, Contacts, Companies, Deals, Tasks,
    │   │                        # Activity, Reports, Settings
    │   ├── components/          # ui/ primitives, layout/, modals/, drawers/, charts/, forms/
    │   ├── context/             # Auth + currency context
    │   ├── hooks/               # useApi and small helpers
    │   ├── lib/                 # fetch wrapper, formatting, constants
    │   └── styles*.css          # Hand-written design system (no CSS framework)
    └── dist/                    # Production build output (git-ignored)
```

### How the app is wired

- **Workspace model:** all data belongs to a single workspace. Team members share visibility of the workspace's records; records carry an owner used for filtering and reports.
- **Sessions:** the browser holds an opaque random token in the `lumen_session` cookie; only its SHA-256 hash is stored in the `sessions` table (7-day lifetime).
- **URL-driven state:** drawers and modals are driven by query parameters (`?open=<id>`, `?new=1`, etc.), so views are shareable and the browser Back button closes overlays naturally.
- **Deals:** changing a deal's stage sets its default win probability (New 10%, Qualified 35%, Proposal 60%, Negotiation 80%, Won 100%, Lost 0%), stamps `closed_at` when Won/Lost and clears it when reopened.
- **Activities:** logging a call/email/meeting/note from a contact, company or deal automatically links it to that record (and fills in related company/contact links where possible).
- **CSV exports:** `GET /api/export/:type` supports `contacts`, `companies`, `deals` and `tasks`. Each type exports the full list of that record type (e.g. `/api/export/contacts`, `/api/export/deals`) as a downloadable CSV file; the Export CSV buttons on the Contacts, Companies, Deals and Tasks pages and the Reports export use these endpoints.

---

## API overview

All endpoints are JSON and live under `/api`. Except for `/api/health` and `/api/auth/*` (login/register/logout), every endpoint requires a valid session cookie. Mutating requests (`POST`/`PUT`/`PATCH`/`DELETE`) carrying an `Origin` header must come from an allowed origin.

| Area | Endpoints |
| --- | --- |
| Health | `GET /api/health` |
| Auth | `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/password` |
| Dashboard | `GET /api/dashboard` |
| Contacts | `GET /api/contacts` (`q`, `status`, `source`, `company_id`, `owner_id`, `sort`), `GET /api/contacts/:id`, `POST /api/contacts`, `PATCH /api/contacts/:id`, `DELETE /api/contacts/:id` |
| Companies | `GET /api/companies` (`q`, `industry`, `owner_id`, `sort`), `GET /api/companies/:id`, `POST /api/companies`, `PATCH /api/companies/:id`, `DELETE /api/companies/:id` |
| Deals | `GET /api/deals` (`q`, `stage`, `source`, `company_id`, `contact_id`, `owner_id`, `sort`), `GET /api/deals/:id`, `POST /api/deals`, `PATCH /api/deals/:id`, `DELETE /api/deals/:id` |
| Tasks | `GET /api/tasks` (`q`, `status`, `priority`, `assignee_id`, `contact_id`, `deal_id`, `sort`), `GET /api/tasks/:id`, `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id` |
| Activities | `GET /api/activities` (`q`, `type`, `contact_id`, `company_id`, `deal_id`, `user_id`, `limit`), `POST /api/activities`, `PATCH /api/activities/:id`, `DELETE /api/activities/:id` |
| Reports | `GET /api/reports?months=3\|6\|12\|24` |
| Team | `GET /api/team`, `POST /api/team` (owner/admin), `PATCH /api/team/:id` (owner), `DELETE /api/team/:id` (owner) |
| Workspace | `GET /api/workspace`, `PATCH /api/workspace` (owner/admin) |
| Search | `GET /api/search?q=...` |
| Export | `GET /api/export/:type` — CSV for `contacts`, `companies`, `deals`, `tasks` |

### Team rules

- The workspace owner cannot be removed, demoted or deleted, and you cannot delete your own account.
- Only owners can change roles or remove members; owners and admins can add members and edit workspace settings.
- Removing a team member reassigns their companies, contacts, deals, tasks and activities to the acting owner so no records are orphaned.

### Validation & errors

Request bodies and query parameters are validated with Zod. Errors use a consistent JSON shape:

```json
{ "error": "Human readable message", "fields": { "email": "Enter a valid email address." } }
```

`fields` is included when per-field validation messages are available. Unknown API routes return `404` JSON; the SPA returns `index.html` for non-API `GET` routes.

---

## Security notes

- Passwords are hashed with Node's built-in `crypto.scrypt` using a per-user random salt and compared in constant time.
- Session tokens are 256-bit random values; the database stores only their SHA-256 hash. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` when `COOKIE_SECURE=true`.
- Login attempts are rate-limited per email + IP pair.
- State-changing API requests are protected against cross-site requests by an origin check (same-host, plus `APP_ORIGIN`, plus the Vite dev origin outside production).
- Responses include a strict Content Security Policy, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` and a restrictive `Permissions-Policy`; `X-Powered-By` is disabled.
- Request bodies are limited to 1 MB; malformed JSON and oversized payloads return `400`/`413` JSON errors.
- SQL is always parameterised; multi-table writes run inside SQLite transactions.

For an internet-facing deployment: terminate TLS at your proxy or platform, set `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=true` (if behind a proxy) and `APP_ORIGIN` to your public origin, and consider `ALLOW_SIGNUP=false` if accounts should be provisioned only from the Settings → Team screen.

## Data & backups

All application data lives in a single SQLite file (`server/data/crm.db` by default, or `DATABASE_PATH`). Back up by copying that file while the server is stopped (or use `sqlite3 crm.db ".backup backup.db"`). Writes use WAL-friendly synchronous mode and foreign keys are enforced.

## Testing

```bash
npm test          # 29 integration tests (auth + CRM flows)
npm run typecheck
```

The test suite starts each test against a fresh in-memory SQLite database seeded with the demo workspace and exercises the HTTP API end to end with Supertest: authentication, session and CSRF-origin behaviour, whitespace-tolerant sign-in, profile/password changes, registration gating, CRUD + validation for every resource, auto-linking of activities, search, CSV exports, dashboard and report metrics, and team/role/permission rules including record reassignment on member removal.
