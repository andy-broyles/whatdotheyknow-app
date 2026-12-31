import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/seo/catalog.json'), 'utf8'));

const themeBoot =
  "try{var t=localStorage.getItem('wdtk-theme');if(t==='light'||(!t&&matchMedia('(prefers-color-scheme: light)').matches))document.documentElement.setAttribute('data-theme','light')}catch{}";

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function faqJson(page) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: page.faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
}

for (const page of catalog.pages) {
  const dir = path.join(root, page.path.replace(/^\/|\/$/g, ''));
  fs.mkdirSync(dir, { recursive: true });
  const canonical = `${catalog.siteUrl}${page.path}`;
  const faqHtml = page.faqs
    .map(
      (item) => `          <details>
            <summary><span>${escapeHtml(item.q)}</span></summary>
            <p>${escapeHtml(item.a)}</p>
          </details>`,
    )
    .join('\n');
  const html = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#000000" />
    <script>${themeBoot}</script>
    <title>${escapeHtml(page.title)}</title>
    <meta name="description" content="${escapeHtml(page.description)}" />
    <link rel="canonical" href="${canonical}" />
    <meta name="robots" content="index, follow" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:title" content="${escapeHtml(page.title)}" />
    <meta property="og:description" content="${escapeHtml(page.description)}" />
    <meta property="og:image" content="${catalog.siteUrl}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(page.title)}" />
    <meta name="twitter:description" content="${escapeHtml(page.description)}" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <script type="application/ld+json">
    ${JSON.stringify(faqJson(page), null, 2).replaceAll('\n', '\n    ')}
    </script>
    <style>
      :root{--bg-p:#000;--bg-s:#111;--text-p:#fff;--text-s:#d4d4d4;--text-m:#a3a3a3;--border:rgba(255,255,255,.12);--accent:#818cf8;--ok:#4ade80}
      [data-theme=light]{--bg-p:#fff;--bg-s:#f4f4f4;--text-p:#000;--text-s:#262626;--text-m:#525252;--border:rgba(0,0,0,.12);--accent:#4f46e5;--ok:#16a34a}
      *{margin:0;padding:0;box-sizing:border-box}
      body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:var(--bg-p);color:var(--text-p);line-height:1.6;min-height:100vh}
      #root{min-height:100vh;display:flex;flex-direction:column}
      .container{max-width:1200px;margin:0 auto;padding:0 1rem;width:100%}
      .header{background:var(--bg-p);border-bottom:1px solid var(--border);padding:1rem 0}
      .logo{display:flex;align-items:center;gap:.75rem;font-weight:700;font-size:1.25rem;color:var(--text-p);text-decoration:none}
      .hero{text-align:center;padding:3rem 0 2rem}
      .hero h1{font-size:clamp(1.75rem,5vw,2.75rem);font-weight:800;letter-spacing:-.03em;margin-bottom:1rem}
      .hero p{color:var(--text-s);font-size:1.125rem;max-width:640px;margin:0 auto 1.5rem}
      .privacy-badge{display:inline-flex;align-items:center;gap:.5rem;padding:.5rem 1rem;border:1px solid color-mix(in srgb,var(--ok) 45%,transparent);border-radius:2rem;color:var(--ok);font-size:.875rem}
      .main{flex:1;padding:2rem 0}
      .result-panel{max-width:760px;margin:0 auto 2rem;min-height:28rem;border:1px solid var(--border);border-radius:1rem;padding:1.25rem}
    </style>
  </head>
  <body>
    <div id="root">
      <header class="header">
        <div class="container">
          <a href="/" class="logo">What Do They Know?</a>
        </div>
      </header>
      <section class="hero">
        <div class="container">
          <h1>${escapeHtml(page.h1)}</h1>
          <p>${escapeHtml(page.lead)}</p>
          <div class="privacy-badge">${
            page.slug === 'pq'
              ? 'This explainer does not run a handshake test. Nothing is tracked or stored.'
              : 'These checks run in your browser. Nothing is tracked or stored.'
          }</div>
        </div>
      </section>
      <main class="main">
        <div class="container">
          <p>${escapeHtml(page.outside)}</p>
          ${
            page.slug === 'pq'
              ? '<p>This page explains post-quantum TLS. It does not invent a live handshake result.</p>'
              : '<div class="result-panel"><h2>Live result</h2><p>Running the live check…</p></div>'
          }
          <section class="faq">
            <h2>Common questions</h2>
${faqHtml}
          </section>
          <p><a href="/">Back to the full live check</a></p>
        </div>
      </main>
    </div>
    <noscript>
      <div class="container" style="padding:1.5rem 1rem">
        <p><strong>Enable JavaScript to run the live check.</strong> The explanation and questions on this page stay readable without it.</p>
      </div>
    </noscript>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}

const urls = ['/', ...catalog.pages.map((page) => page.path)];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (loc) => `  <url>
    <loc>${catalog.siteUrl}${loc === '/' ? '/' : loc}</loc>
    <lastmod>2026-12-31</lastmod>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(root, 'public/sitemap.xml'), sitemap);
console.log(`Wrote ${catalog.pages.length} tool pages and sitemap`);
