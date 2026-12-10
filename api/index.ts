import 'dotenv/config';
import express from 'express';
import { initDb } from '../server/db';
import { createApiRouter } from '../server/routes';

const app = express();
app.set('trust proxy', 1);

app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

let dbReadyPromise: Promise<void> | null = null;

function ensureDbReady(): Promise<void> {
  if (!dbReadyPromise) {
    dbReadyPromise = initDb().catch((err) => {
      console.error('Database initialization error (using fallback if available):', err);
    });
  }
  return dbReadyPromise;
}

app.use((req, _res, next) => {
  if (!req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? req.url : `/${req.url}`}`;
  }
  next();
});

app.use('/api', async (req, _res, next) => {
  if (req.path === '/health') return next();
  await ensureDbReady();
  next();
});

app.use('/api', createApiRouter());

export default app;
