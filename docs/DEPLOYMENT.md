# Deployment

The build output is a plain folder of static files. Any static host works.

```bash
SITE_URL=https://your-domain.example BASE_PATH=/ npm run build   # writes dist/
```

Two environment variables drive the build:

| Variable    | Default                                      | Meaning                                                                                              |
| ----------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `SITE_URL`  | `https://hemanthdamineni.github.io/Tesserae` | Canonical origin. Sets Astro's `site`. Optional on Cloudflare: unset falls back to the Pages origin. |
| `BASE_PATH` | `/`                                          | Path the site is served from. Sets Astro's `base`.                                                   |

The defaults target the domain root (Cloudflare Pages). The GitHub Pages
workflow sets `BASE_PATH=/<repo>` explicitly, so that deploy is unaffected.

`SITE_URL` must be the final public origin — it is baked into canonical URLs,
the sitemap, `robots.txt`, JSON-LD and the OpenSearch descriptor. `BASE_PATH` is
prefixed to every internal asset, link, the web manifest and the service
worker's precache list; it is normalised to a leading slash with no trailing
slash (`/my-repo/` and `my-repo` both become `/my-repo`), and `/` means the
domain root.

At the domain root, always set `BASE_PATH=/` — e.g.
`SITE_URL=https://your-domain.example BASE_PATH=/ npm run build`.

## GitHub Pages — fallback (no custom headers, no redirects)

Still works and costs nothing, but the platform cannot send `_headers` or apply
`_redirects`, so COOP/COEP isolation comes from the service worker shim rather
than from the first byte, and the 437 legacy 301s are dead. Use it only if
Cloudflare Pages is unavailable.

`.github/workflows/deploy.yml` builds and publishes on every push to `master`
(and on manual _Run workflow_). It sets `SITE_URL` and `BASE_PATH` from the
repository, so renaming the repo needs no edit:

```yaml
SITE_URL: https://${{ github.repository_owner }}.github.io/${{ github.event.repository.name }}
BASE_PATH: /${{ github.event.repository.name }}
```

One-time setup:

1. Repo → **Settings → Pages**.
2. **Build and deployment → Source: GitHub Actions** (not "Deploy from a branch").
3. Push to `master`; the workflow uploads `dist/` and deploys it.

The workflow holds `contents: read`, `pages: write` and `id-token: write`, is
serialised by a `concurrency: pages` group, and is skipped when the repository
is a fork.

### `_redirects` and `_headers` do not apply on GitHub Pages

`public/_redirects` (437 legacy 301s) and `public/_headers` (CSP, COOP/COEP and
cache rules) are Netlify/Cloudflare conventions. GitHub Pages ignores them — it
publishes both as plain text files — so on the GitHub Pages deploy the legacy
301s and those security headers do not apply. Netlify and Cloudflare honour
them; Vercel gets the equivalent redirect and header rules from `vercel.json`.

## Cloudflare Pages — primary

Cloudflare Pages is the best fit: it honours both `public/_headers` and
`public/_redirects`, gives real cross-origin isolation from the first byte, and
has no bandwidth cap on static assets.

### Git integration

| Setting           | Value                      |
| ----------------- | -------------------------- |
| Repository        | `Hemanthdamineni/Tesserae` |
| Project name      | `tesserae-tools`           |
| Production branch | `master`                   |
| Framework preset  | None (or Astro)            |
| Build command     | `npm run build`            |
| Build output      | `dist`                     |
| Root directory    | `/`                        |
| Deploy command    | (leave blank)              |
| Preview command   | (leave blank)              |

Pages builds and deploys on its own, so both commands stay empty.

Variables (**Settings → Environment variables**):

| Variable       | Value                              |
| -------------- | ---------------------------------- |
| `BASE_PATH`    | `/`                                |
| `SITE_URL`     | `https://tesserae-tools.pages.dev` |
| `NODE_VERSION` | `22.23.4` (matches `.nvmrc`)       |

`BASE_PATH=/` because Pages serves from the domain root, and the build defaults
to `/` too, so a missed variable cannot prefix links with `/Tesserae`.

