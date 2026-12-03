import test from 'node:test';
import assert from 'node:assert/strict';
import { initDb, setUserXp } from '../../src/database/db.js';
import { createSession, destroySession, isValidSession, verifyDashboardPassword } from '../../src/web/middlewares/auth.js';
import { createWebApp } from '../../src/web/server.js';

test('auth fails closed when DASHBOARD_PASSWORD missing and validates sessions', () => {
  const prev = process.env.DASHBOARD_PASSWORD;
  delete process.env.DASHBOARD_PASSWORD;
  assert.equal(verifyDashboardPassword('anything'), false);

  process.env.DASHBOARD_PASSWORD = 'secret-pass';
  assert.equal(verifyDashboardPassword('wrong'), false);
  assert.equal(verifyDashboardPassword('secret-pass'), true);

  const token = createSession(1000);
  assert.equal(isValidSession(token, 2000), true);
  assert.equal(isValidSession(token, 1000 + 25 * 60 * 60_000), false);

  const token2 = createSession(1000);
  destroySession(token2);
  assert.equal(isValidSession(token2, 2000), false);

  if (prev === undefined) delete process.env.DASHBOARD_PASSWORD;
  else process.env.DASHBOARD_PASSWORD = prev;
});

test('Express dashboard blocks unauthenticated API/pages and grants cookie session after login', async () => {
  initDb(':memory:');
  const prevPass = process.env.DASHBOARD_PASSWORD;
  const prevGuild = process.env.GUILD_ID;
  process.env.DASHBOARD_PASSWORD = 'admin-password';
  process.env.GUILD_ID = 'g-test';

  const app = createWebApp({ isReady: () => false, guilds: { cache: new Map() } });
  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const unauthApi = await fetch(`${base}/api/bot-status`);
    assert.equal(unauthApi.status, 401);

    const unauthPage = await fetch(`${base}/`, { redirect: 'manual' });
    assert.equal(unauthPage.status, 302);
    assert.equal(unauthPage.headers.get('location'), '/login');

    const badLogin = await fetch(`${base}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'password=wrong',
      redirect: 'manual',
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${base}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'password=admin-password',
      redirect: 'manual',
    });
    assert.equal(goodLogin.status, 302);
    const cookie = goodLogin.headers.get('set-cookie').split(';')[0];

    const authedApi = await fetch(`${base}/api/bot-status`, { headers: { Cookie: cookie } });
    assert.equal(authedApi.status, 200);
    const body = await authedApi.json();
    assert.equal(body.online, false);
    assert.ok('cpuSeconds' in body);
    assert.ok('heapMb' in body);

    const skipRes = await fetch(`${base}/api/music/skip`, { method: 'POST', headers: { Cookie: cookie } });
    assert.equal(skipRes.status, 200);
    assert.deepEqual(await skipRes.json(), { skipped: false, title: null });

    for (const [route, marker] of [
      ['/login', 'Tiểu Cúc Dashboard'],
      ['/', 'Bảng xếp hạng Top 10 XP'],
      ['/settings', 'Cấu hình Chào mừng'],
      ['/productivity', 'Nhắc lịch (Reminders)'],
      ['/ai-music', 'Now Playing'],
      ['/scraper', 'Công tắc tổng Web Scraper'],
    ]) {
      const pageRes = await fetch(`${base}${route}`, { headers: { Cookie: cookie } });
      assert.equal(pageRes.status, 200, `Expected 200 for ${route}`);
      const html = await pageRes.text();
      assert.ok(html.includes(marker), `Expected "${marker}" in ${route}`);
    }

    // Ensure ai_api_key is masked on GET /api/settings
    await fetch(`${base}/api/settings`, {
      method: 'PUT',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ai_provider: 'openai', ai_model: 'gpt-4o-mini', ai_api_key: 'sk-super-secret' }),
    });
    const settingsRes = await fetch(`${base}/api/settings`, { headers: { Cookie: cookie } });
    const settingsJson = await settingsRes.json();
    assert.equal(settingsJson.settings.has_ai_api_key, true);
    assert.equal(settingsJson.settings.badwords_enabled, true);
    assert.equal('ai_api_key' in settingsJson.settings, false);

    const toggleRes = await fetch(`${base}/api/badwords/toggle`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(toggleRes.status, 200);
    assert.deepEqual(await toggleRes.json(), { badwords_enabled: false });

    const afterToggle = await fetch(`${base}/api/settings`, { headers: { Cookie: cookie } });
    assert.equal((await afterToggle.json()).settings.badwords_enabled, false);
  } finally {
    server.close();
    if (prevPass === undefined) delete process.env.DASHBOARD_PASSWORD;
    else process.env.DASHBOARD_PASSWORD = prevPass;
    if (prevGuild === undefined) delete process.env.GUILD_ID;
    else process.env.GUILD_ID = prevGuild;
  }
});

test('GET /api/bot-status resolves topXp usernames from guild/user fetch when cache misses', async () => {
  initDb(':memory:');
  setUserXp('u-guild', 250);
  setUserXp('u-left', 100);

  const prevPass = process.env.DASHBOARD_PASSWORD;
  const prevGuild = process.env.GUILD_ID;
  process.env.DASHBOARD_PASSWORD = 'admin-password';
  process.env.GUILD_ID = 'g-xp';

  const fakeGuild = {
    id: 'g-xp',
    memberCount: 2,
    channels: { cache: new Map() },
    roles: { cache: new Map() },
    members: {
      cache: new Map(),
      fetch: async (id) => {
        if (!id) {
          fakeGuild.members.cache.set('u-guild', { id: 'u-guild', displayName: 'Khải', user: { username: 'khai99', bot: false } });
          fakeGuild.members.cache.set('u-bot', { id: 'u-bot', displayName: 'Bot', user: { username: 'bot', bot: true } });
          return fakeGuild.members.cache;
        }
        return id === 'u-guild' ? { id: 'u-guild', displayName: 'Khải', user: { username: 'khai99', bot: false } } : null;
      },
    },
  };
  const fakeClient = {
    isReady: () => true,
    uptime: 5000,
    user: { tag: 'TieuCuc#9005' },
    guilds: { cache: new Map([['g-xp', fakeGuild]]) },
    users: {
      cache: new Map(),
      fetch: async (id) => (id === 'u-left' ? { username: 'oldmember', globalName: 'Cựu Thành Viên' } : null),
    },
  };

  const app = createWebApp(fakeClient);
  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const login = await fetch(`${base}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'password=admin-password',
      redirect: 'manual',
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];

    const res = await fetch(`${base}/api/bot-status`, { headers: { Cookie: cookie } });
    const data = await res.json();
    assert.equal(data.topXp[0].username, 'Khải (khai99)');
    assert.equal(data.topXp[1].username, 'Cựu Thành Viên (oldmember)');

    const settingsRes = await fetch(`${base}/api/settings`, { headers: { Cookie: cookie } });
    const settingsJson = await settingsRes.json();
    assert.deepEqual(settingsJson.members, [{ id: 'u-guild', name: 'Khải (khai99)' }]);
  } finally {
    server.close();
    if (prevPass === undefined) delete process.env.DASHBOARD_PASSWORD;
    else process.env.DASHBOARD_PASSWORD = prevPass;
    if (prevGuild === undefined) delete process.env.GUILD_ID;
    else process.env.GUILD_ID = prevGuild;
  }
});
