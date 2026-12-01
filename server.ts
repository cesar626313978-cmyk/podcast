import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { fetchAndParseRSS } from './api/rss.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Stateless RSS Proxy endpoint (supports both /api/rss and /podcasts/api/rss)
  const rssHandler = async (req: express.Request, res: express.Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    const url = req.query.url;
    if (!url || typeof url !== 'string') {
      res.status(400).json({
        error: 'Falta el parámetro ?url= con la dirección del feed RSS',
        status: 400,
        url: null,
      });
      return;
    }

    try {
      const data = await fetchAndParseRSS(url);
      res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=1800');
      res.status(200).json(data);
    } catch (err: unknown) {
      const errObj = err as { status?: number; url?: string; message?: string };
      const upstreamStatus = typeof errObj?.status === 'number' ? errObj.status : 502;
      const failedUrl = errObj?.url || url;
      const errorMessage =
        err instanceof Error ? err.message : 'Error al procesar el feed RSS';

      console.error(
        `[AudioCar RSS Proxy Error] status=${upstreamStatus} url=${failedUrl} message=${errorMessage}`
      );

      const responseStatus =
        upstreamStatus === 422 || upstreamStatus === 400 ? upstreamStatus : 502;

      res.status(responseStatus).json({
        error: errorMessage,
        status: upstreamStatus,
        url: failedUrl,
      });
    }
  };

  app.get('/api/rss', rssHandler);
  app.get('/podcasts/api/rss', rssHandler);

  // Optional iTunes Search proxy fallback in case client browser blocks direct calls
  const itunesHandler = async (req: express.Request, res: express.Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const term = typeof req.query.term === 'string' ? req.query.term : '';
    const limit = typeof req.query.limit === 'string' ? req.query.limit : '15';
    if (!term.trim()) {
      res.json({ resultCount: 0, results: [] });
      return;
    }
    try {
      const apiUrl = `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=${encodeURIComponent(limit)}&term=${encodeURIComponent(term)}`;
      const response = await fetch(apiUrl, {
        headers: { 'User-Agent': 'AudioCar-Podcasts/1.0' },
      });
      const data = await response.json();
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Error al consultar iTunes Search API',
      });
    }
  };

  app.get('/api/itunes', itunesHandler);
  app.get('/podcasts/api/itunes', itunesHandler);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use('/podcasts', express.static(distPath));
    app.use('/', express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AudioCar Podcasts running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
