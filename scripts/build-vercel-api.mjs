import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

async function main() {
  const materiPath = path.resolve(rootDir, 'src/services/initialData/materi.json');
  let materiJsonRaw = '[]';
  try {
    const raw = await fs.readFile(materiPath, 'utf8');
    // Validate JSON before embedding into bundle banner
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      materiJsonRaw = JSON.stringify(parsed);
    }
  } catch (err) {
    console.warn('[build-vercel-api] Warning reading materi.json:', err?.message || err);
  }

  await esbuild.build({
    entryPoints: [path.resolve(rootDir, 'server/gptHw/vercelHandler.ts')],
    outfile: path.resolve(rootDir, 'api/gpt-hw.js'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    packages: 'external',
    minify: false,
    sourcemap: false,
    banner: {
      js: `/* Auto-generated standalone Vercel Serverless bundle for /api/gpt-hw */\nglobalThis.__BUNDLED_MATERI_JSON__ = ${materiJsonRaw};`
    }
  });

  console.log('[build-vercel-api] Generated api/gpt-hw.js successfully.');

  await esbuild.build({
    entryPoints: [path.resolve(rootDir, 'server/qrAttendance/vercelHandler.ts')],
    outfile: path.resolve(rootDir, 'api/qr-attendance.js'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    packages: 'external',
    minify: false,
    sourcemap: false,
    banner: {
      js: '/* Auto-generated standalone Vercel Serverless bundle for /api/qr-attendance */'
    }
  });

  console.log('[build-vercel-api] Generated api/qr-attendance.js successfully.');

  await esbuild.build({
    entryPoints: [path.resolve(rootDir, 'server/materialSubmissions/vercelHandler.ts')],
    outfile: path.resolve(rootDir, 'api/material-submissions.js'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    packages: 'external',
    minify: false,
    sourcemap: false,
    banner: {
      js: '/* Auto-generated standalone Vercel Serverless bundle for /api/material-submissions */'
    }
  });

  console.log('[build-vercel-api] Generated api/material-submissions.js successfully.');

  await esbuild.build({
    entryPoints: [path.resolve(rootDir, 'server/emagazine/vercelHandler.ts')],
    outfile: path.resolve(rootDir, 'api/emagazine.js'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    packages: 'external',
    minify: false,
    sourcemap: false,
    banner: {
      js: '/* Auto-generated standalone Vercel Serverless bundle for /api/emagazine */'
    }
  });

  console.log('[build-vercel-api] Generated api/emagazine.js successfully.');
}

main().catch((err) => {
  console.error('[build-vercel-api] Failed:', err);
  process.exit(1);
});
