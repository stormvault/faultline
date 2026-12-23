import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig, type Plugin} from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const srcAssetsDir = path.resolve(rootDir, 'src/assets');
const outDir = path.resolve(rootDir, 'docs');

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.json': 'application/json',
};

function faultlineAssetsPlugin(): Plugin {
  return {
    name: 'faultline-static-assets',
    configureServer(server) {
      server.middlewares.use('/assets', (req, res, next) => {
        const rawUrl = (req.url ?? '/').split('?')[0];
        const relPath = decodeURIComponent(rawUrl).replace(/^\/+/, '');
        const candidate = path.resolve(srcAssetsDir, relPath);
        if (
          !candidate.startsWith(srcAssetsDir + path.sep) ||
          !fs.existsSync(candidate) ||
          !fs.statSync(candidate).isFile()
        ) {
          next();
          return;
        }
        const ext = path.extname(candidate).toLowerCase();
        res.setHeader(
          'Content-Type',
          MIME_TYPES[ext] ?? 'application/octet-stream',
        );
        fs.createReadStream(candidate).pipe(res);
      });
    },
    writeBundle(options) {
      if (!fs.existsSync(srcAssetsDir)) return;
      const targetDir = path.resolve(options.dir ?? outDir, 'assets');
      fs.cpSync(srcAssetsDir, targetDir, {recursive: true});
    },
  };
}

export default defineConfig({
  root: rootDir,
  base: './',
  publicDir: false,
  plugins: [react(), tailwindcss(), faultlineAssetsPlugin()],
  build: {
    outDir,
    emptyOutDir: true,
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        sanitizeFileName(name) {
          return name.replace(/^_+/, '').replace(/\0/g, '');
        },
      },
    },
  },
});
