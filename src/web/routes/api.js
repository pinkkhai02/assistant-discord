import { ChannelType } from 'discord.js';
import { Router } from 'express';
import {
  addBadWord,
  addTodo,
  clearUserWarning,
  countPendingReminders,
  createCrawlJob,
  createReminder,
  deleteCrawlJob,
  deleteReminderById,
  deleteTodoById,
  getCrawlJobById,
  getGuildSettings,
  getTopXp,
  isScraperEnabled,
  listAllReminders,
  listAllTodos,
  listBadWords,
  listCrawlJobs,
  listUserWarnings,
  removeBadWord,
  resetUserXp,
  setUserXp,
  toggleTodoById,
  updateCrawlJob,
  upsertGuildSettings,
} from '../../database/db.js';
import { clearAllContexts, DEFAULT_SYSTEM_INSTRUCTION, getContextChannelCount } from '../../services/aiService.js';
import { parseReminderTime, validateMinIntervalCron } from '../../services/cronService.js';
import { getQueueInfo, skipTrack, stopPlayback } from '../../services/musicService.js';
import { scrapeUrl, validateHttpUrl } from '../../services/scraperService.js';
import { requireAuth } from '../middlewares/auth.js';

const VALID_PROVIDERS = new Set(['gemini', 'openai', 'deepseek', 'custom']);

function resolveGuild(client) {
  const guildId = process.env.GUILD_ID || client?.guilds?.cache?.first()?.id || '';
  const guild = guildId ? client?.guilds?.cache?.get(guildId) ?? null : null;
  return { guildId, guild };
}

const failedMemberLookups = new Map();
const fetchedGuildMembersAt = new Map();
const FAILED_LOOKUP_TTL_MS = 5 * 60_000;

function formatMemberOrUser(member, user, fallbackId) {
  if (member) {
    const uname = member.user?.username;
    return uname && member.displayName !== uname ? `${member.displayName} (${uname})` : (member.displayName || uname || fallbackId);
  }
  if (user) {
    return user.globalName && user.globalName !== user.username ? `${user.globalName} (${user.username})` : (user.username || fallbackId);
  }
  return fallbackId;
}

async function resolveMemberNames(client, guild, userIds) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  const names = new Map();
  const canFetch = Boolean(client?.isReady?.());
  const now = Date.now();

  await Promise.all(
    uniqueIds.map(async (userId) => {
      let member = guild?.members?.cache?.get(userId) ?? null;
      let user = member?.user ?? client?.users?.cache?.get(userId) ?? null;

      if (!member && !user && canFetch && (failedMemberLookups.get(userId) ?? 0) <= now) {
        member = (await guild?.members?.fetch?.(userId).catch(() => null)) ?? null;
        if (!member) user = (await client?.users?.fetch?.(userId).catch(() => null)) ?? null;
        if (!member && !user) failedMemberLookups.set(userId, now + FAILED_LOOKUP_TTL_MS);
      }

      names.set(userId, formatMemberOrUser(member, user, userId));
    })
  );

  return names;
}

function sanitizeSettings(s) {
  return {
    guild_id: s.guild_id,
    welcome_channel_id: s.welcome_channel_id || '',
    welcome_message: s.welcome_message ?? 'Chào mừng {user} đã gia nhập **{server}**!',
    default_role_id: s.default_role_id || '',
    default_timeout_minutes: s.default_timeout_minutes || 2,
    ai_mention_enabled: Boolean(s.ai_mention_enabled),
    ai_system_prompt: s.ai_system_prompt ?? DEFAULT_SYSTEM_INSTRUCTION,
    ai_provider: s.ai_provider || 'gemini',
    ai_model: s.ai_model || '',
    ai_base_url: s.ai_base_url || '',
    has_ai_api_key: Boolean(s.ai_api_key),
    scraper_enabled: s.scraper_enabled !== 0,
    badwords_enabled: s.badwords_enabled !== 0,
  };
}

