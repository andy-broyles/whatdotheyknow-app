import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'src/seo/catalog.json'), 'utf8')) as {
  pages: {
    path: string;
    title: string;
    description: string;
    h1: string;
    faqs: { q: string }[];
  }[];
};

describe('Focused SEO pages', () => {
  it('gives every tool page a unique title, description, H1, and canonical URL', () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const paths = new Set<string>();

    for (const page of catalog.pages) {
      assert.equal(titles.has(page.title), false, `duplicate title: ${page.title}`);
      assert.equal(descriptions.has(page.description), false, `duplicate description: ${page.description}`);
      assert.equal(paths.has(page.path), false, `duplicate path: ${page.path}`);
      titles.add(page.title);
      descriptions.add(page.description);
      paths.add(page.path);

      const htmlPath = path.join(ROOT_DIR, page.path.replace(/^\/|\/$/g, ''), 'index.html');
      const html = fs.readFileSync(htmlPath, 'utf8');
      assert.match(html, new RegExp(`<title>${page.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</title>`));
      assert.match(html, new RegExp(`<meta name="description" content="${page.description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
      assert.match(html, new RegExp(`<link rel="canonical" href="https://whatdotheyknow.app${page.path}"`));
      assert.match(html, new RegExp(`<h1>${page.h1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</h1>`));
      assert.match(html, /application\/ld\+json/);
      assert.match(html, /"@type": "FAQPage"/);
      for (const faq of page.faqs) {
        assert.ok(html.includes(faq.q), `${page.path} is missing FAQ question ${faq.q}`);
      }
    }
  });

  it('lists every public page in a sitemap and allows them in robots.txt', () => {
    const sitemap = fs.readFileSync(path.join(ROOT_DIR, 'public/sitemap.xml'), 'utf8');
    const robots = fs.readFileSync(path.join(ROOT_DIR, 'public/robots.txt'), 'utf8');
    assert.match(sitemap, /<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
    assert.match(sitemap, /<loc>https:\/\/whatdotheyknow.app\/<\/loc>/);
    for (const page of catalog.pages) {
      assert.match(sitemap, new RegExp(`<loc>https://whatdotheyknow.app${page.path}</loc>`));
    }
    assert.match(robots, /Allow: \//);
    assert.match(robots, /Sitemap: https:\/\/whatdotheyknow.app\/sitemap.xml/);
    assert.equal(/Disallow:\s*\//.test(robots), false);
  });

  it('keeps the CSP hash valid for the theme boot script on every HTML page', () => {
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    const cspHeader = vercelConfig.headers[0]?.headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
    const htmlFiles = [
      path.join(ROOT_DIR, 'index.html'),
      ...catalog.pages.map((page) => path.join(ROOT_DIR, page.path.replace(/^\/|\/$/g, ''), 'index.html')),
    ];
    for (const file of htmlFiles) {
      const html = fs.readFileSync(file, 'utf8');
      const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)];
      assert.ok(inlineScripts.length > 0, `Expected theme boot script in ${file}`);
      for (const match of inlineScripts) {
        const sha256 = crypto.createHash('sha256').update(match[1]).digest('base64');
        assert.ok(cspHeader.includes(`'sha256-${sha256}'`), `Missing hash for ${file}`);
      }
    }
  });
});
