import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSitemapXml,
  fetchActivityByIdFromSheet,
  fetchPublishedArticleBySlugFromSheet,
  fetchPublishedArticlesFromSheet,
  injectActivityMetaIntoHtml,
  injectArticleMetaIntoHtml,
  resolveSafeOrigin
} from './server/articleSeo.ts';
import { createGptHwRouter } from './server/gptHw/router.ts';
import { createQrAttendanceRouter } from './server/qrAttendance/router.ts';
import { createDriveAudioRouter } from './server/driveAudio.ts';
import { createDriveImageRouter } from './server/driveImage.ts';
import { createMaterialSubmissionsRouter } from './server/materialSubmissions/router.ts';
import { createEmagazineRouter } from './server/emagazine/router.ts';
import drivePdfHandler from './api/drive-pdf.ts';
import articleImageProxyHandler from './api/article-image-proxy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getRequestOrigin(req: Request): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host) {
    return resolveSafeOrigin(`${proto}://${host}`);
  }
  return resolveSafeOrigin(null);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  let viteServer: any = null;
  const distDir = path.resolve(__dirname, 'dist');
  const devIndexPath = path.resolve(__dirname, 'index.html');
  const prodIndexPath = path.resolve(distDir, 'index.html');

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ...(disableHmr ? { ws: false } : {})
      },
      appType: 'custom'
    });
  }

  async function renderBaseHtml(url: string): Promise<string> {
    if (!IS_PROD && viteServer) {
      const template = await fs.readFile(devIndexPath, 'utf-8');
      return await viteServer.transformIndexHtml(url, template);
    }
    return await fs.readFile(prodIndexPath, 'utf-8');
  }

  // Dynamic XML Sitemap for search engine indexing
  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    try {
      const origin = getRequestOrigin(req);
      const articles = await fetchPublishedArticlesFromSheet();
      const xml = buildSitemapXml(origin, articles);
      res.status(200);
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(xml);
    } catch {
      const xml = buildSitemapXml(getRequestOrigin(req), []);
      res.status(200).type('application/xml').send(xml);
    }
  });

  // Crawler-friendly Open Graph / Twitter Card / JSON-LD HTML for /artikel/:slug
  app.get('/artikel/:slug', async (req: Request, res: Response) => {
    try {
      const rawSlug = String(req.params.slug || '').trim();
      const origin = getRequestOrigin(req);
      const [baseHtml, article] = await Promise.all([
        renderBaseHtml(req.originalUrl),
        fetchPublishedArticleBySlugFromSheet(rawSlug)
      ]);
      const html = injectArticleMetaIntoHtml(baseHtml, article, origin);
      res.status(200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.send(html);
    } catch {
      const fallbackHtml = await renderBaseHtml('/');
      res.status(200).type('text/html').send(fallbackHtml);
    }
  });

  // Crawler-friendly metadata for /artikel listing page
  app.get('/artikel', async (req: Request, res: Response) => {
    try {
      const origin = getRequestOrigin(req);
      const baseHtml = await renderBaseHtml(req.originalUrl);
      const html = injectArticleMetaIntoHtml(baseHtml, null, origin);
      res.status(200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.send(html);
    } catch {
      const fallbackHtml = await renderBaseHtml('/');
      res.status(200).type('text/html').send(fallbackHtml);
    }
  });

  // Crawler-friendly Open Graph thumbnail & metadata for /kegiatan?id=...
  app.get('/kegiatan', async (req: Request, res: Response) => {
    try {
      const rawId = String(req.query.id || req.query.kegiatan || req.query.activityId || '').trim();
      const origin = getRequestOrigin(req);
      const [baseHtml, activity] = await Promise.all([
        renderBaseHtml(req.originalUrl),
        rawId ? fetchActivityByIdFromSheet(rawId) : Promise.resolve(null)
      ]);
      const html = injectActivityMetaIntoHtml(baseHtml, activity, origin, rawId);
      res.status(200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.send(html);
    } catch {
      const fallbackHtml = await renderBaseHtml('/');
      res.status(200).type('text/html').send(fallbackHtml);
    }
  });

  // GPT HW AI Knowledge Assistant API routes
  app.use('/api/gpt-hw', createGptHwRouter());

  // Digital Member Card & QR Event Attendance API routes
  app.use('/api/qr-attendance', createQrAttendanceRouter());

  // Google Drive Audio streaming & download proxy
  app.use('/api/drive-audio', createDriveAudioRouter());

  // Google Drive Image proxy for CORS-safe certificate master templates
  app.use('/api/drive-image', createDriveImageRouter());

  // Member Material Submissions & Admin Review API routes
  app.use('/api/material-submissions', createMaterialSubmissionsRouter());

  // E-Majalah Google Drive PDF Proxy & Sync routes
  app.use('/api/emagazine', createEmagazineRouter());
  app.get('/api/drive-pdf', (req: Request, res: Response) => {
    void drivePdfHandler(req, res);
  });
  app.get('/api/article-image-proxy', (req: Request, res: Response) => {
    void articleImageProxyHandler(req, res);
  });

  // Mount Vite middleware in dev or static built assets in production
  if (!IS_PROD && viteServer) {
    if (disableHmr) {
      app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          const transformed = await viteServer.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const patchedCode = transformed.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket connection disabled when DISABLE_HMR=true */'
          );
          res.status(200);
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.send(patchedCode);
        } catch {
          next();
        }
      });
    }
    app.use(viteServer.middlewares);
  } else {
    app.use(express.static(distDir, { index: false }));
  }

  // SPA fallback for all other routes
  app.get('*', async (req: Request, res: Response) => {
    try {
      const html = await renderBaseHtml(req.originalUrl);
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    } catch (err) {
      if (!IS_PROD && viteServer) {
        viteServer.ssrFixStacktrace(err as Error);
      }
      res.status(500).send('Terjadi kesalahan saat memuat halaman.');
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[SATU HW] Server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer();
