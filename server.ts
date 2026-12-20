import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  // Agmarknet / data.gov.in optional server-side market price proxy
  // Never fabricates live prices when DATA_GOV_API_KEY is not configured.
  app.get('/api/market-prices', async (req, res) => {
    const apiKey = process.env.DATA_GOV_API_KEY;
    if (!apiKey) {
      res.status(200).json({
        configured: false,
        source: 'none',
        message:
          'Agmarknet API (DATA_GOV_API_KEY) is not configured on this server. Add DATA_GOV_API_KEY in environment secrets or update verified daily rates manually in the Admin Panel.',
        records: [],
      });
      return;
    }

    const state = String(req.query.state || 'Gujarat').slice(0, 60);
    const commodity = req.query.commodity ? String(req.query.commodity).slice(0, 60) : '';
    const resourceId =
      process.env.AGMARKNET_RESOURCE_ID || '9ef84268-d588-465a-a308-a864a43d0070';

    try {
      const url = new URL(`https://api.data.gov.in/resource/${resourceId}`);
      url.searchParams.set('api-key', apiKey);
      url.searchParams.set('format', 'json');
      url.searchParams.set('limit', '50');
      url.searchParams.set('filters[state]', state);
      if (commodity) {
        url.searchParams.set('filters[commodity]', commodity);
      }

      const response = await fetch(url.toString());
      if (!response.ok) {
        res.status(502).json({
          configured: true,
          source: 'agmarknet',
          message: `Upstream Agmarknet API responded with HTTP ${response.status}.`,
          records: [],
        });
        return;
      }

      const data = await response.json();
      res.json({
        configured: true,
        source: 'agmarknet',
        updatedAt: new Date().toISOString(),
        records: Array.isArray(data?.records) ? data.records : [],
      });
    } catch {
      res.status(502).json({
        configured: true,
        source: 'agmarknet',
        message: 'Unable to reach Agmarknet upstream service.',
        records: [],
      });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adarsh Traders server running on http://localhost:${PORT}`);
  });
}

void startServer();
