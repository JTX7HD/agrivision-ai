import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';

/**
 * The commit this build comes from, shown as the app version on the "Offline, install & updates" screen.
 * A commit id (not a build time) so rebuilding the same commit gives byte-identical files and phones
 * are not told about an "update" that changes nothing.
 */
function appCommit(): string {
  const fromVercel = process.env.VERCEL_GIT_COMMIT_SHA;
  if (fromVercel) return fromVercel.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev';
  } catch {
    return 'dev';
  }
}

/**
 * Offline support: after each build, write the list of app files into dist/sw.js so the service
 * worker saves all of them on install (every screen then opens without internet). Because the list
 * and its version change with every deploy, sw.js changes too, which is what makes phones pick up
 * the new worker. Also writes dist/offline-manifest.json for the "Download for offline" screen.
 *
 * - shell: JS, CSS and Latin font files (small; saved on the first visit).
 * - engine: the AI runtime .wasm (~14 MB; saved only when the user downloads a crop for offline use).
 * Report images in assets/ are left out; they are cached when first viewed.
 */
function offlineManifestPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'offline-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    writeBundle(_options, bundle) {
      const files = Object.keys(bundle).map((f) => `/${f.split(path.sep).join('/')}`).sort();
      const shell = files.filter((f) => /\.(js|css)$/.test(f) || (/\.woff2$/.test(f) && /-latin-(?!ext)/.test(f)));
      const engine = files.filter((f) => /\.wasm$/.test(f));
      const version = createHash('sha256').update(JSON.stringify({ shell, engine })).digest('hex').slice(0, 12);
      const build = { version, shell, engine };

      const swPath = path.join(outDir, 'sw.js');
      const sw = fs.readFileSync(swPath, 'utf8');
      const marker = /\/\*__OFFLINE_BUILD__\*\/[\s\S]*?\/\*__END__\*\//;
      if (!marker.test(sw)) throw new Error('offline-manifest: placeholder not found in sw.js');
      fs.writeFileSync(swPath, sw.replace(marker, `/*__OFFLINE_BUILD__*/${JSON.stringify(build)}/*__END__*/`));
      fs.writeFileSync(path.join(outDir, 'offline-manifest.json'), JSON.stringify(build));
    },
  };
}

function apiDevServerPlugin(): Plugin {
  return {
    name: 'api-dev-server',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/') && req.url !== '/predict' && !req.url?.startsWith('/predict?')) {
          return next();
        }

        try {
          const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
          const pathname = urlObj.pathname;

          // Helper to parse request body for POST/PUT requests
          let body: unknown = undefined;
          let rawBuffer: Buffer | undefined = undefined;
          if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
            const chunks: Uint8Array[] = [];
            for await (const chunk of req) {
              chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
            }
            rawBuffer = Buffer.concat(chunks);
            const rawBody = rawBuffer.toString('utf-8');
            try {
              body = JSON.parse(rawBody);
            } catch {
              body = rawBody;
            }
          }

          const query = Object.fromEntries(urlObj.searchParams.entries());
          const reqAny = req as unknown as { query: Record<string, string>; body: unknown; rawBuffer?: Buffer };
          reqAny.query = query;
          reqAny.body = body;
          reqAny.rawBuffer = rawBuffer;

          const resAny = res as unknown as {
            status: (code: number) => typeof resAny;
            json: (data: unknown) => typeof resAny;
            send: (data: unknown) => typeof resAny;
          };

          resAny.status = (statusCode: number) => {
            res.statusCode = statusCode;
            return resAny;
          };

          resAny.json = (data: unknown) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(data));
            return resAny;
          };

          resAny.send = (data: unknown) => {
            res.end(data);
            return resAny;
          };

          if (pathname === '/predict') {
            const { default: predictHandler } = await import('./api/predict.ts');
            return await predictHandler(req as never, res as never);
          } else if (pathname === '/api/corrections/export') {
            const { default: exportHandler } = await import('./api/corrections/export.ts');
            return await exportHandler(req as never, res as never);
          } else if (pathname === '/api/corrections') {
            const { default: correctionsHandler } = await import('./api/corrections/index.ts');
            return await correctionsHandler(req as never, res as never);
          } else if (pathname === '/api/agrichat') {
            // Loaded through Vite (handles TypeScript and the app's src/ imports, and keeps the Node
            // type-check of this config from pulling in app source files).
            const { default: agrichatHandler } = await server.ssrLoadModule('/api/agrichat.ts');
            return await agrichatHandler(req as never, res as never);
          } else if (pathname === '/api/training/status') {
            const { default: trainingHandler } = await import('./api/training/status.ts');
            return await trainingHandler(req as never, res as never);
          }

          next();
        } catch (err) {
          console.error('API Dev Server error:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Internal API Server Error', details: String(err) }));
        }
      });
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    apiDevServerPlugin(),
    offlineManifestPlugin()
  ],
  define: {
    'import.meta.env.VITE_APP_COMMIT': JSON.stringify(appCommit()),
  },
  server: {
    host: true,
    port: 3000
  }
});
