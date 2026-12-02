import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCrawlJob,
  getCrawlJobById,
  initDb,
  isScraperEnabled,
  upsertGuildSettings,
} from '../../src/database/db.js';
import {
  cronMatchesDate,
  processDueCrawlJobs,
  validateMinIntervalCron,
} from '../../src/services/cronService.js';
import {
  resetReadCooldown,
  scrapeUrl,
  summarizeUrl,
} from '../../src/services/scraperService.js';
import { createWebApp } from '../../src/web/server.js';

function mockHtmlResponse(html, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => html,
  };
}

test('validateMinIntervalCron enforces >= 15 minute intervals', () => {
  assert.equal(validateMinIntervalCron('*/15 * * * *', 15), true);
  assert.equal(validateMinIntervalCron('0,30 * * * *', 15), true);
  assert.equal(validateMinIntervalCron('0 * * * *', 15), true);
  assert.equal(validateMinIntervalCron('15 9 * * 1-5', 15), true);

  assert.equal(validateMinIntervalCron('*/10 * * * *', 15), false);
  assert.equal(validateMinIntervalCron('*/14 * * * *', 15), false);
  assert.equal(validateMinIntervalCron('* * * * *', 15), false);
  assert.equal(validateMinIntervalCron('0-5 * * * *', 15), false);
  assert.equal(validateMinIntervalCron('not-a-cron', 15), false);
});

