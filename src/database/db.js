import Database from 'better-sqlite3';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeForProfanity } from '../utils/textNormalizer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = join(__dirname, 'bot.sqlite');

let db;

const GUILD_SETTINGS_EXTRA_COLUMNS = [
  ['welcome_message', 'TEXT'],
  ['default_timeout_minutes', 'INTEGER NOT NULL DEFAULT 2 CHECK (default_timeout_minutes >= 1)'],
  ['ai_mention_enabled', 'INTEGER NOT NULL DEFAULT 1 CHECK (ai_mention_enabled IN (0, 1))'],
  ['ai_system_prompt', 'TEXT'],
  ['ai_provider', "TEXT NOT NULL DEFAULT 'gemini' CHECK (ai_provider IN ('gemini', 'openai', 'deepseek', 'custom'))"],
  ['ai_model', 'TEXT'],
  ['ai_base_url', 'TEXT'],
  ['ai_api_key', 'TEXT'],
  ['scraper_enabled', 'INTEGER NOT NULL DEFAULT 1 CHECK (scraper_enabled IN (0, 1))'],
  ['badwords_enabled', 'INTEGER NOT NULL DEFAULT 1 CHECK (badwords_enabled IN (0, 1))'],
];

function migrateDb(instance) {
  const cols = new Set(instance.prepare('PRAGMA table_info(guild_settings)').all().map((c) => c.name));
  for (const [name, def] of GUILD_SETTINGS_EXTRA_COLUMNS) {
    if (!cols.has(name)) {
      instance.exec(`ALTER TABLE guild_settings ADD COLUMN ${name} ${def}`);
    }
  }

  // One-time migration from legacy JSON array in guild_settings.banned_words to bad_words table
  const rows = instance.prepare('SELECT guild_id, banned_words FROM guild_settings').all();
  const countStmt = instance.prepare('SELECT COUNT(*) AS cnt FROM bad_words WHERE guild_id = ?');
  const insertStmt = instance.prepare(
    'INSERT OR IGNORE INTO bad_words (guild_id, word, normalized_word, created_at) VALUES (?, ?, ?, ?)'
  );
  const now = Date.now();
  for (const row of rows) {
    if (countStmt.get(row.guild_id).cnt > 0) continue;
    let words = [];
    try {
      words = JSON.parse(row.banned_words || '[]');
    } catch {
      words = [];
    }
    for (const raw of words) {
      const word = String(raw).trim();
      const normalized = normalizeForProfanity(word);
      if (word && normalized) insertStmt.run(row.guild_id, word, normalized, now);
    }
  }
}

export function initDb(dbPath = DEFAULT_DB_PATH) {
  if (db && dbPath === DEFAULT_DB_PATH) return db;

  const instance = new Database(dbPath);
  instance.pragma('journal_mode = WAL');
  instance.pragma('foreign_keys = ON');

  instance.exec(`
    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message TEXT NOT NULL,
      remind_at INTEGER NOT NULL,
      sent INTEGER NOT NULL DEFAULT 0 CHECK (sent IN (0, 1)),
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders (sent, remind_at);

    CREATE TABLE IF NOT EXISTS todos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      task TEXT NOT NULL,
      is_done INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
      created_at INTEGER NOT NULL,
      completed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_todos_user ON todos (user_id, is_done);

    CREATE TABLE IF NOT EXISTS user_xp (
      user_id TEXT PRIMARY KEY,
      xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
      level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
      last_xp_at INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guild_settings (
      guild_id TEXT PRIMARY KEY,
      welcome_channel_id TEXT,
      default_role_id TEXT,
      banned_words TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bad_words (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      word TEXT NOT NULL,
      normalized_word TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (guild_id, normalized_word)
    );
    CREATE INDEX IF NOT EXISTS idx_bad_words_guild ON bad_words (guild_id);

    CREATE TABLE IF NOT EXISTS user_warnings (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      warn_count INTEGER NOT NULL DEFAULT 0 CHECK (warn_count >= 0),
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS crawl_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      url TEXT NOT NULL,
      selector TEXT NOT NULL,
      cron_schedule TEXT NOT NULL,
      last_item_hash TEXT,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      updated_at INTEGER NOT NULL
    );
  `);

  migrateDb(instance);
  db = instance;
  return db;
}

export function getDb() {
  return db ?? initDb();
}

