const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const FRONTEND = path.join(ROOT, 'frontend');
const PUBLIC = path.join(FRONTEND, 'public');
const ROOT_FILES = ['robots.txt', 'sitemap.xml', 'llms.txt', '_headers'];
// Modified by Lakenode — 2026-12-12.
const LAKENODE_SEO_TITLE = 'Lakenode POS — Sell smarter. Tax compliant. M-Pesa ready.';
const LAKENODE_SEO_DESCRIPTION =
  'Lakenode is an offline-first point of sale for Kenyan retailers and restaurants. Sell smarter. Tax compliant. M-Pesa ready.';
const LAKENODE_SEO_KEYWORDS = ['POS', 'Billing Software', 'Offline POS', 'Online/Offline POS', 'open source POS'];

function read(...parts) {
  return fs.readFileSync(path.join(...parts), 'utf8');
}

function extractJsonLd(html, scriptId) {
  const match = html.match(
    new RegExp(`<script\\s+type="application/ld\\+json"\\s+id="${scriptId}">([\\s\\S]*?)<\\/script>`),
  );
  assert.ok(match, `${scriptId} JSON-LD script is missing`);
  return JSON.parse(match[1]);
}

test('frontend source carries machine-readable discovery files for the app domain', () => {
  for (const file of ROOT_FILES) {
    assert.ok(fs.existsSync(path.join(FRONTEND, file)), `${file} is missing from frontend/`);
  }

  const robots = read(FRONTEND, 'robots.txt');
  assert.match(robots, /^User-agent: \*/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, /Benjakusa\/Lakenode\/blob\/main\/frontend\/sitemap\.xml/);

  const sitemap = read(FRONTEND, 'sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(sitemap, /<loc>https:\/\/github\.com\/Benjakusa\/Lakenode<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/github\.com\/Benjakusa\/Lakenode\/blob\/main\/frontend\/login\.html<\/loc>/);
  assert.doesNotMatch(sitemap, /<loc>https:\/\/(?:www\.)?lakenode\.io\//);

  const llms = read(FRONTEND, 'llms.txt');
  assert.match(llms, /^# Lakenode POS$/m);
  assert.match(llms, /^Project home and source: https:\/\/github\.com\/Benjakusa\/Lakenode$/m);
  assert.match(llms, /^Documentation: https:\/\/github\.com\/Benjakusa\/Lakenode\/tree\/main\/docs$/m);
  assert.match(llms, /^Source licence: AGPL-3\.0-only/m);
  assert.match(llms, /POS; Billing Software; Offline POS; Online\/Offline POS; open source POS/);
  assert.doesNotMatch(llms, /https?:\/\/(?:www\.)?lakenode\.io(?:\/|$)/);

  const headers = read(FRONTEND, '_headers');
  assert.match(headers, /\/robots\.txt[\s\S]*Content-Type: text\/plain; charset=utf-8/);
  assert.match(headers, /\/llms\.txt[\s\S]*Content-Type: text\/plain; charset=utf-8/);
  assert.match(headers, /\/sitemap\.xml[\s\S]*Content-Type: application\/xml; charset=utf-8/);
  assert.match(
    headers,
    /\/static\/manifest\.webmanifest[\s\S]*Content-Type: application\/manifest\+json; charset=utf-8/,
  );
});

test('public app entry pages expose canonical POS metadata', () => {
  const index = read(FRONTEND, 'index.html');
  const login = read(FRONTEND, 'login.html');
  const keywordContent = LAKENODE_SEO_KEYWORDS.join(', ');

  for (const html of [index, login]) {
    assert.match(html, new RegExp(`<title>${LAKENODE_SEO_TITLE}</title>`));
    assert.match(html, new RegExp(`<meta name="description" content="${LAKENODE_SEO_DESCRIPTION}">`));
    assert.match(html, new RegExp(`<meta name="keywords" content="${keywordContent}">`));
    assert.match(html, /<meta name="robots" content="index, follow">/);
    assert.match(html, /<link rel="canonical" href="https:\/\/github\.com\/Benjakusa\/Lakenode">/);
    assert.doesNotMatch(html, /https?:\/\/(?:www\.)?lakenode\.io(?:\/|["'])/);
  }

  assert.match(login, /<meta property="og:title" content="Lakenode POS — Sell smarter\. Tax compliant\. M-Pesa ready\.">/);
  assert.match(login, /<meta property="og:url" content="https:\/\/github\.com\/Benjakusa\/Lakenode">/);
  assert.match(login, /<meta name="twitter:card" content="summary">/);
  assert.match(login, /<meta name="twitter:title" content="Lakenode POS — Sell smarter\. Tax compliant\. M-Pesa ready\.">/);

  const softwareSchema = extractJsonLd(login, 'lakenode-software-schema');
  assert.equal(softwareSchema['@context'], 'https://schema.org');
  assert.equal(softwareSchema['@type'], 'SoftwareApplication');
  assert.equal(softwareSchema.name, 'Lakenode POS');
  assert.equal(softwareSchema.url, 'https://github.com/Benjakusa/Lakenode');
  assert.equal(softwareSchema.codeRepository, 'https://github.com/Benjakusa/Lakenode');
  assert.equal(softwareSchema.applicationCategory, 'BusinessApplication');
  assert.equal(softwareSchema.softwareVersion, require('../package.json').version);
  assert.deepEqual(softwareSchema.keywords, LAKENODE_SEO_KEYWORDS);
});

test('gulp publishes discovery files into frontend/public', () => {
  const gulpIndex = read(FRONTEND, 'gulpfile.js', 'index.js');
  assert.match(gulpIndex, /function copyRootPublicFiles\(\)/);
  for (const file of ROOT_FILES) {
    assert.match(gulpIndex, new RegExp(`['"]${file.replace('.', '\\.')}['"]`));
  }
  assert.match(gulpIndex, /exports\.rootPublicFiles = copyRootPublicFiles/);
  assert.match(gulpIndex, /parallel\(copyRootPublicFiles,/);

  if (!fs.existsSync(PUBLIC)) return;
  for (const file of ROOT_FILES) {
    const built = path.join(PUBLIC, file);
    assert.ok(fs.existsSync(built), `${file} is missing from frontend/public after build`);
    assert.equal(read(FRONTEND, file), read(PUBLIC, file), `${file} changed during copy`);
  }
});

test('tenant frontend deploy checks discovery files before rsync', () => {
  const deployWorkflow = read(ROOT, '.github', 'workflows', 'deploy-frontend.yml');
  const developWorkflow = read(ROOT, '.github', 'workflows', 'deploy-develop.yml');
  for (const file of ['frontend/public/robots.txt', 'frontend/public/sitemap.xml', 'frontend/public/llms.txt']) {
    const escapedFile = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(deployWorkflow, new RegExp(escapedFile));
    assert.match(developWorkflow, new RegExp(escapedFile));
  }
});
