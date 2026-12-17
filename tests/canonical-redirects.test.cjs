const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const source = readFileSync(join(__dirname, '..', '_worker.js'), 'utf8');
const worker = import('data:text/javascript,' + encodeURIComponent(source));

test('legacy host and extension redirect together while retaining attribution', async () => {
  const { default: handler } = await worker;
  const response = await handler.fetch(new Request('https://www.incomeproof.co/employment-verification-letter-for-visa.html?utm_source=example'), {});
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://incomeproof.co/employment-verification-letter-for-visa?utm_source=example');
});

test('tool index redirects to the directory and keeps its guide source', async () => {
  const { default: handler } = await worker;
  const response = await handler.fetch(new Request('https://incomeproof.co/rent-receipt/index.html?source=employment-verification-letter-for-apartment'), {});
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://incomeproof.co/rent-receipt/?source=employment-verification-letter-for-apartment');
});

test('retired invoice route preserves the asset handler response', async () => {
  const { default: handler } = await worker;
  const request = new Request('https://incomeproof.co/invoice-generator/');
  const missing = new Response('Not found', { status: 404 });
  const response = await handler.fetch(request, { ASSETS: { fetch(input) {
    assert.equal(input, request);
    return missing;
  } } });
  assert.equal(response, missing);
});
