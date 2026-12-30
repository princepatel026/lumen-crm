import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './db.js';
import { DEMO_EMAIL, DEMO_PASSWORD, seedDatabase } from './seed.js';

const serverDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const databaseFile = process.env.DATABASE_PATH || path.join(serverDir, 'data', 'crm.db');
const force = process.argv.includes('--force');

const db = createDatabase(databaseFile);
const seeded = seedDatabase(db, { force });
db.close();

if (seeded) {
  console.log(`Seeded the Lumen CRM demo workspace in ${databaseFile}`);
  console.log(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
} else {
  console.log('The database already contains workspace data. Run with --force to reset it to the demo data.');
}
