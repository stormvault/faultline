import {spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig, transformWithEsbuild, type Plugin} from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(rootDir, 'src');
const srcAssetsDir = path.resolve(rootDir, 'src/assets');
const outDir = path.resolve(rootDir, 'docs');
const cacheDir = path.resolve(rootDir, 'node_modules/.cache/faultline-assets');

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg; codecs=opus',
  '.webm': 'video/webm',
  '.json': 'application/json',
};

/* ------------------------------------------------------------------ */
/* Asset pipeline helpers                                              */
/* ------------------------------------------------------------------ */

const WEBP_QUALITY = 75;
const WEBP_ALPHA_QUALITY = 70;
const WEBP_METHOD = 6;
const MP3_QSCALE = 5;
const ASSET_REF_RE =
  /assets\/(?:images|audio)\/[A-Za-z0-9_.-]+\.(?:webp|png|jpg|jpeg|gif|svg|mp3|wav|ogg)/g;

// Reads [[src, out, quality, alpha_quality, method], ...] from stdin, prints failures as JSON.
const PY_TRANSCODE = `
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

def convert(job):
    src, out, quality, alpha_quality, method = job
    tmp = out + '.tmp'
    try:
        with Image.open(src) as im:
            im.load()
            size = im.size
            has_alpha = im.mode in ('RGBA', 'LA', 'PA') or 'transparency' in im.info
            im = im.convert('RGBA' if has_alpha else 'RGB')
            im.save(tmp, 'WEBP', quality=quality, alpha_quality=alpha_quality, method=method)
        with Image.open(tmp) as chk:
            if chk.size != size:
                os.remove(tmp)
                return [src, 'size mismatch %s != %s' % (chk.size, size)]
        os.replace(tmp, out)
        return None
    except Exception as exc:
        if os.path.exists(tmp):
            os.remove(tmp)
        return [src, str(exc)]

jobs = json.load(sys.stdin)
workers = max(1, min(len(jobs), 8))
with ThreadPoolExecutor(workers) as pool:
    failures = [r for r in pool.map(convert, jobs) if r]
json.dump(failures, sys.stdout)
`;

function sha16(file: string): string {
  return crypto
    .createHash('sha256')
    .update(fs.readFileSync(file))
    .digest('hex')
    .slice(0, 16);
}

/** Cache file for a transcoded artifact: relPath + first 16 hex of source sha256. */
function cachePathFor(relPath: string, src: string, ext: string, tag: string) {
  const flat = relPath.replace(/[\\/]/g, '_').replace(/\.[^.]+$/, '');
  return path.join(cacheDir, `${flat}.${sha16(src)}.${tag}${ext}`);
}

function webpCachePath(relPath: string, src: string) {
  const tag = `q${WEBP_QUALITY}a${WEBP_ALPHA_QUALITY}m${WEBP_METHOD}`;
  return cachePathFor(relPath, src, '.webp', tag);
}

/**
 * Transcode PNG sources to lossy WebP (exact pixel dimensions, alpha kept):
 * Pillow batch first, ImageMagick second. Returns the jobs that failed both.
 */
function transcodeWebpBatch(jobs: Array<{src: string; out: string}>) {
  const pending = jobs.filter((j) => !fs.existsSync(j.out));
  if (pending.length === 0) return [];
  fs.mkdirSync(cacheDir, {recursive: true});

  const failed = new Set<string>();
  const py = spawnSync('python3', ['-c', PY_TRANSCODE], {
    input: JSON.stringify(
      pending.map((j) => [
        j.src,
        j.out,
        WEBP_QUALITY,
        WEBP_ALPHA_QUALITY,
        WEBP_METHOD,
      ]),
    ),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (py.status === 0) {
    try {
      for (const f of JSON.parse(py.stdout || '[]') as string[][]) {
        failed.add(f[0]);
      }
    } catch {
      pending.forEach((j) => failed.add(j.src));
    }
  } else {
    pending.forEach((j) => failed.add(j.src));
  }

  for (const job of pending) {
    if (!failed.has(job.src) && fs.existsSync(job.out)) continue;
    const tmp = `${job.out}.tmp.webp`;
    const mg = spawnSync(
      'magick',
      [
        job.src,
        '-quality',
        String(WEBP_QUALITY),
        '-define',
        `webp:method=${WEBP_METHOD}`,
        '-define',
        `webp:alpha-quality=${WEBP_ALPHA_QUALITY}`,
        tmp,
      ],
      {encoding: 'utf8'},
    );
    if (mg.status === 0 && fs.existsSync(tmp)) {
      fs.renameSync(tmp, job.out);
    } else {
      fs.rmSync(tmp, {force: true});
    }
  }
  return pending.filter((j) => !fs.existsSync(j.out));
}

/** Re-encode an MP3 (metadata stripped, VBR q5); falls back to `src`. */
function encodeMp3(relPath: string, src: string): string {
  const out = cachePathFor(relPath, src, '.mp3', `q${MP3_QSCALE}`);
  if (fs.existsSync(out)) return out;
  fs.mkdirSync(cacheDir, {recursive: true});
  const tmp = `${out}.tmp.mp3`;
  const ff = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-i',
      src,
      '-map_metadata',
      '-1',
      '-c:a',
      'libmp3lame',
      '-q:a',
      String(MP3_QSCALE),
      tmp,
    ],
    {encoding: 'utf8'},
  );
  if (
    ff.status === 0 &&
    fs.existsSync(tmp) &&
    fs.statSync(tmp).size > 0 &&
    fs.statSync(tmp).size < fs.statSync(src).size
  ) {
    fs.renameSync(tmp, out);
    return out;
  }
  fs.rmSync(tmp, {force: true});
  return src;
}

