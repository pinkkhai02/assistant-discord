import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import { isScraperEnabled } from '../database/db.js';
import { askPrompt } from './aiService.js';

export const READ_COOLDOWN_MS = 10_000;
export const CRON_JOB_GAP_MS = 5_000;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_HTML_CHARS = 1_000_000;

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
};

let lastReadAt = 0;

export function resetReadCooldown() {
  lastReadAt = 0;
}

export function checkReadCooldown(nowMs = Date.now()) {
  const elapsed = nowMs - lastReadAt;
  if (lastReadAt > 0 && elapsed < READ_COOLDOWN_MS) {
    return { allowed: false, waitSeconds: Math.ceil((READ_COOLDOWN_MS - elapsed) / 1000) };
  }
  return { allowed: true, waitSeconds: 0 };
}

export function validateHttpUrl(raw) {
  try {
    const parsed = new URL(String(raw || '').trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function collapseWs(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function hashText(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/**
 * Fetches and extracts clean text or CSS-selector items from a webpage.
 * Fails immediately when global `scraper_enabled` is turned off.
 */
export async function scrapeUrl(rawUrl, selector = '', opts = {}) {
  const { guildId, fetchFn = fetch, maxTextChars = 8000 } = opts;

  if (!isScraperEnabled(guildId)) {
    return { ok: false, disabled: true, error: 'Chức năng cào dữ liệu (scraper_enabled) hiện đang tắt.' };
  }

  const url = validateHttpUrl(rawUrl);
  if (!url) {
    return { ok: false, error: 'URL không hợp lệ (chỉ hỗ trợ http:// hoặc https://).' };
  }

  let res;
  try {
    res = await fetchFn(url, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    const msg = err?.name === 'TimeoutError' ? 'Hết thời gian chờ (timeout 10s).' : err?.message || 'Lỗi kết nối.';
    return { ok: false, error: `Không tải được trang web: ${msg}` };
  }

  if (!res.ok) {
    return { ok: false, error: `Trang web trả về mã lỗi HTTP ${res.status}.` };
  }

  const rawHtml = (await res.text()).slice(0, MAX_HTML_CHARS);
  const $ = cheerio.load(rawHtml);
  const title = collapseWs($('title').first().text());
  const cleanSelector = String(selector || '').trim();

  if (cleanSelector) {
    const items = [];
    $(cleanSelector).each((_, el) => {
      if (items.length >= 10) return false;
      const node = $(el);
      const text = collapseWs(node.text());
      if (!text) return;
      const rawHref = node.attr('href') || node.find('a[href]').first().attr('href') || '';
      let href = null;
      if (rawHref) {
        try {
          href = new URL(rawHref, url).href;
        } catch {
          href = null;
        }
      }
      items.push({ text, href });
    });

    if (items.length === 0) {
      return { ok: false, url, title, selector: cleanSelector, items: [], preview: '', error: 'Không tìm thấy nội dung khớp CSS selector.' };
    }

    const top = items[0];
    const hash = hashText(`${top.text}|${top.href || ''}`);
    const preview = items.map((it, i) => `${i + 1}. ${it.text}${it.href ? ` (${it.href})` : ''}`).join('\n');
    return { ok: true, url, title, selector: cleanSelector, items, top, preview, hash };
  }

  $('script, style, noscript, iframe, svg, nav, footer').remove();
  const rootText = collapseWs($('article, main').first().text()) || collapseWs($('body').text());
  if (!rootText) {
    return { ok: false, url, title, error: 'Trang web không có nội dung văn bản đọc được.' };
  }

  const text = rootText.slice(0, maxTextChars);
  return { ok: true, url, title, text, hash: hashText(text) };
}

/**
 * Enforces manual /read cooldown (10s), scrapes article text, and summarizes 5 key points via AI.
 */
export async function summarizeUrl(rawUrl, opts = {}) {
  const nowMs = opts.nowMs ?? Date.now();
  if (!isScraperEnabled(opts.guildId)) {
    return { ok: false, disabled: true, error: 'Chức năng cào dữ liệu (scraper_enabled) hiện đang tắt.' };
  }

  const cd = checkReadCooldown(nowMs);
  if (!cd.allowed) {
    return { ok: false, cooldown: true, error: `Vui lòng đợi ${cd.waitSeconds} giây trước khi dùng /read tiếp để tránh bị chặn IP.` };
  }

  const scraped = await scrapeUrl(rawUrl, '', opts);
  if (!scraped.ok) return scraped;

  // Record cooldown timestamp only after an actual HTTP fetch ran
  lastReadAt = nowMs;

  const prompt = `Hãy đọc nội dung trang web sau (${scraped.title || scraped.url}) và tóm tắt đúng 5 ý chính ngắn gọn, rõ ràng bằng tiếng Việt:\n\n${scraped.text}`;
  const summary = await askPrompt(prompt, opts);
  return { ok: true, url: scraped.url, title: scraped.title, summary };
}
