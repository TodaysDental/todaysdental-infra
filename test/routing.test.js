// The addresses must answer as they did on Amplify. The expected values were
// recorded from the live websites on 2026-12-29, before the move.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

function load(file, kvs) {
  const code = readFileSync(new URL(`../functions/${file}`, import.meta.url), 'utf8')
    .replace("import cf from 'cloudfront';", '');
  assert.ok(Buffer.byteLength(code) < 10_000, `${file} is over CloudFront's 10 KB limit`);
  return new Function('cf', 'console', `${code}\nreturn handler;`)({ kvs: () => kvs }, { log() {} });
}

async function answer(handler, address) {
  const [uri, search] = address.split('?');
  const querystring = {};
  for (const [name, value] of new URLSearchParams(search)) {
    if (!querystring[name]) querystring[name] = { value };
    else (querystring[name].multiValue ??= [{ value: querystring[name].value }]).push({ value });
  }
  const result = await handler({ request: { method: 'GET', uri, querystring, headers: {} } });
  return result.statusCode ? `${result.statusCode} ${result.headers.location.value}` : result.uri;
}

const list = (...known) => ({ exists: async (key) => known.includes(key) });
const broken = { exists: async () => { throw new Error('unavailable'); } };

function check(name, handler, expected) {
  for (const [address, wanted] of Object.entries(expected)) {
    test(`${name} ${address}`, async () => assert.equal(await answer(handler, address), wanted));
  }
}

check('flowance', load('flowance.js'), {
  '/': '/index.html',
  '/index': '/index.html',
  '/index.html': '/index.html',
  '/404': '/404.html',
  '/404.html': '/404.html',
  '/platform/': '/platform/index.html',
  '/platform/?x=1': '/platform/index.html',
  '/platform/index.html': '/platform/index.html',
  '/platform': '301 /platform/',
  '/platform?x=1': '301 /platform/?x=1',
  '/platform?a=1&a=2&b': '301 /platform/?a=1&a=2&b',
  '/platform.html': '301 /platform/',
  '/platform.html?x=1': '301 /platform/?x=1',
  '/blog/nope': '301 /blog/nope/',
  '/blog/nope.html': '301 /blog/nope/',
  '/a%20b': '301 /a%20b/',
  '/.well-known/x': '301 /.well-known/x/',
  '/nope.a/b': '301 /nope.a/b/',
  '/nope/index.html': '/nope/index.html', // missing in S3: 404
  '/404.html/': '/404.html/index.html', // missing in S3: 404
  '/robots.txt': '/robots.txt',
  '/nope.png': '/nope.png',
  '//platform': '//platform', // missing in S3: 404
  '//evil.example/x.html': '//evil.example/x.html',
});

const partnersPages = list('/about', '/blog', '/services', '/services/accounting');
check('partners', load('partners.js', partnersPages), {
  '/': '/index.html',
  '/index': '/index.html',
  '/index.html': '/index.html',
  '/404': '/404.html',
  '/404.html': '/404.html',
  '/about': '/page-html/about.html',
  '/about?x=1': '/page-html/about.html',
  '/services/accounting': '/page-html/services/accounting.html',
  '/page-html/about': '/page-html/about.html',
  '/page-html/about.html': '/page-html/about.html',
  '/about/': '301 /about',
  '/about/?x=1': '301 /about?x=1',
  '/services/accounting/': '301 /services/accounting',
  '/About': '301 /About/',
  '/nope': '301 /nope/',
  '/nope?x=1': '301 /nope/?x=1',
  '/services/nope': '301 /services/nope/',
  '/page-html/nope': '301 /page-html/nope/',
  '/.well-known/nope': '301 /.well-known/nope/',
  '/about.html': '301 /about/',
  '/nope.html': '301 /nope/',
  '/nope/': '302 /404.html',
  '/nope/?x=1': '302 /404.html?x=1',
  '/404/': '302 /404.html',
  '/assets/': '302 /404.html',
  '/page-html/about/': '302 /404.html',
  '/about/index.html': '302 /404.html',
  '/index.html/': '302 /404.html',
  '//about': '302 /404.html',
  '//evil.example/': '302 /404.html',
  '/.well-known/ard.json': '/.well-known/ard.json',
  '/sitemap.xml': '/sitemap.xml',
});
check('partners without its page list', load('partners.js', broken), {
  '/': '/index.html',
  '/about': '/page-html/about.html',
  '/robots.txt': '/robots.txt',
});

const servicesPages = list('/about', '/blog', '/marketing-setup');
check('services', load('services.js', servicesPages), {
  '/': '/index.html',
  '/index.html': '/index.html',
  '/404.html': '/index.html',
  '/404': '/index.html',
  '/index': '/index.html',
  '/about': '/page-html/about.html',
  '/about?x=1': '/page-html/about.html',
  '/about/': '/index.html',
  '/About': '/index.html',
  '/nope': '/index.html',
  '/a/b/c': '/index.html',
  '/files/': '/index.html',
  '/nope.zip': '/index.html',
  '/nope.PNG': '/index.html',
  '/nope.a/b': '/index.html',
  '/page-html/about': '/index.html',
  '/page-html/about.html': '/index.html',
  '//about': '/index.html',
  '/Our-Story': '/index.html',
  '/constructor': '/index.html',
  '/our-story': '301 /about',
  '/our-story/': '301 /about',
  '/our-story?x=1': '301 /about?x=1',
  '/claims-sending': '301 /claims-management',
  '/pending-claims-management/': '301 /claims-management',
  '/dental-professionals': '301 /careers',
  '/about.html?x=1': '301 /about?x=1',
  '/marketing-setup.html': '301 /marketing-setup',
  '/credentialing.html': '301 /credentialing',
  '/strategic-consulting.html': '301 /strategic-consulting',
  '/BookKeeping.html': '301 /bookkeeping',
  '/bookkeeping.html': '301 /bookkeeping',
  '/parternership.html': '301 /partnership',
  '/files/Mar_Setup-E-Book.pdf': '/files/Mar_Setup-E-Book.pdf',
  '/nope.png': '/nope.png',
  '/nope.md': '/nope.md',
});
check('services without its page list', load('services.js', broken), {
  '/': '/index.html',
  '/about': '/page-html/about.html',
});
