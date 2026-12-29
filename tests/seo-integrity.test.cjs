const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const localHosts = new Set(['incomeproof.co', 'www.incomeproof.co', 'incomeproof.pages.dev']);

function htmlFiles(directory = root) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '.git' ? [] : htmlFiles(fullPath);
    return entry.isFile() && entry.name.toLowerCase().endsWith('.html') ? [fullPath] : [];
  });
}

function decodeHtml(value) {
  return value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
}

function sitePath(urlPath) {
  const clean = decodeURIComponent(urlPath).replace(/^\/+/, '');
  return clean ? clean : 'index.html';
}

function targetCandidates(urlPath) {
  const relative = sitePath(urlPath);
  if (relative.endsWith('/')) return [path.join(root, relative, 'index.html')];
  if (path.extname(relative)) return [path.join(root, relative)];
  return [path.join(root, relative + '.html'), path.join(root, relative, 'index.html')];
}

function anchorsIn(html) {
  return new Set([...html.matchAll(/\b(?:id|name)\s*=\s*(["'])(.*?)\1/gi)].map(match => decodeHtml(match[2])));
}

function localUrl(href, sourceUrl) {
  const url = new URL(href, sourceUrl);
  return ['http:', 'https:'].includes(url.protocol) && localHosts.has(url.hostname) ? url : null;
}

function redirects() {
  const file = path.join(root, '_redirects');
  if (!fs.existsSync(file)) return new Set();
  return new Set(fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => line.split(/\s+/)[0]));
}

test('local links resolve to files or declared redirects and fragments exist', () => {
  const redirectPaths = redirects();
  const failures = [];

  for (const source of htmlFiles()) {
    const html = fs.readFileSync(source, 'utf8');
    const sourceUrl = 'https://incomeproof.co/' + path.relative(root, source).replace(/\\/g, '/');
    for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/gi)) {
      const href = decodeHtml(match[2]).trim();
      if (!href) continue;
      const url = localUrl(href, sourceUrl);
      if (!url) continue;

      const candidates = targetCandidates(url.pathname);
      const target = candidates.find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
      if (!target) {
        if (!redirectPaths.has(url.pathname)) failures.push(path.relative(root, source) + ' -> ' + href);
        continue;
      }
      if (url.hash) {
        const targetHtml = fs.readFileSync(target, 'utf8');
        if (!anchorsIn(targetHtml).has(decodeURIComponent(url.hash.slice(1)))) {
          failures.push(path.relative(root, source) + ' -> missing ' + url.hash + ' in ' + path.relative(root, target));
        }
      }
    }
  }

  assert.deepEqual(failures, []);
});

test('absolute same-site URLs are included in link validation', () => {
  assert.equal(localUrl('https://incomeproof.co/payment-receipt/', 'https://incomeproof.co/').pathname, '/payment-receipt/');
  assert.equal(localUrl('https://example.com/article', 'https://incomeproof.co/'), null);
  assert.equal(localUrl('mailto:hello@incomeproof.co', 'https://incomeproof.co/'), null);
});

test('sitemap URLs resolve to pages with matching canonical URLs', () => {
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/gi)].map(match => decodeHtml(match[1].trim()));
  assert.ok(urls.length > 0, 'sitemap contains URLs');
  assert.equal(new Set(urls).size, urls.length, 'sitemap URLs are unique');

  for (const value of urls) {
    const url = new URL(value);
    assert.equal(url.hostname, 'incomeproof.co', value + ' uses the canonical host');
    const target = targetCandidates(url.pathname).find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
    assert.ok(target, value + ' resolves to a local page');
    const html = fs.readFileSync(target, 'utf8');
    const canonical = html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["']/i);
    assert.ok(canonical, path.relative(root, target) + ' declares a canonical URL');
    assert.equal(decodeHtml(canonical[1]), value, value + ' matches its page canonical');
  }
});

test('all JSON-LD script blocks parse as JSON', () => {
  let count = 0;
  for (const file of htmlFiles()) {
    const html = fs.readFileSync(file, 'utf8');
    for (const match of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      count++;
      assert.doesNotThrow(() => JSON.parse(match[1].trim()), path.relative(root, file));
    }
  }
  assert.ok(count > 0, 'site includes structured data');
});

test('salary guide targets salary and wage verification intent in its search snippet', () => {
  const html = fs.readFileSync(path.join(root, 'salary-verification-letter.html'), 'utf8');
  assert.match(html, /<title>Salary &amp; Wage Verification Letter: HR Guide \| IncomeProof<\/title>/i);
  assert.match(html, /<meta name="description" content="Need a salary or wage verification letter\?/i);
  assert.match(html, /<h1>Salary and Wage Verification Letter: What HR Can Confirm<\/h1>/i);
  assert.match(html, /"headline":"Salary & Wage Verification Letter: HR Guide"/i);
  assert.match(html, /property="og:title" content="Salary &amp; Wage Verification Letter: HR Guide"/i);
  assert.match(html, /name="twitter:title" content="Salary &amp; Wage Verification Letter: HR Guide"/i);
  assert.match(html, /dateModified":"2026-12-17/);
  assert.match(html, /Updated December 17, 2026/);
  assert.match(html, /<strong>salary verification letter<\/strong>, sometimes called a wage verification letter/i);
  assert.match(html, /one type of employer proof of income, with a focus on salary or wages/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/incomeproof\.co\/salary-verification-letter">/i);
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/incomeproof\.co\/salary-verification-letter<\/loc>\s*<lastmod>2026-12-17<\/lastmod>/i);
});

test('apartment guide aligns its search title and heading with landlord letter queries', () => {
  const html = fs.readFileSync(path.join(root, 'employment-verification-letter-for-apartment.html'), 'utf8');
  assert.match(html, /<title>Employment Letter for a Landlord: Proof of Income Guide \| IncomeProof<\/title>/i);
  assert.match(html, /<meta name="description" content="Applying for an apartment\? See what an employment letter for a landlord should verify/i);
  assert.match(html, /<h1>Employment Letter for a Landlord: What to Request Before You Apply<\/h1>/i);
  assert.match(html, /canonical" href="https:\/\/incomeproof\.co\/employment-verification-letter-for-apartment"/i);
});

test('visa guide removes duplicate request prompts and unsupported employer promises', () => {
  const html = fs.readFileSync(path.join(root, 'employment-verification-letter-for-visa.html'), 'utf8');
  assert.match(html, /dateModified":"2026-12-17/);
  assert.match(html, /Updated December 17, 2026/);
  const intro = html.slice(html.indexOf('<h1>'), html.indexOf('<h2>'));
  assert.ok(intro.includes('href="/document-formatter/?template=visa-request&amp;source=employment-verification-letter-for-visa" data-event="cta_click" data-tool="document-formatter"'));
  assert.ok(intro.includes('href="#visa-next-heading"'));
  assert.ok(intro.indexOf('template=visa-request') < intro.indexOf('An employer letter can document'));
  assert.equal((html.match(/template=visa-request/g) || []).length, 2);
  assert.equal((html.match(/href="#visa-next-heading"/g) || []).length, 1);
  assert.match(html, /Employer practices vary. Ask HR what it is authorized to confirm under company policy/i);
  assert.doesNotMatch(html, /many will state an income range or annual figure/i);
});

test('HR writing guide avoids blanket claims about salary disclosure and letter freshness', () => {
  const html = fs.readFileSync(path.join(root, 'how-to-write-employment-verification-letter.html'), 'utf8');
  assert.match(html, /dateModified":"2026-12-17/);
  assert.match(html, /Updated December 17, 2026/);
  assert.match(html, /check whether the recipient sets a freshness window/i);
  assert.match(html, /any required consent is obtained, and company policy permits disclosure/i);
  assert.match(html, /Add verification contact details only if company policy permits/i);
  assert.doesNotMatch(html, /loans and rentals almost always do/i);
});

test('self-employment guide includes a clearly fictional completed sample and current sitemap date', () => {
  const html = fs.readFileSync(path.join(root, 'self-employed-employment-verification-letter.html'), 'utf8');
  assert.match(html, /<h3>Fictional completed example<\/h3>/i);
  assert.match(html, /\$48,000 in gross business revenue and \$31,500 in net business profit/i);
  assert.match(html, /The name, business, dates, and amounts in this example are fictional/i);
  assert.match(html, /dateModified":"2026-12-17/);
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/incomeproof\.co\/self-employed-employment-verification-letter<\/loc><lastmod>2026-12-17<\/lastmod>/i);
});

test('404 recovery page preserves the true 404 and offers a relevant payment receipt path', () => {
  const html = fs.readFileSync(path.join(root, '404.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex, follow">/i);
  assert.doesNotMatch(html, /seven short guides/i);
  assert.match(html, /does not create invoices or tax documents/i);
  assert.match(html, /href="\/payment-receipt\/"[^>]*data-tool="payment-receipt"/i);
  assert.match(html, /href="\/document-formatter\/"[^>]*data-tool="document-formatter"/i);
  assert.match(html, /gtag\('event','page_not_found'\);/);
  assert.doesNotMatch(html, /gtag\('event','page_not_found',\s*\{/);
  assert.match(html, /gtag\('config', 'G-CKLQTPQ3ZK', \{send_page_view:false,page_location:'https:\/\/incomeproof\.co\/404'\}\);/);
  assert.doesNotMatch(html, /location\.pathname/);
  assert.match(html, /gtag\('event',link\.getAttribute\('data-event'\)/);
});

test('privacy notice names the analytics services and explains excluded document data', () => {
  const html = fs.readFileSync(path.join(root, 'privacy.html'), 'utf8');
  assert.match(html, /Google Analytics 4 and Cloudflare Web Analytics/i);
  assert.match(html, /We do not send the personal details entered into a document to analytics/i);
});

test('rent receipt hero provides a tracked shortcut to the form', () => {
  const html = fs.readFileSync(path.join(root, 'rent-receipt', 'index.html'), 'utf8');
  assert.match(html, /<a class="hero-cta" href="#receipt-details" data-event="cta_click" data-tool="rent-receipt">Start a rent receipt<\/a>/);
  assert.match(html, /<h2 id="receipt-details" tabindex="-1">Receipt details<\/h2>/);
});

test('Cloudflare Pages is the sole source of the Web Analytics beacon', () => {
  for (const file of htmlFiles()) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /<script\b[^>]*static\.cloudflareinsights\.com\/beacon\.min\.js/i, path.relative(root, file));
  }
});