export function listBadWords(guildId) {
  return getDb().prepare('SELECT id, guild_id, word, normalized_word, created_at FROM bad_words WHERE guild_id = ? ORDER BY id DESC').all(guildId);
}

export function addBadWord(guildId, word, nowMs = Date.now()) {
  const clean = String(word || '').trim();
  const normalized = normalizeForProfanity(clean);
  if (!clean || !normalized) return { error: 'invalid' };
  try {
    const info = getDb()
      .prepare('INSERT INTO bad_words (guild_id, word, normalized_word, created_at) VALUES (?, ?, ?, ?)')
      .run(guildId, clean, normalized, nowMs);
    return { item: { id: Number(info.lastInsertRowid), guild_id: guildId, word: clean, normalized_word: normalized, created_at: nowMs } };
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') return { error: 'duplicate' };
    throw err;
  }
}

export function removeBadWord(guildId, id) {
  return getDb().prepare('DELETE FROM bad_words WHERE id = ? AND guild_id = ?').run(id, guildId).changes > 0;
}

export function removeBadWordByText(guildId, word) {
  const normalized = normalizeForProfanity(word);
  if (!normalized) return false;
  return getDb().prepare('DELETE FROM bad_words WHERE guild_id = ? AND normalized_word = ?').run(guildId, normalized).changes > 0;
}

export function getGuildSettings(guildId) {
  const row = getDb().prepare('SELECT * FROM guild_settings WHERE guild_id = ?').get(guildId);
  const badWords = listBadWords(guildId).map((w) => w.word);
  if (!row) {
    return {
      guild_id: guildId,
      welcome_channel_id: null,
      welcome_message: null,
      default_role_id: null,
      default_timeout_minutes: 2,
      ai_mention_enabled: 1,
      ai_system_prompt: null,
      ai_provider: 'gemini',
      ai_model: null,
      ai_base_url: null,
      ai_api_key: null,
      scraper_enabled: 1,
      badwords_enabled: 1,
      banned_words: badWords,
    };
  }
  return { ...row, banned_words: badWords };
}

export function isScraperEnabled(guildId = process.env.GUILD_ID || '') {
  if (guildId) {
    return getGuildSettings(guildId).scraper_enabled !== 0;
  }
  const row = getDb().prepare('SELECT scraper_enabled FROM guild_settings ORDER BY updated_at DESC LIMIT 1').get();
  return row ? row.scraper_enabled !== 0 : true;
}

export function upsertGuildSettings(guildId, patch) {
  const current = getGuildSettings(guildId);
  const pick = (key, fallback) => (patch[key] !== undefined ? patch[key] : fallback);
  const next = {
    guild_id: guildId,
    welcome_channel_id: pick('welcome_channel_id', current.welcome_channel_id),
    welcome_message: pick('welcome_message', current.welcome_message),
    default_role_id: pick('default_role_id', current.default_role_id),
    default_timeout_minutes: Math.max(1, Number(pick('default_timeout_minutes', current.default_timeout_minutes)) || 2),
    ai_mention_enabled: pick('ai_mention_enabled', current.ai_mention_enabled) ? 1 : 0,
    ai_system_prompt: pick('ai_system_prompt', current.ai_system_prompt),
    ai_provider: pick('ai_provider', current.ai_provider) || 'gemini',
    ai_model: pick('ai_model', current.ai_model),
    ai_base_url: pick('ai_base_url', current.ai_base_url),
    ai_api_key: pick('ai_api_key', current.ai_api_key),
    scraper_enabled: pick('scraper_enabled', current.scraper_enabled ?? 1) ? 1 : 0,
    badwords_enabled: pick('badwords_enabled', current.badwords_enabled ?? 1) ? 1 : 0,
    updated_at: Date.now(),
  };

  getDb()
    .prepare(`
      INSERT INTO guild_settings (
        guild_id, welcome_channel_id, welcome_message, default_role_id,
        default_timeout_minutes, ai_mention_enabled, ai_system_prompt,
        ai_provider, ai_model, ai_base_url, ai_api_key, scraper_enabled, badwords_enabled, updated_at
      ) VALUES (
        @guild_id, @welcome_channel_id, @welcome_message, @default_role_id,
        @default_timeout_minutes, @ai_mention_enabled, @ai_system_prompt,
        @ai_provider, @ai_model, @ai_base_url, @ai_api_key, @scraper_enabled, @badwords_enabled, @updated_at
      )
      ON CONFLICT(guild_id) DO UPDATE SET
        welcome_channel_id = excluded.welcome_channel_id,
        welcome_message = excluded.welcome_message,
        default_role_id = excluded.default_role_id,
        default_timeout_minutes = excluded.default_timeout_minutes,
        ai_mention_enabled = excluded.ai_mention_enabled,
        ai_system_prompt = excluded.ai_system_prompt,
        ai_provider = excluded.ai_provider,
        ai_model = excluded.ai_model,
        ai_base_url = excluded.ai_base_url,
        ai_api_key = excluded.ai_api_key,
        scraper_enabled = excluded.scraper_enabled,
        badwords_enabled = excluded.badwords_enabled,
        updated_at = excluded.updated_at
    `)
    .run(next);

  if (Array.isArray(patch.banned_words)) {
    const database = getDb();
    database.prepare('DELETE FROM bad_words WHERE guild_id = ?').run(guildId);
    for (const w of patch.banned_words) {
      addBadWord(guildId, w, next.updated_at);
    }
  }

  return getGuildSettings(guildId);
}

