import type { APIRoute } from 'astro';
import { absoluteUrl } from '@/lib/site';
import { VISIBLE_TOOLS, categoriesWithCounts } from '@/lib/registry';
import { GUIDES } from '@/lib/guides';

/** Only a real ISO `YYYY-MM-DD` `updated` date earns a `<lastmod>`; never invent one. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const GET: APIRoute = () => {
  const staticPaths = ['/', '/tools', '/categories', '/privacy', '/about', '/guides'];
  const categoryPaths = categoriesWithCounts().map((c) => `/categories/${c.id}`);
  const guidePaths = GUIDES.map((g) => g.path);

  const landingPageModules = import.meta.glob('/src/pages/*.astro');
  // Pages gated behind a noindex "not available yet" notice must not be
  // advertised as working features in the sitemap either.
  const GATED_LANDING_PATHS = new Set([
    '/extract-rar',
    '/open-7z',
    '/read-pdf-aloud',
    '/circle-crop',
    '/remove-object-from-photo',
    '/scan-to-pdf',
    '/document-scanner',
    '/gst-invoice-generator',
    '/password-protect-zip',
    '/translate-document',
    '/translate-pdf',
  ]);
  const landingPaths = Object.keys(landingPageModules)
    .map((p) => p.replace(/^\/src\/pages/, '').replace(/\.astro$/, ''))
    .filter((p) => !['/index', '/404', '/privacy', '/about'].includes(p))
    .filter((p) => !GATED_LANDING_PATHS.has(p));

  const entries: { path: string; priority?: string; lastmod?: string }[] = [
    ...[...staticPaths, ...categoryPaths, ...guidePaths].map((path) => ({ path })),
    ...landingPaths.map((path) => ({ path, priority: '0.8' })),
    ...VISIBLE_TOOLS.map((t) => ({ path: `/tools/${t.meta.id}`, lastmod: t.meta.updated })),
  ];

  const urls = entries.map(({ path, priority: customPriority, lastmod }) => {
    // GitHub Pages 301s directory URLs to a trailing slash; emit the final URL
    // so crawlers never burn a redirect hop. The home page stays slash-less.
    const loc = absoluteUrl(path === '/' ? path : `${path}/`);
    const priority =
      customPriority ?? (path === '/' ? '1.0' : path.startsWith('/tools/') ? '0.8' : '0.6');
    const lastmodTag = lastmod && ISO_DATE.test(lastmod) ? `<lastmod>${lastmod}</lastmod>` : '';
    return `  <url><loc>${loc}</loc>${lastmodTag}<changefreq>weekly</changefreq><priority>${priority}</priority></url>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
