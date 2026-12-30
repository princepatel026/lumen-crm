import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../src/seed.js';
import { createTestContext, login, MEMBER, type TestContext } from './helpers.js';

let ctx: TestContext;

beforeEach(() => {
  ctx = createTestContext();
});

afterEach(() => {
  ctx.cleanup();
});

describe('auth', () => {
  it('exposes a health check without authentication', async () => {
    const res = await request(ctx.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('rejects unauthenticated access to CRM routes', async () => {
    for (const path of ['/api/auth/me', '/api/contacts', '/api/dashboard', '/api/reports', '/api/search?q=a']) {
      const res = await request(ctx.app).get(path);
      expect(res.status, path).toBe(401);
    }
  });

  it('logs in with the demo account, returns the profile and signs out', async () => {
    const agent = request.agent(ctx.app);
    const bad = await agent.post('/api/auth/login').send({ email: DEMO_EMAIL, password: 'wrong-password' });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toMatch(/incorrect/i);

    const ok = await agent.post('/api/auth/login').send({ email: 'MAYA@lumen.demo', password: DEMO_PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe(DEMO_EMAIL);
    expect(ok.body.user.role).toBe('owner');
    expect(ok.body.workspace.name).toBeTruthy();
    expect(ok.body.user).not.toHaveProperty('password_hash');
    expect(String(ok.headers['set-cookie'])).toMatch(/lumen_session=/);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(DEMO_EMAIL);

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('ignores surrounding whitespace in email and password fields', async () => {
    const agent = request.agent(ctx.app);
    const ok = await agent.post('/api/auth/login').send({
      email: `  ${DEMO_EMAIL}  `,
      password: `  ${DEMO_PASSWORD}  `,
    });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe(DEMO_EMAIL);

    const registered = await request(ctx.app).post('/api/auth/register').send({
      name: 'Trim Tester',
      email: '  trim@example.com ',
      password: '  supersecret1  ',
    });
    expect(registered.status).toBe(201);
    const login = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'trim@example.com', password: 'supersecret1' });
    expect(login.status).toBe(200);
  });

  it('validates the login payload', async () => {
    const res = await request(ctx.app).post('/api/auth/login').send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(422);
    expect(res.body.fields).toHaveProperty('email');
    expect(res.body.fields).toHaveProperty('password');
  });

  it('registers a new member account and rejects duplicates', async () => {
    const agent = request.agent(ctx.app);
    const created = await agent.post('/api/auth/register').send({
      name: 'Noah Fischer',
      email: 'Noah@Example.com',
      password: 'supersecret1',
      title: 'Account Executive',
    });
    expect(created.status).toBe(201);
    expect(created.body.user.email).toBe('noah@example.com');
    expect(created.body.user.role).toBe('member');
    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const duplicate = await request(ctx.app).post('/api/auth/register').send({
      name: 'Noah Again',
      email: 'noah@example.com',
      password: 'supersecret1',
    });
    expect(duplicate.status).toBe(409);

    const weak = await request(ctx.app).post('/api/auth/register').send({
      name: 'Weak Password',
      email: 'weak@example.com',
      password: 'short',
    });
    expect(weak.status).toBe(422);
    expect(weak.body.fields).toHaveProperty('password');
  });

  it('can disable public sign-up with ALLOW_SIGNUP=false', async () => {
    const previous = process.env.ALLOW_SIGNUP;
    process.env.ALLOW_SIGNUP = 'false';
    try {
      const res = await request(ctx.app).post('/api/auth/register').send({
        name: 'Blocked User',
        email: 'blocked@example.com',
        password: 'supersecret1',
      });
      expect(res.status).toBe(403);
    } finally {
      if (previous === undefined) delete process.env.ALLOW_SIGNUP;
      else process.env.ALLOW_SIGNUP = previous;
    }
  });

  it('updates the profile and changes the password', async () => {
    const { agent } = await login(ctx.app, MEMBER.email, MEMBER.password);

    const profile = await agent
      .patch('/api/auth/profile')
      .send({ name: 'Priya N. Nair', title: 'SDR Lead', avatar_color: 'rose' });
    expect(profile.status).toBe(200);
    expect(profile.body.user.name).toBe('Priya N. Nair');
    expect(profile.body.user.avatar_color).toBe('rose');
    expect(profile.body.workspace).toBeTruthy();

    const wrong = await agent
      .post('/api/auth/password')
      .send({ currentPassword: 'nope-nope', newPassword: 'newsecret123' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.fields).toHaveProperty('currentPassword');

    const same = await agent
      .post('/api/auth/password')
      .send({ currentPassword: MEMBER.password, newPassword: MEMBER.password });
    expect(same.status).toBe(422);

    const changed = await agent
      .post('/api/auth/password')
      .send({ currentPassword: MEMBER.password, newPassword: 'newsecret123' });
    expect(changed.status).toBe(200);
    expect(changed.body.ok).toBe(true);
    // Current session stays signed in.
    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const oldLogin = await request(ctx.app).post('/api/auth/login').send(MEMBER);
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: MEMBER.email, password: 'newsecret123' });
    expect(newLogin.status).toBe(200);
  });

  it('blocks cross-origin state-changing requests but allows same-origin and dev origins', async () => {
    const { agent } = await login(ctx.app);

    const payload = { first_name: 'Origin', last_name: 'Tester' };
    const evil = await agent.post('/api/contacts').set('Origin', 'https://evil.example').send(payload);
    expect(evil.status).toBe(403);

    const dev = await agent.post('/api/contacts').set('Origin', 'http://localhost:5173').send(payload);
    expect(dev.status).toBe(201);
  });

  it('returns structured errors for unknown API routes and malformed JSON', async () => {
    const { agent } = await login(ctx.app);
    const missing = await agent.get('/api/does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBeTruthy();

    const malformed = await agent
      .post('/api/contacts')
      .set('Content-Type', 'application/json')
      .send('{"first_name": ');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error).toMatch(/not valid JSON/i);
  });
});
