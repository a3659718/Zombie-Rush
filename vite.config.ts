import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
const buildTime = new Date().toISOString();

/**
 * Content Security Policy compatible with the engine (canvas + Web Audio, no eval, no
 * third-party origins). Injected for production builds only; Vite's dev server needs inline scripts.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function cspPlugin(): Plugin {
  return {
    name: 'zr-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
  };
}

/**
 * Generates sw.js after the bundle is written: precaches every emitted asset under a
 * versioned cache name so a new deploy never mixes with stale files.
 */
function serviceWorkerPlugin(): Plugin {
  let base = '/';
  return {
    name: 'zr-service-worker',
    apply: 'build',
    configResolved(c) {
      base = c.base;
    },
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'sw.js');
      const statics = [
        'manifest.webmanifest',
        'icons/icon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/apple-touch-icon.png',
        'icons/maskable-512.png',
      ];
      const precache = Array.from(new Set(['', 'index.html', ...files, ...statics])).map((f) => base + f);
      const version = `${pkg.version}-${buildTime}`;
      const src = readFileSync(new URL('./src/sw-template.js', import.meta.url), 'utf8')
        .replace('__CACHE_VERSION__', JSON.stringify(version))
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__BASE__', JSON.stringify(base));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // relative base works on Cloudflare Pages, Vercel and GitHub Pages project sites alike
  base: process.env.BASE_PATH ?? './',
  plugins: [react(), cspPlugin(), serviceWorkerPlugin()],
  define: {
    __BUILD_TIME__: JSON.stringify(buildTime),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    target: 'es2020',
    sourcemap: mode !== 'production' ? true : false,
    chunkSizeWarningLimit: 800,
  },
  server: { host: true },
  preview: { host: true },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts', 'tests/performance/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    testTimeout: 120000,
  },
}));
