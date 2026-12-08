import { loadEnvFile } from 'node:process';
import express from 'express';
import { handler } from './api.ts';
try { loadEnvFile('.env.local'); } catch { /* API fails closed until setup. */ }
const app = express();
app.disable('x-powered-by');
app.use('/api', (req, res) => handler(req, res));
const productionPreview = process.argv.includes('--production');
if (productionPreview) {
  app.use(express.static('dist'));
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: 'dist' }));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  // Never let Vite expose the server catalog, local secrets, or private-media directory.
  app.use((req, res, next) => {
    const pathname = decodeURIComponent(req.path);
    if (/(^|\/)(server|api|scripts|tests|private-media|\.env[^/]*)(\/|$)/i.test(pathname) || pathname.includes('/@fs/')) return void res.status(404).end();
    next();
  });
  app.use(vite.middlewares);
}
app.listen(5173, '127.0.0.1', () => console.log(`\n  ARLIX is ready at http://127.0.0.1:5173${productionPreview ? ' (production build)' : ''}\n`));