function walk(dir: string, exts: string[], acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full === srcAssetsDir || entry.name === 'node_modules') continue;
      walk(full, exts, acc);
    } else if (exts.includes(path.extname(entry.name))) {
      acc.push(full);
    }
  }
  return acc;
}

/** Asset paths (relative to src/assets) that code or index.html reference. */
function collectReferencedAssets(): string[] {
  const files = [
    ...walk(srcDir, ['.ts', '.tsx']),
    path.resolve(rootDir, 'index.html'),
  ];
  const refs = new Set<string>();
  for (const file of files) {
    if (!fs.existsSync(file)) continue;
    for (const m of fs.readFileSync(file, 'utf8').matchAll(ASSET_REF_RE)) {
      refs.add(m[0].replace(/^assets\//, ''));
    }
  }
  return [...refs].sort();
}

function faultlineAssetsPlugin(): Plugin {
  return {
    name: 'faultline-static-assets',
    configureServer(server) {
      server.middlewares.use('/assets', (req, res, next) => {
        const rawUrl = (req.url ?? '/').split('?')[0];
        const relPath = decodeURIComponent(rawUrl).replace(/^\/+/, '');
        const candidate = path.resolve(srcAssetsDir, relPath);
        if (!candidate.startsWith(srcAssetsDir + path.sep)) {
          next();
          return;
        }

        const isFile = (p: string) =>
          fs.existsSync(p) && fs.statSync(p).isFile();
        let file = candidate;
        if (!isFile(file) && /^images\/[^/]+\.webp$/i.test(relPath)) {
          // Serve `<stem>.webp` on demand from the cached `<stem>.png` transcode.
          const png = candidate.replace(/\.webp$/i, '.png');
          if (isFile(png)) {
            const out = webpCachePath(relPath, png);
            if (transcodeWebpBatch([{src: png, out}]).length === 0) file = out;
          }
        }
        if (!isFile(file)) {
          next();
          return;
        }

        const ext = path.extname(candidate).toLowerCase();
        res.setHeader(
          'Content-Type',
          MIME_TYPES[ext] ?? 'application/octet-stream',
        );
        if (ext === '.webp') {
          res.setHeader('Cache-Control', 'public,max-age=3600');
        }
        fs.createReadStream(file).pipe(res);
      });
    },
    writeBundle(options) {
      if (!fs.existsSync(srcAssetsDir)) return;
      const targetDir = path.resolve(options.dir ?? outDir, 'assets');
      const copy = (from: string, rel: string) => {
        const to = path.join(targetDir, rel);
        fs.mkdirSync(path.dirname(to), {recursive: true});
        fs.copyFileSync(from, to);
      };

      const webpJobs: Array<{rel: string; png: string; out: string}> = [];
      for (const rel of collectReferencedAssets()) {
        const src = path.join(srcAssetsDir, rel);
        const ext = path.extname(rel).toLowerCase();
        if (ext === '.webp' && !fs.existsSync(src)) {
          const png = src.replace(/\.webp$/i, '.png');
          if (fs.existsSync(png)) {
            webpJobs.push({rel, png, out: webpCachePath(rel, png)});
          } else {
            this.warn(`[faultline-assets] missing asset: ${rel}`);
          }
        } else if (!fs.existsSync(src)) {
          this.warn(`[faultline-assets] missing asset: ${rel}`);
        } else if (ext === '.mp3') {
          copy(encodeMp3(rel, src), rel);
        } else {
          copy(src, rel);
        }
      }

      const failed = new Set(
        transcodeWebpBatch(webpJobs.map((j) => ({src: j.png, out: j.out}))).map(
          (j) => j.src,
        ),
      );
      for (const job of webpJobs) {
        if (failed.has(job.png)) {
          this.warn(
            `[faultline-assets] WebP transcode failed, copying PNG: ${job.rel}`,
          );
          copy(job.png, job.rel.replace(/\.webp$/i, '.png'));
        } else {
          copy(job.out, job.rel);
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* HTML minifier (build only)                                          */
/* ------------------------------------------------------------------ */

function faultlineHtmlMinifyPlugin(): Plugin {
  return {
    name: 'faultline-html-minify',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      async handler(html) {
        const kept: string[] = [];
        const stash = (s: string) => {
          const i = kept.push(s) - 1;
          return `<fl-ph-${i}></fl-ph-${i}>`;
        };

        // Pull out content whose text/whitespace must not be touched.
        const blocks = [
          ...html.matchAll(
            /<(script|style|pre|code|textarea)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi,
          ),
        ];
        let out = '';
        let last = 0;
        for (const m of blocks) {
          const [full, rawTag, attrs, body] = m;
          const tag = rawTag.toLowerCase();
          const type = /\btype\s*=\s*["']?([^"'\s>]+)/i
            .exec(attrs)?.[1]
            ?.toLowerCase();
          const isJs =
            tag === 'script' &&
            !/\bsrc\s*=/i.test(attrs) &&
            (!type || type === 'module' || type === 'text/javascript');
          let replacement = full;
          if (body.trim() && (isJs || tag === 'style')) {
            try {
              const res = await transformWithEsbuild(
                body,
                isJs ? 'inline.js' : 'inline.css',
                {
                  loader: isJs ? 'js' : 'css',
                  minify: true,
                  target: 'es2022',
                  legalComments: 'none',
                },
              );
              replacement = `<${rawTag}${attrs}>${res.code.trim()}</${rawTag}>`;
            } catch {
              replacement = full;
            }
          }
          out += html.slice(last, m.index) + stash(replacement);
          last = m.index + full.length;
        }
        out += html.slice(last);

        out = out
          .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
          // Collapse newline+indent whitespace inside tags (never touches
          // attribute values that contain no line breaks, e.g. `onload`).
          .replace(/<[a-zA-Z][^>]*>/g, (tag) =>
            tag.replace(/\s*\n\s*/g, ' ').replace(/\s+\/>$/, '/>'),
          )
          .replace(/>\s+</g, '><')
          .trim();

        return out.replace(
          /<fl-ph-(\d+)><\/fl-ph-\1>/g,
          (_, i: string) => kept[Number(i)],
        );
      },
    },
  };
}

// Drops bang-style license banners (e.g. Tailwind's) from emitted CSS.
function faultlineCssBannerPlugin(): Plugin {
  return {
    name: 'faultline-css-banner',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.css')) {
          const css = String(file.source).replace(/\/\*![\s\S]*?\*\//g, '');
          file.source = css.trimStart();
        }
      }
    },
  };
}

const VENDOR_REACT_RE =
  /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/;
const VENDOR_ICONS_RE = /[\\/]node_modules[\\/]lucide-react[\\/]/;
const ENGINE_RE =
  /[\\/]src[\\/](?:gameData|scenarioGenerator|simulation|ServiceIcons|SpriteRenderer)\./;

export default defineConfig({
  root: rootDir,
  base: './',
  publicDir: false,
  plugins: [
    react(),
    tailwindcss(),
    faultlineAssetsPlugin(),
    faultlineHtmlMinifyPlugin(),
    faultlineCssBannerPlugin(),
  ],
  esbuild: {
    legalComments: 'none',
    drop: ['debugger'],
    pure: ['console.log', 'console.debug', 'console.info'],
  },
  build: {
    outDir,
    emptyOutDir: true,
    assetsDir: 'assets',
    target: 'es2022',
    minify: 'esbuild',
    cssMinify: 'lightningcss',
    cssCodeSplit: true,
    sourcemap: false,
    assetsInlineLimit: 4096,
    modulePreload: {polyfill: false},
    rollupOptions: {
      treeshake: {preset: 'recommended'},
      output: {
        compact: true,
        generatedCode: {
          constBindings: true,
          objectShorthand: true,
          arrowFunctions: true,
        },
        sanitizeFileName(name) {
          return name.replace(/^_+/, '').replace(/\0/g, '');
        },
        manualChunks(id) {
          if (VENDOR_REACT_RE.test(id)) return 'vendor-react';
          if (VENDOR_ICONS_RE.test(id)) return 'vendor-icons';
          if (ENGINE_RE.test(id)) return 'engine';
          return undefined;
        },
      },
    },
  },
});