function parseCrawlJobInput(b, isUpdate = false) {
  const out = {};
  const need = (k) => !isUpdate || b[k] !== undefined;

  if (need('name')) {
    const name = String(b.name || '').trim();
    if (!name || name.length > 100) return { error: 'Tên nguồn không hợp lệ (1-100 ký tự).' };
    out.name = name;
  }
  if (need('channel_id')) {
    const channelId = String(b.channel_id || '').trim();
    if (!channelId) return { error: 'Thiếu channel_id nhận tin.' };
    out.channel_id = channelId;
  }
  if (need('url')) {
    const url = validateHttpUrl(b.url);
    if (!url) return { error: 'URL không hợp lệ (chỉ hỗ trợ http:// hoặc https://).' };
    out.url = url;
  }
  if (need('selector')) {
    const selector = String(b.selector || '').trim();
    if (!selector || selector.length > 300) return { error: 'CSS selector không hợp lệ (1-300 ký tự).' };
    out.selector = selector;
  }
  if (need('cron_schedule')) {
    const expr = String(b.cron_schedule || '').trim();
    if (!validateMinIntervalCron(expr, 15)) {
      return { error: 'Chu kỳ cron không hợp lệ hoặc dưới mức tối thiểu 15 phút (VD: */15 * * * *).' };
    }
    out.cron_schedule = expr;
  }
  if (b.is_active !== undefined) {
    out.is_active = Boolean(b.is_active);
  }
  return { data: out };
}