export function awardXpIfReady(userId, amount = 15, nowMs = Date.now(), cooldownMs = 60_000) {
  const row = getDb().prepare('SELECT * FROM user_xp WHERE user_id = ?').get(userId);
  if (row && nowMs - row.last_xp_at < cooldownMs) {
    return { awarded: false, xp: row.xp, level: row.level };
  }

  const nextXp = (row?.xp ?? 0) + amount;
  const nextLevel = Math.floor(nextXp / 100) + 1;
  getDb()
    .prepare(`
      INSERT INTO user_xp (user_id, xp, level, last_xp_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        xp = excluded.xp,
        level = excluded.level,
        last_xp_at = excluded.last_xp_at,
        updated_at = excluded.updated_at
    `)
    .run(userId, nextXp, nextLevel, nowMs, nowMs);

  return { awarded: true, xp: nextXp, level: nextLevel };
}

export function getTopXp(limit = 10) {
  return getDb().prepare('SELECT user_id, xp, level, updated_at FROM user_xp ORDER BY xp DESC LIMIT ?').all(limit);
}

export function setUserXp(userId, xp, nowMs = Date.now()) {
  const cleanXp = Math.max(0, Math.floor(Number(xp)));
  const level = Math.floor(cleanXp / 100) + 1;
  getDb()
    .prepare(`
      INSERT INTO user_xp (user_id, xp, level, last_xp_at, updated_at)
      VALUES (?, ?, ?, 0, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        xp = excluded.xp,
        level = excluded.level,
        updated_at = excluded.updated_at
    `)
    .run(userId, cleanXp, level, nowMs);
  return { user_id: userId, xp: cleanXp, level };
}

export function resetUserXp(userId, nowMs = Date.now()) {
  return setUserXp(userId, 0, nowMs);
}

export function createReminder(userId, channelId, message, remindAt, createdAt = Date.now()) {
  const info = getDb()
    .prepare('INSERT INTO reminders (user_id, channel_id, message, remind_at, sent, created_at) VALUES (?, ?, ?, ?, 0, ?)')
    .run(userId, channelId, message, remindAt, createdAt);
  return { id: Number(info.lastInsertRowid), user_id: userId, channel_id: channelId, message, remind_at: remindAt };
}

export function getDueReminders(nowMs = Date.now()) {
  return getDb()
    .prepare('SELECT * FROM reminders WHERE sent = 0 AND remind_at <= ? ORDER BY remind_at ASC')
    .all(nowMs);
}

export function countPendingReminders() {
  return getDb().prepare('SELECT COUNT(*) AS cnt FROM reminders WHERE sent = 0').get().cnt;
}

export function listAllReminders() {
  return getDb().prepare('SELECT * FROM reminders ORDER BY sent ASC, remind_at ASC').all();
}

export function markReminderSent(id) {
  return getDb().prepare('UPDATE reminders SET sent = 1 WHERE id = ?').run(id).changes > 0;
}

export function deleteReminderById(id) {
  return getDb().prepare('DELETE FROM reminders WHERE id = ?').run(id).changes > 0;
}

export function addTodo(userId, task, createdAt = Date.now()) {
  const info = getDb()
    .prepare('INSERT INTO todos (user_id, task, is_done, created_at) VALUES (?, ?, 0, ?)')
    .run(userId, task, createdAt);
  return { id: Number(info.lastInsertRowid), user_id: userId, task, is_done: 0, created_at: createdAt };
}

