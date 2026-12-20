import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const GAME_DIR = path.resolve(__dirname, 'cinema-rental-sim');

function getMimeType(filePath: string): string {
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.png')) return 'image/png';
  if (filePath.endsWith('.svg')) return 'image/svg+xml';
  if (filePath.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Serves cinema-rental-sim/css and cinema-rental-sim/js directly in dev
      // and copies them into dist/ during production builds so cinema-rental-sim/
      // remains the single source of truth for both web preview and Android APK.
      {
        name: 'serve-and-bundle-cinema-rental-sim',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const rawUrl = req.url?.split('?')[0] ?? '';
            if (!rawUrl.startsWith('/css/') && !rawUrl.startsWith('/js/')) {
              return next();
            }
            const relPath = rawUrl.replace(/^\/+/, '');
            const resolved = path.resolve(GAME_DIR, relPath);
            if (
              !resolved.startsWith(GAME_DIR + path.sep) ||
              !fs.existsSync(resolved) ||
              !fs.statSync(resolved).isFile()
            ) {
              return next();
            }
            res.setHeader('Content-Type', getMimeType(resolved));
            res.setHeader('Cache-Control', 'no-store');
            fs.createReadStream(resolved).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }
          for (const sub of ['css', 'js']) {
            const srcSub = path.resolve(GAME_DIR, sub);
            const distSub = path.resolve(distDir, sub);
            if (fs.existsSync(srcSub)) {
              fs.cpSync(srcSub, distSub, {recursive: true, force: true});
            }
          }
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
