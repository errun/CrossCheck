require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NextRequest } = require('next/server');
const { middleware } = require('../middleware.ts');

function visit(path, language, cookie) {
  const headers = {};
  if (language) headers['accept-language'] = language;
  if (cookie) headers.cookie = 'lang=' + cookie;
  return middleware(new NextRequest('https://rfpai.io' + path, { headers }));
}

test('first visits follow supported browser languages, weights and Chinese fallback', async () => {
  for (const [header, expected] of [
    ['en-US,en;q=0.9', '/en'], ['zh-Hant,en;q=0.7', '/zh'],
    ['zh;q=0.2, en-GB;q=0.8', '/en'], ['en;q=0,zh-CN', '/zh'],
    ['fr, en;q=0.5', '/en'], ['en;q=0', '/zh'], ['*', '/zh'], [undefined, '/zh'],
  ]) {
    const response = await visit('/', header);
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get('location')).pathname, expected, header);
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
});

test('explicit language wins over cookie and browser, preserving campaign and QA parameters', async () => {
  for (const [path, browser, cookie, destination] of [
    ['/?lang=en&qa=1&utm_source=abc', 'zh', 'zh', '/en?qa=1&utm_source=abc'],
    ['/?lang=zh', 'en', 'en', '/zh'], ['/', 'zh', 'en', '/en'],
    ['/', 'en', 'zh', '/zh'], ['/?lang=unknown', 'en', 'bad', '/en'],
  ]) {
    const response = await visit(path, browser, cookie);
    assert.equal(response.headers.get('location'), 'https://rfpai.io' + destination);
  }
});

test('explicit localized paths, tool pages and API routes stay directly accessible', async () => {
  for (const path of ['/zh', '/en', '/zh/bid-writer', '/compliance-matrix', '/api/analyze']) {
    assert.equal((await visit(path, 'en', 'zh')).headers.get('location'), null);
  }
});