`SITE_URL` should be the final origin: `https://tesserae-tools.pages.dev`
initially, then the custom domain once attached. It is baked into canonical
URLs, the sitemap, `robots.txt`, JSON-LD and the OpenSearch descriptor, so change
it and redeploy. On Cloudflare it is optional — see Build-critical details.

### Build-critical details

- `npm ci` needs the repo checkout, not just `package.json`: the lockfile pins
  `xlsx` to the vendored tarball `vendor/tarballs/xlsx-0.20.3.tgz`. `.npmrc`
  sets `onnxruntime-node-install-cuda=skip`; without it the install script
  fetches a CUDA build and fails with
  `Error: Failed to download the binaries: 404 Not Found`. `kokoro-js` pulls in
  `onnxruntime-node`, but the site only runs `onnxruntime-web` in the browser,
  so the Node CUDA runtime is never needed. npm warns
  `Unknown project config "onnxruntime-node-install-cuda". This will stop working in the next major version of npm.`
  but still forwards it to lifecycle scripts as
  `npm_config_onnxruntime_node_install_cuda`; if a future npm stops forwarding
  unknown keys, set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` in the Pages
  environment instead.
- `SITE_URL` is optional on Cloudflare. When it is unset and `CF_PAGES` is set,
  `astro.config.mjs` logs
  `[build] SITE_URL unset; using https://tesserae-tools.pages.dev for this Cloudflare build.`
  and builds with that origin — the dashboard variable does not reliably reach
  the build, and the GitHub Pages default would ship dead canonical/OG/sitemap
  URLs.
- Cloudflare rejects any single deployed file over 25 MiB. The ONNX asyncify
  wasm ships gzipped as
  `public/vendor/onnxruntime/ort-wasm-simd-threaded.asyncify.wasm.gz`
  (6,625,019 bytes) and `src/lib/ml/loader.ts` decompresses it in the browser.
  `scripts/check-bundle.mjs` sets `HOST_MAX_FILE_BYTES = 25 * 1024 * 1024`, and
  `npm run bundle:check` (part of `verify:fast`) hard-fails when any `dist/`
  file exceeds it.

### What Cloudflare honours from the repo

- `public/_headers` — COOP (`same-origin`), COEP (`require-corp`), CORP, CSP,
  `Permissions-Policy`, and the cache rules for `/_astro/*`, `/sw.js` and
  `/manifest.webmanifest`.
- `public/_redirects` — the 437 legacy 301s.
- Limits: 20,000 files per deployment; the per-file cap is covered above.

COOP/COEP arrive with the HTML response itself, so `crossOriginIsolated` is
`true` on first load. The service worker's header injection and the reload-once
shim in `public/sw.js` are redundant on Cloudflare — they stay in the code for
header-less hosts (GitHub Pages, S3 without header config). The service worker
re-wraps responses to add the isolation headers on header-less hosts; it copies
`Content-Encoding` and `Content-Length` verbatim, which was verified with brotli
and gzip on Chromium, Firefox and WebKit (WebKit inside the Playwright
container, since the bundled build needs Ubuntu libraries this host lacks).

### Local preview

`wrangler.toml` names the project and points at `dist`, so after a build:

```bash
npm run build
npx wrangler pages dev        # serves dist/ with _headers and _redirects applied
```

This is the only local way to exercise the real headers and 301s before pushing;
`astro dev` does not apply either file.

### Deploy previews and rollbacks

- Every branch and pull request gets a preview deployment with its own URL.
- Production is whatever is on `master`.
- Rollback: **Deployments → the previous production deploy → _Rollback to this
  deployment_**. No rebuild, instant.
- Redeploy a branch: **Deployments → _Retry deployment_**.

### Free-plan limits

- 500 builds per month (a push to `master` or a PR counts as one).
- Unlimited requests and bandwidth for static assets.
- Unlimited sites; 20,000 files per deployment (this site is far below).

### Custom domain + HTTPS

