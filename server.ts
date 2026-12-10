import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { initDb } from './server/db';
import { createApiRouter } from './server/routes';

const IS_PROD = process.env.NODE_ENV === 'production';

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--port=')) {
      const n = Number(a.slice('--port='.length));
      if (Number.isFinite(n) && n > 0) return n;
    } else if ((a === '--port' || a === '-p') && args[i + 1]) {
      const n = Number(args[i + 1]);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (IS_PROD && Number.isFinite(envPort) && envPort > 0) {
    return envPort;
  }
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort && envPort !== 8080) {
    return envPort;
  }
  return Number(process.env.DEFAULT_APP_PORT) || 3000;
}

function resolveHost(): string {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--host=')) {
      return a.slice('--host='.length) || '0.0.0.0';
    } else if (a === '--host' && args[i + 1]) {
      return args[i + 1] || '0.0.0.0';
    }
  }
  return '0.0.0.0';
}

const PORT = resolvePort();
const HOST = resolveHost();

async function bootstrap() {
  const dbReadyPromise = initDb().catch((err) => {
    console.error('Database initialization error (using fallback if available):', err);
  });

  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '6mb' }));
  app.use(express.urlencoded({ extended: true, limit: '6mb' }));

  // Ensure DB initialization finishes before handling stateful /api requests,
  // while allowing /api/health to respond immediately once the server is listening.
  app.use('/api', async (req, _res, next) => {
    if (req.path === '/health') return next();
    await dbReadyPromise;
    next();
  });

  // Mount backend API routes first
  app.use('/api', createApiRouter());

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled,
        ws: hmrEnabled ? { server: httpServer } : false,
        watch: hmrEnabled ? {} : null,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();
        const code = hmrEnabled
          ? result.code.replace(
              'transport.connect(createHMRHandler(handleMessage));',
              'Promise.resolve(transport.connect(createHMRHandler(handleMessage))).catch(() => {});'
            )
          : result.code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR disabled */'
              )
              .replace(
                'throw new SendBeforeConnectError("send was called before connect");',
                'return;'
              )
              .replace(
                'throw new SendBeforeConnectError("invoke was called before connect");',
                'return;'
              );
        res
          .status(200)
          .set({
            'Content-Type': 'text/javascript; charset=utf-8',
            'Cache-Control': 'no-cache',
          })
          .end(code);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf8');
        const rawHtml = await vite.transformIndexHtml(req.originalUrl, template);
        const html = hmrEnabled
          ? rawHtml
          : rawHtml.replace(
              /<script id="vite-plugin-pwa:register-dev-sw"[\s\S]*?<\/script>\s*/i,
              ''
            );
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`GanacsiPro server running on http://${HOST}:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start GanacsiPro server:', err);
  process.exit(1);
});
