import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { closeDatabase, createDatabase } from './db.js';
import { DEMO_EMAIL, DEMO_PASSWORD, seedIfEmpty } from './seed.js';

const serverDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const databaseFile = process.env.DATABASE_PATH || path.join(serverDir, 'data', 'crm.db');
const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '0.0.0.0';

const db = createDatabase(databaseFile);
const seeded = seedIfEmpty(db);
const app = createApp(db);

const server = app.listen(port, host, () => {
  console.log('');
  console.log('  Lumen CRM API');
  console.log(`  ➜  API:      http://localhost:${port}/api`);
  console.log(`  ➜  Database: ${databaseFile}`);
  if (seeded) {
    console.log(`  ➜  Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  }
  console.log('');
});

let shuttingDown = false;
function shutdown(): void {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
