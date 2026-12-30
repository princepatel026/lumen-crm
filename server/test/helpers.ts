import request from 'supertest';
import type { Express } from 'express';
import { createDatabase, closeDatabase } from '../src/db.js';
import { DEMO_EMAIL, DEMO_PASSWORD, seedDatabase } from '../src/seed.js';
import { createApp } from '../src/app.js';
import { resetLoginAttempts } from '../src/auth.js';

export type Agent = ReturnType<typeof request.agent>;

export interface TestContext {
  app: Express;
  cleanup: () => void;
}

/** Spins up a fresh, seeded in-memory database and an Express app for one test. */
export function createTestContext(): TestContext {
  resetLoginAttempts();
  const db = createDatabase(':memory:');
  seedDatabase(db, { force: true });
  const app = createApp(db);
  return {
    app,
    cleanup: () => {
      resetLoginAttempts();
      closeDatabase();
    },
  };
}

export async function login(
  app: Express,
  email: string = DEMO_EMAIL,
  password: string = DEMO_PASSWORD,
): Promise<{ agent: Agent; user: Record<string, unknown>; workspace: Record<string, unknown> }> {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { agent, user: res.body.user, workspace: res.body.workspace };
}

export const MEMBER = { email: 'priya@lumen.demo', password: DEMO_PASSWORD };
export const ADMIN = { email: 'jordan@lumen.demo', password: DEMO_PASSWORD };
