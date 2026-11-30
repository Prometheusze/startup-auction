import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { hydrateFromSupabase } from './server/db.ts';
import { RealtimeHub } from './server/realtimeHub.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { participantRouter, publicRouter } from './server/routes/participantRoutes.ts';
import { getSupabaseStatus } from './server/supabase.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function bootstrap(): Promise<void> {
  await hydrateFromSupabase();

  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // API routes
  app.get('/api/health', (_req, res) => {
    const supabase = getSupabaseStatus();
    res.json({
      ok: true,
      serverNow: Date.now(),
      storage: supabase.connected ? 'supabase+sqlite' : 'local-sqlite',
      supabaseConfigured: supabase.configured,
      ...(supabase.lastError ? { supabaseMessage: supabase.lastError } : {}),
    });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/participant', participantRouter);

  // Unknown API route returns JSON 404 instead of SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const server = http.createServer(app);
  const hub = new RealtimeHub(server);

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Startup Auction | E-Summit 2026 Live Quiz Server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    hub.close();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
