import test from 'node:test';
import assert from 'node:assert/strict';
import { initDb, upsertGuildSettings } from '../../src/database/db.js';
import { awardMessageXp, findBannedWord, recordWarningAndGetTimeoutMs } from '../../src/services/moderationService.js';
import { normalizeForProfanity } from '../../src/utils/textNormalizer.js';

test('textNormalizer strips accents, punctuation, and repeated chars', () => {
  assert.equal(normalizeForProfanity('Đồ n.g.uuuuu!!'), 'do ngu');
  assert.equal(normalizeForProfanity('đ_ụ   m*ááá'), 'du ma');
});

test('moderation banned words, progressive warnings, & 60s XP cooldown', () => {
  initDb(':memory:');

  upsertGuildSettings('g1', { banned_words: ['spamlink', 'ngu', 'đm'] });
  assert.equal(findBannedWord('g1', 'Check this SPAMLINK now'), 'spamlink');
  assert.equal(findBannedWord('g1', 'Đồ n.g.uuuuu!'), 'ngu');
  assert.equal(findBannedWord('g1', 'đ.m.m.m'), 'đm');
  assert.equal(findBannedWord('g1', 'Mọi người đang uống trà'), null);

  assert.deepEqual(recordWarningAndGetTimeoutMs('g1', 'u1'), { warnCount: 1, timeoutMs: 0 });
  assert.deepEqual(recordWarningAndGetTimeoutMs('g1', 'u1'), { warnCount: 2, timeoutMs: 0 });
  assert.deepEqual(recordWarningAndGetTimeoutMs('g1', 'u1'), { warnCount: 3, timeoutMs: 2 * 60_000 });
  assert.deepEqual(recordWarningAndGetTimeoutMs('g1', 'u1'), { warnCount: 4, timeoutMs: 5 * 60_000 });
  assert.deepEqual(recordWarningAndGetTimeoutMs('g1', 'u1'), { warnCount: 5, timeoutMs: 10 * 60_000 });
  assert.deepEqual(recordWarningAndGetTimeoutMs('g1', 'u1'), { warnCount: 6, timeoutMs: 20 * 60_000 });

  const t0 = 1_000_000;
  const first = awardMessageXp('u1', t0);
  assert.equal(first.awarded, true);
  assert.equal(first.xp, 15);

  const withinCooldown = awardMessageXp('u1', t0 + 59_999);
  assert.equal(withinCooldown.awarded, false);
  assert.equal(withinCooldown.xp, 15);

  const afterCooldown = awardMessageXp('u1', t0 + 60_000);
  assert.equal(afterCooldown.awarded, true);
  assert.equal(afterCooldown.xp, 30);
});
