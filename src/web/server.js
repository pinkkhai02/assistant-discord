import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiRouter } from './routes/api.js';
import { createPagesRouter } from './routes/pages.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function createWebApp(client) {
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', join(__dirname, 'views'));

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(express.static(join(__dirname, 'public')));

  app.use('/api', createApiRouter(client));
  app.use('/', createPagesRouter());

  app.use((err, req, res, _next) => {
    console.error('Web Dashboard error:', err);
    if (req.originalUrl.startsWith('/api/')) {
      return res.status(500).json({ error: 'Lỗi máy chủ nội bộ.' });
    }
    res.status(500).send('Đã xảy ra lỗi hệ thống.');
  });

  return app;
}

export function startWebServer(client) {
  const port = Number(process.env.DASHBOARD_PORT) || 3000;
  const app = createWebApp(client);
  return app.listen(port, () => {
    console.log(`Web Dashboard listening on http://localhost:${port}`);
  });
}
