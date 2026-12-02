import cron from 'node-cron';
import { getDueReminders, markReminderSent } from '../database/db.js';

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

export function startCronJobs(client) {
  if (started) return;
  started = true;
  processDueReminders(client).catch((err) => console.error('Initial reminder sweep failed:', err));
  cron.schedule('* * * * *', () => {
    processDueReminders(client).catch((err) => console.error('Cron reminder error:', err));
  });
}
