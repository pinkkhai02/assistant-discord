import cron from 'node-cron';
import {
  getDueReminders,
  isScraperEnabled,
  listCrawlJobs,
  markReminderSent,
  updateCrawlJobHash,
} from '../database/db.js';
import { CRON_JOB_GAP_MS, scrapeUrl } from './scraperService.js';

const UTC7_OFFSET_MS = 7 * 60 * 60 * 1000;
const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

function validUtc7Timestamp(year, month, day, h, m) {
  if (month < 1 || month > 12 || day < 1 || day > 31 || h > 23 || m > 59) return null;
  const ts = Date.UTC(year, month - 1, day, h, m) - UTC7_OFFSET_MS;
  const check = new Date(ts + UTC7_OFFSET_MS);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return ts;
}

export function parseReminderTime(input, nowMs = Date.now()) {
  const raw = input.trim();

  const rel = raw.match(/^(\d+)\s*([smhd])$/i);
  if (rel) {
    const val = Number(rel[1]);
    return val > 0 ? nowMs + val * UNIT_MS[rel[2].toLowerCase()] : null;
  }

  const hm = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) {
    const [, h, m] = hm.map(Number);
    if (h > 23 || m > 59) return null;
    const localNow = new Date(nowMs + UTC7_OFFSET_MS);
    const targetUtc = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate(), h, m) - UTC7_OFFSET_MS;
    return targetUtc > nowMs ? targetUtc : targetUtc + UNIT_MS.d;
  }

  const dmhm = raw.match(/^(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})$/);
  if (dmhm) {
    const [, day, month, h, m] = dmhm.map(Number);
    const year = new Date(nowMs + UTC7_OFFSET_MS).getUTCFullYear();
    const sameYear = validUtc7Timestamp(year, month, day, h, m);
    if (sameYear && sameYear > nowMs) return sameYear;
    const nextYear = validUtc7Timestamp(year + 1, month, day, h, m);
    return nextYear && nextYear > nowMs ? nextYear : null;
  }

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})$/);
  if (iso) {
    const [, year, month, day, h, m] = iso.map(Number);
    const target = validUtc7Timestamp(year, month, day, h, m);
    return target && target > nowMs ? target : null;
  }

  return null;
}

export async function processDueReminders(client, nowMs = Date.now()) {
  const due = getDueReminders(nowMs);
  let sentCount = 0;
  for (const r of due) {
    const text = `<@${r.user_id}> ⏰ **Nhắc nhở:** ${r.message}`;
    let delivered = false;
    const channel = await client.channels.fetch(r.channel_id).catch(() => null);
    if (channel?.isTextBased()) {
      delivered = await channel.send(text).then(() => true).catch(() => false);
    }
    if (!delivered) {
      const user = await client.users.fetch(r.user_id).catch(() => null);
      delivered = await user?.send(text).then(() => true).catch(() => false);
    }
    if (delivered) {
      markReminderSent(r.id);
      sentCount++;
    } else {
      console.error(`Failed to deliver reminder #${r.id} to user ${r.user_id}`);
    }
  }
  return sentCount;
}

let started = false;
let crawlRunning = false;

function parseCronField(field, min, max, allowSevenAsZero = false) {
  const values = new Set();
  for (const part of String(field).split(',')) {
    const [rangePart, stepStr] = part.split('/');
    const step = stepStr !== undefined ? Number(stepStr) : 1;
    if (!Number.isInteger(step) || step < 1) return null;

    let start = min;
    let end = max;
    if (rangePart !== '*') {
      if (rangePart.includes('-')) {
        const [a, b] = rangePart.split('-').map(Number);
        if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) return null;
        start = a;
        end = b;
      } else {
        const val = Number(rangePart);
        if (!Number.isInteger(val)) return null;
        start = val;
        end = val;
      }
    }

    for (let v = start; v <= end; v += step) {
      const normalized = allowSevenAsZero && v === 7 ? 0 : v;
      if (normalized < min || normalized > max) return null;
      values.add(normalized);
    }
  }
  return values;
}

export function validateMinIntervalCron(expr, minMinutes = 15) {
  const raw = String(expr || '').trim();
  const parts = raw.split(/\s+/);
  if (parts.length !== 5 || !cron.validate(raw)) return false;

  const mins = parseCronField(parts[0], 0, 59);
  if (!mins || mins.size === 0) return false;
  if (mins.size === 1) return true;

  const sorted = [...mins].sort((a, b) => a - b);
  let minGap = 60 - sorted[sorted.length - 1] + sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    minGap = Math.min(minGap, sorted[i] - sorted[i - 1]);
  }
  return minGap >= minMinutes;
}

export function cronMatchesDate(expr, date = new Date()) {
  const parts = String(expr || '').trim().split(/\s+/);
  if (parts.length !== 5) return false;

  const mins = parseCronField(parts[0], 0, 59);
  const hours = parseCronField(parts[1], 0, 23);
  const doms = parseCronField(parts[2], 1, 31);
  const months = parseCronField(parts[3], 1, 12);
  const dows = parseCronField(parts[4], 0, 6, true);
  if (!mins || !hours || !doms || !months || !dows) return false;

  if (!mins.has(date.getMinutes()) || !hours.has(date.getHours()) || !months.has(date.getMonth() + 1)) {
    return false;
  }

  const domStar = parts[2] === '*';
  const dowStar = parts[4] === '*';
  const domOk = doms.has(date.getDate());
  const dowOk = dows.has(date.getDay());
  if (!domStar && !dowStar) return domOk || dowOk;
  return domOk && dowOk;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function processDueCrawlJobs(client, nowDate = new Date(), opts = {}) {
  const guildId = opts.guildId ?? (process.env.GUILD_ID || client?.guilds?.cache?.first()?.id || '');
  if (!isScraperEnabled(guildId)) return 0;

  const dueJobs = listCrawlJobs(true).filter((job) => cronMatchesDate(job.cron_schedule, nowDate));
  if (dueJobs.length === 0) return 0;

  const scrapeFn = opts.scrapeFn ?? scrapeUrl;
  const delayMs = opts.delayMs ?? CRON_JOB_GAP_MS;
  let updatedCount = 0;

  for (let i = 0; i < dueJobs.length; i++) {
    if (i > 0 && delayMs > 0) await sleep(delayMs);

    const job = dueJobs[i];
    const res = await scrapeFn(job.url, job.selector, { guildId }).catch((err) => ({ ok: false, error: err?.message }));
    if (!res?.ok || !res.hash || res.hash === job.last_item_hash) continue;

    updateCrawlJobHash(job.id, res.hash);
    const channel = await client.channels.fetch(job.channel_id).catch(() => null);
    if (channel?.isTextBased()) {
      const headline = res.top?.text || res.preview || res.url;
      const linkLine = res.top?.href ? `\n${res.top.href}` : `\n${job.url}`;
      await channel.send(`**[${job.name}]** Tin mới:\n${headline}${linkLine}`).catch((err) => {
        console.error(`Failed to post crawl job #${job.id}:`, err);
      });
    }
    updatedCount++;
  }

  return updatedCount;
}

export function startCronJobs(client) {
  if (started) return;
  started = true;
  processDueReminders(client).catch((err) => console.error('Initial reminder sweep failed:', err));
  cron.schedule('* * * * *', () => {
    processDueReminders(client).catch((err) => console.error('Cron reminder error:', err));
    if (crawlRunning) return;
    crawlRunning = true;
    processDueCrawlJobs(client)
      .catch((err) => console.error('Cron crawl error:', err))
      .finally(() => {
        crawlRunning = false;
      });
  });
}