**Custom domains → Set up a custom domain**, then add the `CNAME` at your
registrar (or move the zone to Cloudflare for automatic DNS). The certificate is
issued and renewed automatically. Afterwards set `SITE_URL=https://yourdomain`
(no trailing slash) and redeploy.

A static-asset Worker is also possible, but it needs
`assets = { directory = "./dist" }` in `wrangler.toml` instead of
`pages_build_output_dir`, and `npx wrangler deploy` as the deploy command.

## Host comparison

| Host                    | Custom headers      | Redirects | Bandwidth         | Limits                      | Verdict              |
| ----------------------- | ------------------- | --------- | ----------------- | --------------------------- | -------------------- |
| Cloudflare Pages (free) | Yes                 | Yes       | Unlimited         | 500 builds/month, 20k files | **Primary**          |
| GitHub Pages            | No                  | No        | Soft 100 GB/month | 1 GB site                   | Fallback only        |
| Netlify (free)          | Yes                 | Yes       | 100 GB/month      | 300 build-minutes/month     | Works, bandwidth cap |
| Vercel Hobby            | Yes (`vercel.json`) | Yes       | 100 GB/month      | Non-commercial ToS          | Works, ToS risk      |

## Netlify

Zero config; `netlify.toml` and `public/_headers` are already in the repo.

- Build command: `npm run build`
- Publish directory: `dist`
- Environment: `SITE_URL=https://your-domain` and `BASE_PATH=/` (the site is
  served from the domain root)

## Switching hosts

1. Create the Pages project `tesserae-tools` from the repo (settings above), set
   `BASE_PATH=/` and `SITE_URL` to `https://tesserae-tools.pages.dev`.
2. Push to `master`; confirm the first production deploy succeeds.
3. Open a tool page and check `crossOriginIsolated === true` in the console
   (and that `SharedArrayBuffer` is defined).
4. Request one legacy path from `public/_redirects` and confirm the 301 to the
   new location.
5. Attach the custom domain, update `SITE_URL`, redeploy, and re-check 3–4.
6. Disable the GitHub Pages workflow (`.github/workflows/deploy.yml`) or drop
   the `pages` job so the old host stops publishing.

## Vercel

`vercel.json` is included (static build + header rules). Set
`SITE_URL=https://your-domain` and `BASE_PATH=/` in the project's environment
variables.

## Self-hosting (S3 / nginx / Caddy)

Serve `dist/` as-is. Apply the headers from `public/_headers` in your server
config. The important ones:

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cache-Control: public, max-age=31536000, immutable        # only for /_astro/*
Cache-Control: no-cache                                    # for /sw.js
```

`Content-Type: application/manifest+json` for `/manifest.webmanifest`.

### nginx snippet

```nginx
location /_astro/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
location = /sw.js { add_header Cache-Control "no-cache"; }
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'" always;
add_header X-Content-Type-Options "nosniff" always;
```

## Custom domain + PWA

- Serve the site at the domain root: set `BASE_PATH=/` and
  `SITE_URL=https://yourdomain` (no trailing slash), then rebuild. GitHub Pages
  also needs the domain in **Settings → Pages → Custom domain** and a
  `CNAME`-style DNS record at your registrar.
- HTTPS is required for the service worker and install prompt.
- After changing `site.name` / `site.themeColor` in `src/lib/site.ts`, re-run
  `node scripts/gen-icons.mjs` if you also change the brand colour.
- Icons and favicons are committed; regenerate them with that script. OG cards
  are not committed: `npm run build` writes them from `src/lib/site.ts`.

## Rollback

Static output — redeploy the previous build.

- **GitHub Pages**: open the workflow run for the last known-good commit
  (**Actions → Deploy to GitHub Pages → that run**) and use **Re-run all jobs**,
  or run the workflow manually from the good commit with **Run workflow**.
  Rolling back the commit and pushing is equivalent and keeps history clean.
- **Other hosts**: redeploy the previous `dist/` (Netlify and Vercel both keep
  an immutable deploy history with one-click _Publish deploy_).

The service worker is network-first for navigations and versioned (`VERSION` in
`public/sw.js`); bump it when the shell changes so clients drop stale caches.
