import { Router } from 'express';
import {
  createSession,
  destroySession,
  isDashboardConfigured,
  isValidSession,
  parseCookie,
  requireAuth,
  SESSION_COOKIE,
  verifyDashboardPassword,
} from '../middlewares/auth.js';

export function createPagesRouter() {
  const router = Router();

  router.get('/login', (req, res) => {
    if (isDashboardConfigured() && isValidSession(parseCookie(req.headers.cookie))) {
      return res.redirect('/');
    }
    const error = req.query.error === 'unconfigured'
      ? 'Chưa cấu hình DASHBOARD_PASSWORD trong tệp .env.'
      : null;
    res.render('login', { title: 'Đăng nhập', error });
  });

  router.post('/login', (req, res) => {
    if (!isDashboardConfigured()) {
      return res.status(503).render('login', {
        title: 'Đăng nhập',
        error: 'Chưa cấu hình DASHBOARD_PASSWORD trong tệp .env.',
      });
    }
    const password = req.body?.password;
    if (!verifyDashboardPassword(password)) {
      return res.status(401).render('login', {
        title: 'Đăng nhập',
        error: 'Mật khẩu không chính xác.',
      });
    }
    const token = createSession();
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    });
    res.redirect('/');
  });

  router.post('/logout', (req, res) => {
    destroySession(parseCookie(req.headers.cookie));
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.redirect('/login');
  });

  router.get('/', requireAuth, (_req, res) => res.render('dashboard', { title: 'Tổng quan', active: 'dashboard' }));
  router.get('/settings', requireAuth, (_req, res) => res.render('settings', { title: 'Cấu hình & Auto-Mod', active: 'settings' }));
  router.get('/productivity', requireAuth, (_req, res) => res.render('productivity', { title: 'Nhắc lịch & To-do', active: 'productivity' }));
  router.get('/ai-music', requireAuth, (_req, res) => res.render('ai-music', { title: 'AI & Nhạc', active: 'ai-music' }));
  router.get('/scraper', requireAuth, (_req, res) => res.render('scraper', { title: 'Cào dữ liệu (Scraper)', active: 'scraper' }));

  return router;
}
