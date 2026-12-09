import express from 'express';
import { createGptHwRouter } from '../server/gptHw/router.ts';

const app = express();
app.disable('x-powered-by');
app.use('/api/gpt-hw', createGptHwRouter());
app.use('/', createGptHwRouter());

export default function handler(req: any, res: any) {
  // Support Vercel rewrite ?__path=... by normalizing req.url to /<subpath>
  try {
    const rawSubPath = req?.query?.__path;
    if (rawSubPath !== undefined) {
      const subPath = Array.isArray(rawSubPath) ? rawSubPath.join('/') : String(rawSubPath || '');
      const cleanPath = subPath.replace(/^\/+/, '');
      const u = new URL(req.url || '/', 'http://localhost');
      u.searchParams.delete('__path');
      const qs = u.searchParams.toString();
      req.url = `/${cleanPath}${qs ? `?${qs}` : ''}`;
    }
  } catch {
    // keep original req.url
  }

  // Vercel pre-parses req.body; mark req._body so Express express.json() won't hang or overwrite it
  if (req && req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        req.body = req.body ? JSON.parse(req.body) : {};
      } catch {
        // leave as-is
      }
    }
    req._body = true;
  }

  return app(req, res);
}
