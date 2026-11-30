import { defineConfig } from 'astro/config';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';

/**
 * Public site URL. Override at build time with SITE_URL for your deployment,
 * e.g. `SITE_URL=https://your-domain npm run build`.
 *
 * A Cloudflare build without SITE_URL falls back to the Pages origin: the
 * dashboard variable does not always reach the build, and the GitHub Pages
 * default would ship a dead origin in canonicals, OG images and the sitemap.
 * Written back to process.env so `import.meta.env.SITE_URL` (src/lib/site.ts)
 * reads the same resolved origin.
 */
if (!process.env.SITE_URL && process.env.CF_PAGES) {
  console.warn(
    '[build] SITE_URL unset; using https://tesserae-tools.pages.dev for this Cloudflare build.',
  );
  process.env.SITE_URL = 'https://tesserae-tools.pages.dev';
}

const SITE_URL = process.env.SITE_URL || 'https://hemanthdamineni.github.io/Tesserae';

/**
 * Path the site is served from. Override at build time with BASE_PATH for a
 * subpath deployment (a GitHub Pages project site), e.g. `BASE_PATH=/my-repo`.
 * Defaults to the domain root, which is what Cloudflare serves.
 */
const BASE_PATH = process.env.BASE_PATH || '/';

/**
 * Normalise a base path to a leading slash and no trailing slash, so Astro's
 * `BASE_URL` never produces a doubled slash. `/` stays `/`.
 */
function normaliseBase(value) {
  const trimmed = value.trim();
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const stripped = withLeading.replace(/\/+$/, '');
  return stripped === '' ? '/' : stripped;
}

const base = normaliseBase(BASE_PATH);

const srcAlias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

/**
 * onnxruntime-web's default `webgpu` entry embeds the wasm URL, so Vite copies
 * the 26.9 MB asyncify wasm into `_astro` (over the host's 25 MiB file limit).
 * The extern-wasm build loads the factory from `env.backends.onnx.wasm.wasmPaths`
 * instead, which `src/lib/ml/loader.ts` points at the gzipped copy we ship.
 */
const ortWebGpuExternWasm = join(
  dirname(createRequire(import.meta.url).resolve('onnxruntime-web')),
  'ort.webgpu.min.mjs',
);

// https://astro.build
export default defineConfig({
  site: SITE_URL,
  base,
  output: 'static',
  trailingSlash: 'ignore',
  build: {
    inlineStylesheets: 'auto',
    format: 'directory',
  },
  prefetch: {
    prefetchAll: false,
    defaultStrategy: 'hover',
  },
  integrations: [],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: { ...srcAlias, 'onnxruntime-web/webgpu': ortWebGpuExternWasm },
    },
    server: {
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      },
    },
    preview: {
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      },
    },
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      // Astro inlines a script chunk smaller than `assetsInlineLimit` straight
      // into the HTML, which the CSP (`script-src 'self'`) then blocks. Keep
      // scripts as files; leave CSS on the default inline rule (undefined).
      assetsInlineLimit: (file) => (file.endsWith('.js') ? false : undefined),
    },
    worker: {
      format: 'es',
      // The worker sub-build names its output with Vite's default dash pattern,
      // emitting a second copy of every asset the main build already wrote.
      // Content-hashed names make identical files overwrite each other.
      rollupOptions: {
        // Worker sub-build needs the alias too.
        plugins: [],
        output: {
          entryFileNames: '_astro/[name].[hash].js',
          chunkFileNames: '_astro/[name].[hash].js',
          assetFileNames: '_astro/[name].[hash][extname]',
        },
      },
    },
  },
  compressHTML: true,
});
