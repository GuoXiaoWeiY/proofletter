const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
for (const guide of ['salary-verification-letter', 'employment-verification-letter-template']) {
  test(guide + ' links to all three live tools inside the article', () => {
    const article = read(guide + '.html').match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)[1];
    const links = [...article.matchAll(/<a\b[^>]*\shref=["']([^"']+)["']/gi)].map(match => match[1]);
    for (const tool of ['rent-receipt', 'payment-receipt', 'payslip']) {
      const href = '/' + tool + '/';
      assert.ok(links.includes(href), 'Missing article link ' + href);
      assert.ok(read('sitemap.xml').includes('<loc>https://incomeproof.co' + href + '</loc>'));
      assert.ok(read(tool + '/index.html').includes('https://incomeproof.co' + href));
    }
  });
}