export function listTodos(userId) {
  return getDb()
    .prepare('SELECT * FROM todos WHERE user_id = ? ORDER BY is_done ASC, id ASC')
    .all(userId);
}

export function listAllTodos() {
  return getDb().prepare('SELECT * FROM todos ORDER BY is_done ASC, id DESC').all();
}

export function markTodoDone(userId, id, completedAt = Date.now()) {
  return getDb()
    .prepare('UPDATE todos SET is_done = 1, completed_at = ? WHERE id = ? AND user_id = ?')
    .run(completedAt, id, userId).changes > 0;
}

export function toggleTodoById(id, isDone, completedAt = Date.now()) {
  const doneVal = isDone ? 1 : 0;
  return getDb()
    .prepare('UPDATE todos SET is_done = ?, completed_at = ? WHERE id = ?')
    .run(doneVal, doneVal ? completedAt : null, id).changes > 0;
}

export function deleteTodo(userId, id) {
  return getDb().prepare('DELETE FROM todos WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
}

export function deleteTodoById(id) {
  return getDb().prepare('DELETE FROM todos WHERE id = ?').run(id).changes > 0;
}

export function incrementUserWarning(guildId, userId, nowMs = Date.now()) {
  return getDb()
    .prepare(`
      INSERT INTO user_warnings (guild_id, user_id, warn_count, updated_at)
      VALUES (?, ?, 1, ?)
      ON CONFLICT(guild_id, user_id) DO UPDATE SET
        warn_count = warn_count + 1,
        updated_at = excluded.updated_at
      RETURNING warn_count
    `)
    .get(guildId, userId, nowMs).warn_count;
}

export function listUserWarnings(guildId) {
  return getDb()
    .prepare('SELECT guild_id, user_id, warn_count, updated_at FROM user_warnings WHERE guild_id = ? AND warn_count > 0 ORDER BY warn_count DESC, updated_at DESC')
    .all(guildId);
}

export function clearUserWarning(guildId, userId) {
  return getDb().prepare('DELETE FROM user_warnings WHERE guild_id = ? AND user_id = ?').run(guildId, userId).changes > 0;
}

export function listCrawlJobs(activeOnly = false) {
  const sql = activeOnly
    ? 'SELECT * FROM crawl_jobs WHERE is_active = 1 ORDER BY id ASC'
    : 'SELECT * FROM crawl_jobs ORDER BY id DESC';
  return getDb().prepare(sql).all();
}

export function getCrawlJobById(id) {
  return getDb().prepare('SELECT * FROM crawl_jobs WHERE id = ?').get(id) ?? null;
}

export function createCrawlJob({ name, channel_id, url, selector, cron_schedule, is_active = 1 }, nowMs = Date.now()) {
  const activeVal = is_active ? 1 : 0;
  const info = getDb()
    .prepare(
      'INSERT INTO crawl_jobs (name, channel_id, url, selector, cron_schedule, last_item_hash, is_active, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)'
    )
    .run(name, channel_id, url, selector, cron_schedule, activeVal, nowMs);
  return getCrawlJobById(Number(info.lastInsertRowid));
}

export function updateCrawlJob(id, patch, nowMs = Date.now()) {
  const cur = getCrawlJobById(id);
  if (!cur) return null;
  const pick = (k, fb) => (patch[k] !== undefined ? patch[k] : fb);
  const next = {
    id,
    name: pick('name', cur.name),
    channel_id: pick('channel_id', cur.channel_id),
    url: pick('url', cur.url),
    selector: pick('selector', cur.selector),
    cron_schedule: pick('cron_schedule', cur.cron_schedule),
    is_active: pick('is_active', cur.is_active) ? 1 : 0,
    updated_at: nowMs,
  };
  getDb()
    .prepare(
      'UPDATE crawl_jobs SET name = @name, channel_id = @channel_id, url = @url, selector = @selector, cron_schedule = @cron_schedule, is_active = @is_active, updated_at = @updated_at WHERE id = @id'
    )
    .run(next);
  return getCrawlJobById(id);
}

export function updateCrawlJobHash(id, hash, updatedAt = Date.now()) {
  return getDb().prepare('UPDATE crawl_jobs SET last_item_hash = ?, updated_at = ? WHERE id = ?').run(hash, updatedAt, id).changes > 0;
}

export function deleteCrawlJob(id) {
  return getDb().prepare('DELETE FROM crawl_jobs WHERE id = ?').run(id).changes > 0;
}
