import express from 'express';
import { createMaterialSubmissionsRouter } from './router.ts';

const app = express();
app.disable('x-powered-by');
app.use('/api/material-submissions', createMaterialSubmissionsRouter());
app.use('/', createMaterialSubmissionsRouter());

export default function handler(req: any, res: any) {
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
    // preserve req.url
  }

  if (req && req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        req.body = req.body ? JSON.parse(req.body) : {};
      } catch {
        // leave string as-is
      }
    }
    req._body = true;
  }

  return app(req, res);
}