test('scrapeUrl respects scraper_enabled flag and extracts selector + article text', async () => {
  initDb(':memory:');
  upsertGuildSettings('g-scrape', { scraper_enabled: 1 });

  const sampleHtml = `
    <html><head><title>Tin Demo</title></head>
    <body>
      <nav>Menu</nav>
      <main><article><p>Đoạn tin chính rất quan trọng.</p><script>bad()</script></article></main>
      <ul class="news">
        <li><a href="/bai-1">Bài viết 1</a></li>
        <li><a href="https://example.com/bai-2">Bài viết 2</a></li>
      </ul>
    </body></html>
  `;

  const selRes = await scrapeUrl('https://example.com/feed', 'ul.news li a', {
    guildId: 'g-scrape',
    fetchFn: async () => mockHtmlResponse(sampleHtml),
  });
  assert.equal(selRes.ok, true);
  assert.equal(selRes.items.length, 2);
  assert.equal(selRes.items[0].href, 'https://example.com/bai-1');
  assert.ok(selRes.hash);

  const artRes = await scrapeUrl('https://example.com/feed', '', {
    guildId: 'g-scrape',
    fetchFn: async () => mockHtmlResponse(sampleHtml),
  });
  assert.equal(artRes.ok, true);
  assert.equal(artRes.text.includes('Đoạn tin chính'), true);
  assert.equal(artRes.text.includes('bad()'), false);

  upsertGuildSettings('g-scrape', { scraper_enabled: 0 });
  assert.equal(isScraperEnabled('g-scrape'), false);
  const blocked = await scrapeUrl('https://example.com/feed', 'ul.news li', {
    guildId: 'g-scrape',
    fetchFn: async () => {
      throw new Error('fetch should not run when disabled');
    },
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.disabled, true);
});

test('summarizeUrl enforces 10s /read cooldown and summarizes 5 key points', async () => {
  initDb(':memory:');
  resetReadCooldown();
  upsertGuildSettings('g-read', { scraper_enabled: 1 });

  let aiPromptSeen = '';
  const first = await summarizeUrl('https://example.com/post', {
    guildId: 'g-read',
    nowMs: 100_000,
    fetchFn: async () => mockHtmlResponse('<html><title>Post</title><body><article>Nội dung bài viết.</article></body></html>'),
    generateFn: async (contents) => {
      aiPromptSeen = contents[0].parts[0].text;
      return { text: '1. Ý một\n2. Ý hai\n3. Ý ba\n4. Ý bốn\n5. Ý năm' };
    },
  });
  assert.equal(first.ok, true);
  assert.equal(aiPromptSeen.includes('Nội dung bài viết.'), true);

  const tooSoon = await summarizeUrl('https://example.com/post-2', {
    guildId: 'g-read',
    nowMs: 105_000,
    fetchFn: async () => {
      throw new Error('should be blocked by cooldown');
    },
  });
  assert.equal(tooSoon.ok, false);
  assert.equal(tooSoon.cooldown, true);

  const afterCooldown = await summarizeUrl('https://example.com/post-2', {
    guildId: 'g-read',
    nowMs: 110_500,
    fetchFn: async () => mockHtmlResponse('<html><body><article>Bài mới.</article></body></html>'),
    generateFn: async () => ({ text: 'OK' }),
  });
  assert.equal(afterCooldown.ok, true);
});

test('processDueCrawlJobs runs active matching jobs sequentially, hashes updates, and skips duplicates', async () => {
  initDb(':memory:');
  upsertGuildSettings('g-cron', { scraper_enabled: 1 });

  const job1 = createCrawlJob({
    name: 'Nguồn 1',
    channel_id: 'ch-1',
    url: 'https://example.com/1',
    selector: '.item',
    cron_schedule: '*/15 * * * *',
    is_active: 1,
  });
  const job2 = createCrawlJob({
    name: 'Nguồn 2',
    channel_id: 'ch-2',
    url: 'https://example.com/2',
    selector: '.item',
    cron_schedule: '*/15 * * * *',
    is_active: 1,
  });
  createCrawlJob({
    name: 'Nguồn Tắt',
    channel_id: 'ch-3',
    url: 'https://example.com/3',
    selector: '.item',
    cron_schedule: '*/15 * * * *',
    is_active: 0,
  });

  const sent = [];
  const fakeClient = {
    guilds: { cache: new Map([['g-cron', {}]]) },
    channels: {
      fetch: async (id) => ({
        isTextBased: () => true,
        send: async (msg) => sent.push({ id, msg }),
      }),
    },
  };

  const dueDate = new Date(2026, 0, 1, 9, 15, 0); // minute 15 matches */15
  assert.equal(cronMatchesDate('*/15 * * * *', dueDate), true);

  const scrapedUrls = [];
  const count1 = await processDueCrawlJobs(fakeClient, dueDate, {
    guildId: 'g-cron',
    delayMs: 0,
    scrapeFn: async (url) => {
      scrapedUrls.push(url);
      return { ok: true, hash: `hash-${url}`, top: { text: `Tiêu đề ${url}`, href: url } };
    },
  });
  assert.equal(count1, 2);
  assert.deepEqual(scrapedUrls, ['https://example.com/1', 'https://example.com/2']);
  assert.equal(sent.length, 2);
  assert.equal(getCrawlJobById(job1.id).last_item_hash, 'hash-https://example.com/1');
  assert.equal(getCrawlJobById(job2.id).last_item_hash, 'hash-https://example.com/2');

  // Second run with same hash sends nothing
  const count2 = await processDueCrawlJobs(fakeClient, dueDate, {
    guildId: 'g-cron',
    delayMs: 0,
    scrapeFn: async (url) => ({ ok: true, hash: `hash-${url}`, top: { text: 'Same', href: url } }),
  });
  assert.equal(count2, 0);
  assert.equal(sent.length, 2);
});

test('Scraper REST API endpoints support toggle, CRUD, min-15m validation, and test preview', async () => {
  initDb(':memory:');
  const prevPass = process.env.DASHBOARD_PASSWORD;
  const prevGuild = process.env.GUILD_ID;
  process.env.DASHBOARD_PASSWORD = 'admin-password';
  process.env.GUILD_ID = 'g-api';

  const app = createWebApp({ isReady: () => false, guilds: { cache: new Map() } });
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
    const headers = { Cookie: cookie, 'Content-Type': 'application/json' };

    // Reject < 15m cron
    const badJob = await fetch(`${base}/api/scraper/jobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Too Fast',
        channel_id: 'ch-1',
        url: 'https://example.com',
        selector: 'h2',
        cron_schedule: '*/5 * * * *',
      }),
    });
    assert.equal(badJob.status, 400);

    // Create valid job
    const created = await fetch(`${base}/api/scraper/jobs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Tin Tech',
        channel_id: 'ch-1',
        url: 'https://example.com',
        selector: 'h2',
        cron_schedule: '*/15 * * * *',
      }),
    });
    assert.equal(created.status, 201);
    const { item } = await created.json();
    assert.equal(item.name, 'Tin Tech');

    // Edit job
    const updated = await fetch(`${base}/api/scraper/jobs/${item.id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ name: 'Tin Tech Updated', cron_schedule: '0 * * * *', is_active: false }),
    });
    assert.equal(updated.status, 200);
    const upJson = await updated.json();
    assert.equal(upJson.item.name, 'Tin Tech Updated');
    assert.equal(upJson.item.is_active, 0);

    // Toggle scraper_enabled off and verify /test respects it immediately
    const toggleOff = await fetch(`${base}/api/scraper/toggle`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ enabled: false }),
    });
    assert.deepEqual(await toggleOff.json(), { scraper_enabled: false });

    const testOff = await fetch(`${base}/api/scraper/jobs/${item.id}/test`, {
      method: 'POST',
      headers,
    });
    assert.equal(testOff.status, 200);
    const testJson = await testOff.json();
    assert.equal(testJson.ok, false);
    assert.equal(testJson.disabled, true);

    const previewOff = await fetch(`${base}/api/scraper/preview`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ url: 'https://example.com', selector: 'h2' }),
    });
    assert.equal(previewOff.status, 200);
    const previewJson = await previewOff.json();
    assert.equal(previewJson.ok, false);
    assert.equal(previewJson.disabled, true);

    // List & Delete
    const listRes = await fetch(`${base}/api/scraper/jobs`, { headers: { Cookie: cookie } });
    const listJson = await listRes.json();
    assert.equal(listJson.scraper_enabled, false);
    assert.equal(listJson.items.length, 1);

    const delRes = await fetch(`${base}/api/scraper/jobs/${item.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(delRes.status, 200);
  } finally {
    server.close();
    if (prevPass === undefined) delete process.env.DASHBOARD_PASSWORD;
    else process.env.DASHBOARD_PASSWORD = prevPass;
    if (prevGuild === undefined) delete process.env.GUILD_ID;
    else process.env.GUILD_ID = prevGuild;
  }
});