export function createApiRouter(client) {
  const router = Router();
  router.use(requireAuth);

  router.get('/bot-status', async (_req, res) => {
    const { guildId, guild } = resolveGuild(client);
    const online = Boolean(client?.isReady?.());
    const queue = guildId ? getQueueInfo(guildId) : null;
    const xpRows = getTopXp(10);
    const names = await resolveMemberNames(client, guild, xpRows.map((r) => r.user_id));
    const topXp = xpRows.map((r) => ({
      ...r,
      username: names.get(r.user_id) || r.user_id,
    }));

    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();

    res.json({
      online,
      tag: client?.user?.tag || 'Offline',
      avatarUrl: client?.user?.displayAvatarURL?.({ size: 128 }) || null,
      uptimeSeconds: online && client.uptime ? Math.floor(client.uptime / 1000) : 0,
      memoryMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
      heapMb: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
      cpuSeconds: Number(((cpu.user + cpu.system) / 1e6).toFixed(1)),
      memberCount: guild?.memberCount ?? 0,
      pendingReminders: countPendingReminders(),
      aiContextChannels: getContextChannelCount(),
      music: queue
        ? {
            title: queue.current.title,
            author: queue.current.author || '',
            duration: queue.current.duration,
            thumbnail: queue.current.thumbnail || null,
            upcomingCount: queue.upcoming.length,
          }
        : null,
      topXp,
    });
  });

  router.patch('/xp/:userId', (req, res) => {
    const xp = Number(req.body?.xp);
    if (!Number.isFinite(xp) || !Number.isInteger(xp) || xp < 0) {
      return res.status(400).json({ error: 'XP phải là số nguyên không âm (>= 0).' });
    }
    res.json(setUserXp(req.params.userId, xp));
  });

  router.post('/xp/:userId/reset', (req, res) => {
    res.json(resetUserXp(req.params.userId));
  });

  router.get('/settings', async (_req, res) => {
    const { guildId, guild } = resolveGuild(client);
    if (!guildId) return res.status(400).json({ error: 'Thiếu GUILD_ID.' });

    if (guild && client?.isReady?.()) {
      const lastFetch = fetchedGuildMembersAt.get(guildId) ?? 0;
      if (Date.now() - lastFetch > 60_000 && guild.members.cache.size < (guild.memberCount || 0)) {
        await guild.members.fetch().catch(() => null);
        fetchedGuildMembersAt.set(guildId, Date.now());
      }
    }

    const channels = guild
      ? [...guild.channels.cache.values()]
          .filter((c) => c.type === ChannelType.GuildText)
          .sort((a, b) => a.rawPosition - b.rawPosition)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];

    const roles = guild
      ? [...guild.roles.cache.values()]
          .filter((r) => r.id !== guild.id && !r.managed)
          .sort((a, b) => b.position - a.position)
          .map((r) => ({ id: r.id, name: r.name }))
      : [];

    const members = guild
      ? [...guild.members.cache.values()]
          .filter((m) => !m.user.bot)
          .map((m) => ({
            id: m.id,
            name: formatMemberOrUser(m, m.user, m.id),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      : [];

    res.json({
      guildOnline: Boolean(guild),
      settings: sanitizeSettings(getGuildSettings(guildId)),
      channels,
      roles,
      members,
    });
  });

  router.put('/settings', (req, res) => {
    const { guildId } = resolveGuild(client);
    if (!guildId) return res.status(400).json({ error: 'Thiếu GUILD_ID.' });

    const b = req.body ?? {};
    const patch = {};

    if (b.welcome_channel_id !== undefined) patch.welcome_channel_id = String(b.welcome_channel_id || '').trim() || null;
    if (b.default_role_id !== undefined) patch.default_role_id = String(b.default_role_id || '').trim() || null;
    if (b.welcome_message !== undefined) {
      const msg = String(b.welcome_message || '').trim();
      if (msg.length > 1000) return res.status(400).json({ error: 'Lời chào tối đa 1000 ký tự.' });
      patch.welcome_message = msg || null;
    }
    if (b.default_timeout_minutes !== undefined) {
      const mins = Number(b.default_timeout_minutes);
      if (!Number.isInteger(mins) || mins < 1 || mins > 40320) {
        return res.status(400).json({ error: 'Thời gian timeout mặc định phải từ 1 đến 40320 phút.' });
      }
      patch.default_timeout_minutes = mins;
    }
    if (b.ai_mention_enabled !== undefined) patch.ai_mention_enabled = Boolean(b.ai_mention_enabled);
    if (b.badwords_enabled !== undefined) patch.badwords_enabled = Boolean(b.badwords_enabled);
    if (b.ai_system_prompt !== undefined) {
      const prompt = String(b.ai_system_prompt || '').trim();
      if (prompt.length > 4000) return res.status(400).json({ error: 'System Prompt tối đa 4000 ký tự.' });
      patch.ai_system_prompt = prompt || null;
    }
    if (b.ai_provider !== undefined) {
      const provider = String(b.ai_provider).trim().toLowerCase();
      if (!VALID_PROVIDERS.has(provider)) {
        return res.status(400).json({ error: 'Nhà cung cấp AI không hợp lệ.' });
      }
      patch.ai_provider = provider;
    }
    if (b.ai_model !== undefined) {
      const model = String(b.ai_model || '').trim();
      if (model.length > 200) return res.status(400).json({ error: 'Tên model tối đa 200 ký tự.' });
      patch.ai_model = model || null;
    }
    if (b.ai_base_url !== undefined) {
      const urlRaw = String(b.ai_base_url || '').trim();
      if (urlRaw) {
        try {
          const parsed = new URL(urlRaw);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('invalid');
        } catch {
          return res.status(400).json({ error: 'Base URL phải bắt đầu bằng http:// hoặc https://.' });
        }
      }
      patch.ai_base_url = urlRaw || null;
    }
    const effectiveProvider = patch.ai_provider ?? getGuildSettings(guildId).ai_provider;
    const effectiveBaseUrl = patch.ai_base_url !== undefined ? patch.ai_base_url : getGuildSettings(guildId).ai_base_url;
    if (effectiveProvider === 'custom' && !effectiveBaseUrl) {
      return res.status(400).json({ error: 'Nhà cung cấp Custom yêu cầu Base URL hợp lệ.' });
    }
    if (b.clear_ai_api_key === true) {
      patch.ai_api_key = null;
    } else if (typeof b.ai_api_key === 'string' && b.ai_api_key.trim()) {
      patch.ai_api_key = b.ai_api_key.trim();
    }

    const updated = upsertGuildSettings(guildId, patch);
    res.json({ settings: sanitizeSettings(updated) });
  });

  router.get('/badwords', (_req, res) => {
    const { guildId } = resolveGuild(client);
    res.json({
      badwords_enabled: guildId ? getGuildSettings(guildId).badwords_enabled !== 0 : true,
      items: guildId ? listBadWords(guildId) : [],
    });
  });

  router.post('/badwords/toggle', (req, res) => {
    const { guildId } = resolveGuild(client);
    if (!guildId) return res.status(400).json({ error: 'Thiếu GUILD_ID.' });
    if (typeof req.body?.enabled !== 'boolean') {
      return res.status(400).json({ error: 'Trường enabled phải là boolean (true/false).' });
    }
    const updated = upsertGuildSettings(guildId, { badwords_enabled: req.body.enabled ? 1 : 0 });
    res.json({ badwords_enabled: updated.badwords_enabled !== 0 });
  });

  router.post('/badwords', (req, res) => {
    const { guildId } = resolveGuild(client);
    if (!guildId) return res.status(400).json({ error: 'Thiếu GUILD_ID.' });
    const word = String(req.body?.word || '').trim();
    if (!word || word.length > 100) {
      return res.status(400).json({ error: 'Từ cấm phải từ 1 đến 100 ký tự.' });
    }
    const result = addBadWord(guildId, word);
    if (result.error === 'invalid') return res.status(400).json({ error: 'Từ cấm không hợp lệ sau chuẩn hóa.' });
    if (result.error === 'duplicate') return res.status(409).json({ error: 'Từ cấm đã tồn tại trong danh sách.' });
    res.status(201).json(result.item);
  });

  router.delete('/badwords/:id', (req, res) => {
    const { guildId } = resolveGuild(client);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'ID không hợp lệ.' });
    if (!removeBadWord(guildId, id)) return res.status(404).json({ error: 'Không tìm thấy từ cấm.' });
    res.json({ deleted: true });
  });

  router.get('/warnings', async (_req, res) => {
    const { guildId, guild } = resolveGuild(client);
    const rows = guildId ? listUserWarnings(guildId) : [];
    const names = await resolveMemberNames(client, guild, rows.map((w) => w.user_id));
    const items = rows.map((w) => {
      const member = guild?.members?.cache?.get(w.user_id);
      const disabledUntil = member?.communicationDisabledUntilTimestamp;
      return {
        ...w,
        username: names.get(w.user_id) || w.user_id,
        timed_out_until: disabledUntil && disabledUntil > Date.now() ? disabledUntil : null,
      };
    });
    res.json({ items });
  });

  router.post('/warnings/:userId/clear', async (req, res) => {
    const { guildId, guild } = resolveGuild(client);
    const userId = req.params.userId;
    const warningCleared = clearUserWarning(guildId, userId);

    let timeoutCleared = false;
    let note = warningCleared ? 'Đã xóa cảnh báo.' : 'Không có cảnh báo đang lưu.';
    if (guild) {
      const member = await guild.members.fetch(userId).catch(() => null);
      if (member?.isCommunicationDisabled()) {
        try {
          await member.timeout(null, 'Gỡ timeout từ Web Dashboard');
          timeoutCleared = true;
          note = 'Đã xóa cảnh báo và gỡ Timeout trên Discord.';
        } catch (err) {
          note = `Đã xóa cảnh báo trong DB, nhưng không gỡ được Timeout Discord: ${err.message}`;
        }
      }
    }
    res.json({ warningCleared, timeoutCleared, note });
  });

  router.get('/reminders', async (_req, res) => {
    const { guild } = resolveGuild(client);
    const rows = listAllReminders();
    const names = await resolveMemberNames(client, guild, rows.map((r) => r.user_id));
    const items = rows.map((r) => ({
      ...r,
      username: names.get(r.user_id) || r.user_id,
      channel_name: guild?.channels?.cache?.get(r.channel_id)?.name || r.channel_id,
    }));
    res.json({ items });
  });

  router.post('/reminders', (req, res) => {
    const userId = String(req.body?.user_id || '').trim();
    const channelId = String(req.body?.channel_id || '').trim();
    const message = String(req.body?.message || '').trim();
    const timeRaw = String(req.body?.time || '').trim();

    if (!userId || !channelId || !message || message.length > 500 || !timeRaw) {
      return res.status(400).json({ error: 'Thiếu user_id, channel_id, thời gian hoặc nội dung (<= 500 ký tự).' });
    }
    const remindAt = parseReminderTime(timeRaw) ?? (Date.parse(timeRaw.replace('T', ' ')) || null);
    if (!remindAt || remindAt <= Date.now()) {
      return res.status(400).json({ error: 'Thời gian không hợp lệ hoặc nằm ở quá khứ (vd: 10m, 14:30, 2026-12-25 09:00).' });
    }
    res.status(201).json(createReminder(userId, channelId, message, remindAt));
  });

  router.delete('/reminders/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'ID không hợp lệ.' });
    if (!deleteReminderById(id)) return res.status(404).json({ error: 'Không tìm thấy nhắc lịch.' });
    res.json({ deleted: true });
  });

  router.get('/todos', async (_req, res) => {
    const { guild } = resolveGuild(client);
    const rows = listAllTodos();
    const names = await resolveMemberNames(client, guild, rows.map((t) => t.user_id));
    const items = rows.map((t) => ({
      ...t,
      username: names.get(t.user_id) || t.user_id,
    }));
    res.json({ items });
  });

  router.post('/todos', (req, res) => {
    const userId = String(req.body?.user_id || '').trim();
    const task = String(req.body?.task || '').trim();
    if (!userId || !task || task.length > 300) {
      return res.status(400).json({ error: 'Thiếu user_id hoặc nội dung việc (<= 300 ký tự).' });
    }
    res.status(201).json(addTodo(userId, task));
  });

  router.patch('/todos/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || typeof req.body?.is_done !== 'boolean') {
      return res.status(400).json({ error: 'ID hoặc trạng thái is_done không hợp lệ.' });
    }
    if (!toggleTodoById(id, req.body.is_done)) return res.status(404).json({ error: 'Không tìm thấy công việc.' });
    res.json({ updated: true });
  });

  router.delete('/todos/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'ID không hợp lệ.' });
    if (!deleteTodoById(id)) return res.status(404).json({ error: 'Không tìm thấy công việc.' });
    res.json({ deleted: true });
  });

  router.post('/ai/clear-context', (_req, res) => {
    res.json({ clearedChannels: clearAllContexts() });
  });

  router.post('/music/skip', (_req, res) => {
    const { guildId } = resolveGuild(client);
    const skipped = guildId ? skipTrack(guildId) : null;
    res.json({ skipped: Boolean(skipped), title: skipped?.title || null });
  });

  router.post('/music/stop', (_req, res) => {
    const { guildId } = resolveGuild(client);
    res.json({ stopped: guildId ? stopPlayback(guildId) : false });
  });

  router.post('/scraper/toggle', (req, res) => {
    const { guildId } = resolveGuild(client);
    if (!guildId) return res.status(400).json({ error: 'Thiếu GUILD_ID.' });
    const nextEnabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : !isScraperEnabled(guildId);
    const updated = upsertGuildSettings(guildId, { scraper_enabled: nextEnabled ? 1 : 0 });
    res.json({ scraper_enabled: updated.scraper_enabled !== 0 });
  });

  router.get('/scraper/jobs', (_req, res) => {
    const { guildId } = resolveGuild(client);
    res.json({
      scraper_enabled: isScraperEnabled(guildId),
      items: listCrawlJobs(),
    });
  });

  router.post('/scraper/jobs', (req, res) => {
    const parsed = parseCrawlJobInput(req.body ?? {}, false);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const item = createCrawlJob(parsed.data);
    res.status(201).json({ item });
  });

  router.put('/scraper/jobs/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'ID job không hợp lệ.' });
    const parsed = parseCrawlJobInput(req.body ?? {}, true);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const item = updateCrawlJob(id, parsed.data);
    if (!item) return res.status(404).json({ error: 'Không tìm thấy crawl job.' });
    res.json({ item });
  });

  router.delete('/scraper/jobs/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'ID job không hợp lệ.' });
    if (!deleteCrawlJob(id)) return res.status(404).json({ error: 'Không tìm thấy crawl job.' });
    res.json({ deleted: true });
  });

  async function runScraperPreview(guildId, url, selector) {
    const result = await scrapeUrl(url, selector, { guildId });
    return {
      ok: result.ok,
      disabled: Boolean(result.disabled),
      url: result.url || url,
      title: result.title || '',
      selector,
      count: result.items?.length ?? 0,
      preview: result.preview || '',
      items: result.items || [],
      hash: result.hash || null,
      error: result.error || null,
    };
  }

  router.post('/scraper/preview', async (req, res) => {
    const url = validateHttpUrl(req.body?.url);
    const selector = String(req.body?.selector || '').trim();
    if (!url) return res.status(400).json({ error: 'URL không hợp lệ (chỉ hỗ trợ http:// hoặc https://).' });
    if (!selector) return res.status(400).json({ error: 'Vui lòng nhập CSS selector cần kiểm tra.' });
    const { guildId } = resolveGuild(client);
    res.json(await runScraperPreview(guildId, url, selector));
  });

  router.post('/scraper/jobs/:id/test', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'ID job không hợp lệ.' });
    const job = getCrawlJobById(id);
    if (!job) return res.status(404).json({ error: 'Không tìm thấy crawl job.' });

    const testUrl = req.body?.url ? validateHttpUrl(req.body.url) : job.url;
    const testSelector = req.body?.selector !== undefined ? String(req.body.selector || '').trim() : job.selector;
    if (!testUrl) return res.status(400).json({ error: 'URL không hợp lệ (chỉ hỗ trợ http:// hoặc https://).' });
    if (!testSelector) return res.status(400).json({ error: 'CSS selector không được để trống.' });

    const { guildId } = resolveGuild(client);
    res.json(await runScraperPreview(guildId, testUrl, testSelector));
  });

  return router;
}
