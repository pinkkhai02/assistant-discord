import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'dashboard_session';
const SESSION_TTL_MS = 24 * 60 * 60_000;
const sessions = new Map();

function sha256(str) {
  return createHash('sha256').update(String(str)).digest();
}

export function isDashboardConfigured() {
  return Boolean(process.env.DASHBOARD_PASSWORD?.trim());
}

export function verifyDashboardPassword(input) {
  const expected = process.env.DASHBOARD_PASSWORD?.trim();
  if (!expected || typeof input !== 'string') return false;
  return timingSafeEqual(sha256(input), sha256(expected));
}

export function createSession(nowMs = Date.now()) {
  const token = randomBytes(32).toString('hex');
  sessions.set(token, nowMs + SESSION_TTL_MS);
  return token;
}

export function isValidSession(token, nowMs = Date.now()) {
  if (!token) return false;
  const expiresAt = sessions.get(token);
  if (!expiresAt) return false;
  if (expiresAt <= nowMs) {
    sessions.delete(token);
    return false;
  }
  return true;
}

export function destroySession(token) {
  if (token) sessions.delete(token);
}

export function parseCookie(header, name = SESSION_COOKIE) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function requireAuth(req, res, next) {
  const isApi = req.originalUrl.startsWith('/api/');
  if (!isDashboardConfigured()) {
    if (isApi) return res.status(503).json({ error: 'Chưa cấu hình DASHBOARD_PASSWORD trong .env.' });
    return res.redirect('/login?error=unconfigured');
  }

  const token = parseCookie(req.headers.cookie);
  if (!isValidSession(token)) {
    if (isApi) return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' });
    return res.redirect('/login');
  }
  next();
}
