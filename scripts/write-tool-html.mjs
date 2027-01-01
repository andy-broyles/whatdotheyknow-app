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
      .vpn-note{margin:.75rem 0 0;min-height:4.4rem;color:var(--text-s);font-size:.875rem;line-height:1.45}
      .vpn-note a{color:var(--accent)}
      @media (max-width:720px){
        .header{padding:.55rem 0}
        .hero{text-align:left;padding:.7rem 0 .25rem}
        .hero h1{font-size:1.7rem;line-height:1.05;margin:0 0 .3rem;max-width:none}
        .hero p{margin:0 0 .35rem;font-size:1rem;max-width:none}
        .privacy-badge{display:block;margin:.3rem 0 0;padding:0;border:0;border-radius:0;color:var(--text-s);font-size:.78rem;line-height:1.35}
        .main{padding:.7rem 0}
        .result-panel{min-height:22rem;border:0;border-top:2px solid var(--text-p);border-radius:0;padding:.65rem 0 0}
        .result-panel h2{font-size:.78rem;letter-spacing:.04em;text-transform:uppercase;color:var(--text-s);margin:0 0 .25rem}
        .result-lead{color:var(--accent);font-size:1.28rem;font-weight:750;line-height:1.2;min-height:4.1rem;margin:0}
      }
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
          <div class="privacy-badge">Your report stays on this device. We save only your theme and a demo fingerprint here, and a few checks use outside services.</div>
        </div>
      </section>
      <main class="main">
        <div class="container">
          ${
            page.slug === 'pq'
              ? '<section class="explainer pq-explainer"><h2>In plain language</h2><p>When your browser opens a secure page, it agrees on a lock with the site. Newer browsers can use a stronger lock called X25519MLKEM768. This page cannot see which lock your visit used, so it does not guess.</p></section>'
              : '<div class="result-panel"><h2>Live result</h2><p>Running the live check…</p><p class="result-lead">Checking…</p></div>'
          }
          ${
            page.slug === 'vpn'
              ? '<p class="vpn-note">Want to hide your IP? A VPN does that. We’d use <a href="https://surfshark.com/" target="_blank" rel="sponsored noopener">Surfshark</a>. (Affiliate link: we may earn a commission, at no extra cost to you.) Opening that link leaves this site.</p>'
              : ''
          }
          <p>${escapeHtml(page.outside)}</p>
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
