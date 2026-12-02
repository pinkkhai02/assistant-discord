import { awardXpIfReady, getGuildSettings, incrementUserWarning, listBadWords } from '../database/db.js';
import { normalizeForProfanity } from '../utils/textNormalizer.js';

const MAX_DISCORD_TIMEOUT_MS = 28 * 24 * 60 * 60_000;

export function findBannedWord(guildId, content) {
  const normalized = normalizeForProfanity(content);
  if (!normalized) return null;

  for (const row of listBadWords(guildId)) {
    if (!row.normalized_word) continue;
    if (new RegExp(`(?<![a-z0-9])${row.normalized_word}(?![a-z0-9])`).test(normalized)) {
      return row.word;
    }
  }
  return null;
}

export function getWarningTimeoutMs(warnCount, baseMinutes = 2) {
  if (warnCount <= 2) return 0;
  if (warnCount === 3) return Math.max(1, baseMinutes) * 60_000;
  const stepFourBase = Math.max(5, baseMinutes * 2);
  return Math.min(stepFourBase * 2 ** (warnCount - 4) * 60_000, MAX_DISCORD_TIMEOUT_MS);
}

export function recordWarningAndGetTimeoutMs(guildId, userId, nowMs = Date.now()) {
  const warnCount = incrementUserWarning(guildId, userId, nowMs);
  const baseMinutes = getGuildSettings(guildId).default_timeout_minutes || 2;
  return { warnCount, timeoutMs: getWarningTimeoutMs(warnCount, baseMinutes) };
}

export function awardMessageXp(userId, nowMs = Date.now()) {
  return awardXpIfReady(userId, 15, nowMs, 60_000);
}
