const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('formatter records one real edit per page without field data', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter', 'index.html'), 'utf8');
  const start = page.indexOf('  var startedEditing = false;');
  const code = page.slice(start, page.indexOf('  IDS.forEach', start));
  const calls = [];
  vm.runInNewContext(code + '\n' + [
    'onDocumentEdit({isTrusted:false});',
    'usingExample = true; onDocumentEdit({isTrusted:true});',
    'usingExample = false; onDocumentEdit({isTrusted:true,target:{value:"private"}});',
    'onDocumentEdit({isTrusted:true});',
  ].join('\n'), { paint() {}, usingExample: false, window: { ipTrack: event => calls.push({...event}) } });
  assert.deepEqual(calls, [{event:'tool_edit_start', tool:'document-formatter'}]);
});

test('formatter copies completed messages and handles unavailable clipboard', async () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter', 'index.html'), 'utf8');
  const start = page.indexOf("  $('copyBodyBtn').addEventListener");
  const source = page.slice(start, page.indexOf('  function validate(){', start));
  for (const mode of ['success', 'denied', 'placeholder', 'example']) {
    let handler, range, focused = false, selected = false;
    const writes = [];
    const tracked = [];
    const fields = {
      copyBodyBtn: { addEventListener: (_, fn) => { handler = fn; } },
      body: { value: mode === 'placeholder' ? '  Dear [name]' : 'Hello HR', setSelectionRange(a,b) { range = [a,b]; }, focus() { focused = true; }, select() { selected = true; } },
      msg: {},
    };
    vm.runInNewContext(source, {
      $: id => fields[id], templatePlaceholders: ['[name]'],
      usingExample: mode === 'example', window: { ipTrack: event => tracked.push({ ...event }) },
      navigator: { clipboard: { async writeText(value) { writes.push(value); if (mode === 'denied') throw new Error('denied'); } } },
    });
    await handler();
    assert.deepEqual(writes, mode === 'placeholder' ? [] : ['Hello HR']);
    assert.equal(focused, mode === 'denied' || mode === 'placeholder');
    assert.deepEqual(tracked, mode === 'success' ? [{ event: 'message_copy', tool: 'document-formatter' }] : mode === 'example' ? [{ event: 'example_message_copy', tool: 'document-formatter' }] : []);
    assert.equal(selected, mode === 'denied');
    if (mode === 'placeholder') assert.deepEqual(range, [7,13]);
  }
});

test('formatter blocks unchanged template placeholders only', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter', 'index.html'), 'utf8');
  const start = page.indexOf('  function remainingPlaceholders(');
  const validate = page.slice(start, page.indexOf('  function wrap(', start));
  for (const [body, tokens, expected] of [
    ['For [period]', ['[period]'], false],
    ['For December [see records]', ['[period]'], true],
    ['For [period]', [], true],
  ]) {
    const focused = [];
    const result = vm.runInNewContext(validate + 'validate()', {
      usingExample: false, templatePlaceholders: tokens,
      values: () => ({ title: 'Statement', senderName: 'Example', recipientName: 'Recipient', docDate: '2026-12-17', body }),
      $: id => ({ value: body, checked: true, focus: () => focused.push(id), setSelectionRange() {} }),
    });
    assert.equal(result, expected);
    assert.deepEqual(focused, expected ? [] : ['body']);
  }
});

test('self-employment guide opens an editable statement without confirming it', () => {
  const root = path.join(__dirname, '..');
  const guide = fs.readFileSync(path.join(root, 'self-employed-employment-verification-letter.html'), 'utf8');
  const tool = fs.readFileSync(path.join(root, 'document-formatter', 'index.html'), 'utf8');
  assert.ok(guide.includes('?template=self-employment-statement&amp;source=self-employed-employment-verification-letter'));
  const setup = tool.slice(tool.lastIndexOf('  clearAll();'), tool.indexOf('})();', tool.lastIndexOf('  clearAll();')));
  const template = tool.slice(tool.indexOf('  function setSelfEmploymentStatement(){'), tool.indexOf('  function validate(){'));
  for (const source of ['self-employed-employment-verification-letter', 'homepage', 'uber-doordash-proof-of-income-letter', '1099-freelance-income-verification-letter-for-landlord', 'unknown', 'homepage?private=value']) {
    const fields = { confirmReal: { checked: true } };
    const window = { location: { search: '?template=self-employment-statement&source=' + source } };
    vm.runInNewContext(template + setup, {
      window, URLSearchParams, isoToday: () => '2027-01-01', paint() {}, clearAll() { fields.confirmReal.checked = false; },
      $: id => fields[id] || (fields[id] = { addEventListener() {} }),
    });
    assert.equal(fields.docDate.value, '2027-01-01');
    if (source === 'uber-doordash-proof-of-income-letter' || source === '1099-freelance-income-verification-letter-for-landlord') {
      assert.equal(window.incomeproofSourcePage,source);
      assert.ok(fields.body.value.includes(source.startsWith('1099') ? '[property address]' : '[platform names]'));
      assert.equal(fields.confirmReal.checked,false);
      continue;
    }
    assert.equal(fields.title.value, 'Self-employment statement');
    assert.ok(fields.body.value.includes('[gross business revenue or net income]'));
    assert.equal(fields.confirmReal.checked, false);
    assert.equal(window.incomeproofSourcePage, ['homepage','self-employed-employment-verification-letter'].includes(source) ? source : undefined);
  }
});

test('homepage proof-of-income search snippet matches its destinations', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(page.includes('<title>Proof of Income Letter: Sample &amp; HR Request Template | IncomeProof</title>'));
  assert.ok(page.includes('<meta name="description" content="See a proof of income letter from an employer, check which pay details to request, and draft a free email to HR. Copy your request or save it as a PDF.">'));
  assert.ok(page.includes('"@type":"WebSite","name":"IncomeProof"'));
  assert.ok(page.includes('what employers can verify for proof-of-income letters and how to request one'));
  assert.ok(page.includes('<h1>Proof of Income Letter<br><em>Sample and HR Request Template</em></h1>'));
  assert.ok(page.includes('<h3>Document Formatter</h3>'));
  assert.ok(page.slice(page.indexOf('<h1>'), page.indexOf('<div class="badges">')).includes('<a class="hero-cta" href="/document-formatter/?template=hr-request&amp;source=homepage" data-event="cta_click" data-tool="document-formatter">Draft an email to HR →</a>'));
  assert.ok(page.includes('<meta property="og:description" content="See a proof of income letter from an employer, check which pay details to request, and draft a free email to HR. Copy your request or save it as a PDF.'));
  assert.ok(page.includes('<meta name="twitter:description" content="See a proof of income letter from an employer, check which pay details to request, and draft a free email to HR. Copy your request or save it as a PDF.'));
  assert.ok(page.includes('href="/employment-verification-letter-template"'));
  assert.ok(page.includes('href="/self-employed-employment-verification-letter"'));
  assert.ok(page.includes('must be issued and signed by the actual employer'));
  const notice = page.split('<div class="notice">')[1].split('</div>')[0];
  assert.ok(notice.includes('href="/document-formatter/?template=self-employment-statement&amp;source=homepage" data-event="cta_click" data-tool="document-formatter"'));
  const question = 'Can these tools create employment or income proof letters?';
  const faq = page.split('<summary>' + question + '</summary>')[1].trim().split('</p>')[0].slice(3);
  assert.ok(faq.includes('personal statement'));
  assert.ok(page.includes(JSON.stringify(faq)));
});

test('GitHub README links use a GA4 referral medium and identify their placement', () => {
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const links = readme.split('https://incomeproof.co/').slice(1).map(part => new URL('https://incomeproof.co/' + part.split(/[ )]/)[0]));
  const placements = new Set();
  const templates = [];
  assert.ok(links.some(link => link.pathname === '/'));
  for (const link of links) {
    const placement = link.searchParams.get('utm_content');
    assert.match(placement, /^repository_readme_[a-z_]+$/);
    assert.ok(!placements.has(placement), placement);
    placements.add(placement);
    assert.equal(link.searchParams.has('source'), false);
    if (link.searchParams.has('template')) {
      assert.equal(link.pathname, '/document-formatter/');
      templates.push(link.searchParams.get('template'));
    }
    assert.equal(link.searchParams.get('utm_source'), 'github');
    assert.equal(link.searchParams.get('utm_medium'), 'referral');
    assert.equal(link.searchParams.get('utm_campaign'), 'readme');
  }
  assert.deepEqual(templates.sort(), ['hr-request','self-employment-statement','visa-request']);
});

test('salary guide referrals send guide_click events consistently', () => {
  const files = ['index.html', 'employment-verification-letter-for-visa.html', 'employment-verification-letter-for-loan.html', 'what-is-proof-of-employment-letter.html'];
  for (const file of files) {
    const page = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const links = page.match(/<a\b[^>]*href="\/salary-verification-letter"[^>]*>/g) || [];
    assert.ok(links.length > 0, file + ' links to the salary guide');
    for (const link of links) {
      assert.match(link, /data-event="guide_click"/);
      assert.match(link, /data-tool="salary-verification-letter"/);
    }
  }
});

test('homepage links to the landlord proof-of-income guide with a descriptive tracked link', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(page, /<h3>Employment letter for a landlord<\/h3>/i);
  assert.match(page, /href="\/employment-verification-letter-for-apartment" data-event="guide_click" data-tool="employment-verification-letter-for-apartment">Read the apartment proof-of-income guide/i);
});

test('homepage links to the visa guide from its main guide section with a tracked description', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(page, /<h3>Employment letter for a visa<\/h3>/i);
  assert.match(page, /href="\/employment-verification-letter-for-visa" data-event="guide_click" data-tool="employment-verification-letter-for-visa">Read the employer letter guide for a visa/i);
});

test('homepage footer gives the HR writing guide a descriptive tracked link', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(page.includes('href="/how-to-write-employment-verification-letter" data-event="guide_click" data-tool="how-to-write-employment-verification-letter">How to Write an Employment Verification Letter</a>'));
});

test('homepage guide section links directly to the HR writing checklist', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(page.includes('<h3>How to write an employment verification letter</h3>'));
  assert.ok(page.includes('href="/how-to-write-employment-verification-letter" data-event="guide_click" data-tool="how-to-write-employment-verification-letter">Read the employment letter writing guide'));
});

test('homepage HR request email has a distinct tracked link label', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(page.includes('href="/how-to-write-employment-verification-letter#request-email" data-event="guide_click" data-tool="how-to-write-employment-verification-letter">Get the email template for asking HR</a>'));
});

test('apartment guide cross-links related loan and visa employment guides', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'employment-verification-letter-for-apartment.html'), 'utf8');
  assert.match(page, /employment letter guide for a loan<\/a>/i);
  assert.match(page, /employer letter guide for a visa<\/a>/i);
});

test('high-intent guide tool CTAs preserve their source page into the tool URL', () => {
  const cases = [
    ['employment-verification-letter-template.html', 'document-formatter', true],
    ['how-to-write-employment-verification-letter.html', 'document-formatter', true],
    ['salary-verification-letter.html', 'document-formatter', true],
    ['employment-verification-letter-for-apartment.html', 'document-formatter', true],
    ['employment-verification-letter-for-visa.html', 'document-formatter', true],
    ['employment-verification-letter-for-loan.html', 'payslip', true],
    ['self-employed-employment-verification-letter.html', 'document-formatter', true],
  ];
  for (const [file, tool, hasSource] of cases) {
    const page = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const links = [...page.matchAll(new RegExp(`<a\\b[^>]*href=\"([^\"]*${tool}[^\"]*)\"[^>]*data-event=\"cta_click\"[^>]*data-tool=\"${tool}\"`, 'g'))];
    assert.ok(links.length > 0, file + ' has a tracked ' + tool + ' CTA');
    const expectedSource = file.slice(0, -5);
    if (hasSource) for (const link of links) assert.ok(decodeURIComponent(link[1].replace(/&amp;/g, '&')).includes('source=' + expectedSource), file + ' passes its guide source');
  }
});

test('employment letter template identifies fiction and avoids universal timing claims', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'employment-verification-letter-template.html'), 'utf8');
  assert.ok(page.includes('fictional completed sample'));
  assert.ok(page.includes('The names, company, contact details, dates, and figures below are invented'));
  assert.ok(page.includes('Ask the recipient how recent the letter must be'));
  assert.ok(!page.includes('under 10 minutes'));
  assert.ok(!page.includes('60–90 days old'));
  assert.ok(!page.includes('the top reason letters are rejected'));
  const scripts = page.split('<script type="application/ld+json">').slice(1).map(part => part.split('</script>')[0].trim());
  for (const script of scripts) assert.doesNotThrow(() => JSON.parse(script));
});

for (const tool of ['rent-receipt', 'payslip']) {
  test(tool + ' validates period order', () => {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const source = page.match(/function validate\(\)\{[\s\S]*?\r?\n  \}/)[0];
    for (const [from, to, expected] of [['2026-12-02', '2026-12-01', false], ['2026-12-01', '2026-12-01', true], ['', '', tool === 'rent-receipt']]) {
      const focus = [];
      const fields = { employer: 'Example', employee: 'Example', landlord: 'Example', tenant: 'Example', property: 'Example', paidDate: '2026-12-03', payDate: '2026-12-03', amount: '100', method: 'Cash', periodFrom: from, periodTo: to };
      const result = vm.runInNewContext('(' + source + ')()', {
        values: () => fields, totals: () => ({ net: 100 }), earnings: [{ amount: '100' }],
        $: id => ({ checked: true, style: {}, querySelector: () => null, focus: () => focus.push(id) }),
      });
      assert.equal(result, expected);
      if (from > to) assert.deepEqual(focus, ['periodTo']);
    }
  });
}

for (const tool of ['rent-receipt', 'payment-receipt', 'payslip', 'document-formatter']) {
  test(tool, () => {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const match = page.match(/\$\('dlBtn'\)\.addEventListener\('click', (function\(\)\{[\s\S]*?\r?\n  \})\);/);
    assert.ok(match, 'download handler exists');
    assert.match(page, /function setSample\(\)\{\s*usingExample = true/);
    assert.match(page, /function clearAll\(\)\{\s*usingExample = false/);
    for (const mode of ['regular', 'example', 'failed', 'build-error', 'no-pdf', 'invalid', 'invalid-example', 'tracking-error']) {
      const calls = [];
      const msg = { style: {} };
      vm.runInNewContext('(' + match[1] + ')()', {
        usingExample: mode === 'example' || mode === 'invalid-example',
        $: () => msg,
        validate: () => !mode.startsWith('invalid'),
        needsBrowserFonts: () => false,
        values: () => ({}),
        safeName: () => 'fixture',
        setTimeout() {},
        buildPDF: () => {
          if (mode === 'build-error') throw new Error('build failed');
          if (mode === 'no-pdf') return null;
          return { save() {
            calls.push('save');
            if (mode === 'failed') throw new Error('save failed');
          } };
        },
        window: { incomeproofSourcePage: tool === 'document-formatter' ? 'salary-verification-letter' : '', ipTrack(event) {
          calls.push({ ...event });
          if (mode === 'tracking-error') throw new Error('tracking failed');
        } },
      });
      if(tool.endsWith('-receipt')) assert.equal(msg.hidden === false, ['regular','tracking-error'].includes(mode));
      assert.deepEqual(calls, mode === 'invalid' ? [{ event: 'download_validation_failed', tool }] : ['invalid-example', 'build-error', 'no-pdf'].includes(mode) ? [] : mode === 'failed' ? ['save'] : [
        'save', { event: mode === 'example' ? 'example_download' : 'download_click', tool },
      ], mode);
      if (mode === 'failed' || mode === 'build-error') assert.match(msg.textContent, /Download failed.*Print/);
      if (mode === 'tracking-error') assert.equal(msg.textContent, 'Your PDF download has started.');
    }
  });
}

test('document formatter preserves only approved HR guide sources', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter', 'index.html'), 'utf8');
  const source = page.match(/function setHrRequest\(\)\{[\s\S]*?\n  \}/)[0];
  const allowed = ['homepage', 'how-to-write-employment-verification-letter', 'employment-verification-letter-template', 'employment-verification-letter-for-apartment', 'employment-verification-letter-for-visa', 'salary-verification-letter', 'self-employed-employment-verification-letter'];
  for (const requested of [...allowed, 'unknown-page', '']) {
    const elements = Object.create(null);
    const window = {};
    vm.runInNewContext('(' + source + ')()', {
      params: { get: () => requested }, window,
      $: id => elements[id] || (elements[id] = { value: '', checked: false }),
      isoToday: () => '2026-12-16', paint() {},
    });
    assert.equal(window.incomeproofSourcePage, allowed.includes(requested) ? requested : '');
    if(requested==='homepage') assert.match(elements.body.value,/signed proof of income letter.*\[purpose\].*\[required job and pay details\][\s\S]*\[deadline\]/);
    const salary = requested === 'salary-verification-letter';
    const apartment = requested === 'employment-verification-letter-for-apartment';
    const title = salary ? 'Request for salary verification letter' : apartment ? 'Request for employment verification for a rental application' : 'Request for employment verification letter';
    assert.equal(elements.title.value, title);
    if (apartment) {
      assert.ok(elements.body.value.includes('[property manager or landlord]'));
      assert.ok(elements.body.value.includes('[deadline, format, and delivery instructions, if any]'));
      assert.ok(elements.body.value.includes('If the instructions below ask for compensation'));
      const template = elements.body.value;
      const placeholders = template.match(/\[[^\[\]\r\n]+\]/g);
      const validate = page.slice(page.indexOf('  function remainingPlaceholders('), page.indexOf('  function wrap('));
      for (const remaining of [...placeholders, null]) {
        const body = template.replace(/\[[^\[\]\r\n]+\]/g, token => token === remaining ? token : 'Example detail');
        const focused = [];
        const valid = vm.runInNewContext(validate + 'validate()', {
          usingExample: false, templatePlaceholders: placeholders,
          values: () => ({ title, senderName: 'Example', recipientName: 'HR', docDate: '2026-12-17', body }),
          $: id => ({ value: body, checked: true, focus: () => focused.push(id), setSelectionRange() {} }),
        });
        assert.equal(valid, remaining === null);
        assert.deepEqual(focused, remaining === null ? [] : ['body']);
      }
    }
    if (salary) assert.match(elements.body.value, /gross salary or hourly wage and pay frequency/);
    assert.equal(elements.confirmReal.checked, false);
  }
});

test('tool opens and follow-up events retain only approved internal sources', () => {
  const cases = [
    ['rent-receipt', 'employment-verification-letter-for-apartment', 'https://incomeproof.co/employment-verification-letter-for-apartment?private=value#request-email'],
    ...['rent-receipt','payment-receipt','payslip','document-formatter'].flatMap(tool => [
      [tool, 'homepage', 'https://incomeproof.co/?utm_source=directory&private=value#tools'],
      [tool, '', 'https://example.com/?private=value'],
      [tool, '', 'https://incomeproof.co/unknown?private=value'],
      [tool, '', ''],
    ]),
    ['payment-receipt', 'salary-verification-letter', 'https://incomeproof.co/salary-verification-letter'],
    ['rent-receipt', 'employment-verification-letter-for-apartment', '', '?source=employment-verification-letter-for-apartment'],
    ['rent-receipt', '', '', '?source=private-value'],
    ['payslip', 'employment-verification-letter-for-loan', 'https://incomeproof.co/employment-verification-letter-for-loan'],
    ['payslip', '', 'https://example.com/employment-verification-letter-for-apartment'],
    ['payslip', 'salary-verification-letter', '', '?source=salary-verification-letter'],
    ['payslip', '', '', '?source=private-value'],
    ['document-formatter', 'self-employed-employment-verification-letter', 'https://incomeproof.co/self-employed-employment-verification-letter'],
    ['document-formatter', 'uber-doordash-proof-of-income-letter', ''],
    ['document-formatter', '1099-freelance-income-verification-letter-for-landlord', ''],
    ['document-formatter', 'salary-verification-letter', ''],
    ['document-formatter', 'homepage', '', '?template=hr-request&source=homepage'],
  ];

  for (const [tool, expectedSource, referrer, search = ''] of cases) {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const marker = page.indexOf('window.ipTrack=emit;');
    assert.ok(marker !== -1, tool + ' has the shared analytics dispatcher');
    const scriptStart = page.lastIndexOf('<script>', marker);
    const scriptEnd = page.indexOf('</script>', marker);
    const source = page.slice(scriptStart + '<script>'.length, scriptEnd);
    const dataLayer = [];
    const gtagCalls = [];
    const window = { dataLayer };
    if (expectedSource && !referrer && tool === 'document-formatter') window.incomeproofSourcePage = expectedSource;
    const document = { referrer, addEventListener() {}, dispatchEvent() {} };
    const pathname = tool === 'document-formatter' ? '/document-formatter/' : '/' + tool + '/';

    const bootstrap = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(match => match[1].includes("gtag('config'"));
    assert.ok(bootstrap, tool + ' initializes Google Analytics');
    const context = vm.createContext(Object.assign(window, {
      window, document, URL, URLSearchParams,
      location: { pathname, search, origin: 'https://incomeproof.co' },
      CustomEvent: function () {},
    }));
    vm.runInContext(bootstrap[1], context);
    assert.deepEqual(Array.from(dataLayer[1]), ['config', 'G-CKLQTPQ3ZK']);
    const queueGtag = window.gtag;
    window.gtag = (...args) => { gtagCalls.push(args); queueGtag(...args); };
    vm.runInContext(source, context);
    assert.equal(dataLayer.at(-1)[1], 'tool_open');

    const event = dataLayer.find(item => item.event === 'tool_open');
    assert.ok(event, tool + ' emits a tool_open event');
    assert.equal(event.tool_name, tool);
    assert.equal(event.page_path, pathname);
    assert.equal(event.source_page, expectedSource);
    assert.equal(JSON.stringify(event).includes('private=value'), false);
    const analyticsEvent = gtagCalls.find(args => args[0] === 'event' && args[1] === 'tool_open');
    assert.ok(analyticsEvent, tool + ' sends tool_open through gtag');
    assert.equal(analyticsEvent[2].tool_name, tool);
    assert.equal(analyticsEvent[2].source_page, expectedSource);
    window.ipTrack({event:'download_click',tool});
    assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
    window.ipTrack({event:'download_validation_failed',tool});
    assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
    if (tool.endsWith('-receipt')) {
      window.ipTrack({event:'receipt_restart',tool});
      assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
    }
    if (tool !== 'document-formatter') {
      window.ipTrack({event:'tool_edit_start',tool});
      assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
    }
    if (tool === 'document-formatter') {
      window.ipTrack({event:'tool_edit_start',tool});
      assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
      window.ipTrack({event:'example_message_copy',tool});
      const exampleCopyEvent = dataLayer.filter(item => item && item.event === 'example_message_copy').at(-1);
      assert.ok(exampleCopyEvent);
      assert.equal(exampleCopyEvent.source_page, expectedSource);
      assert.equal(gtagCalls.at(-1)[1], 'example_message_copy');
      assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
      window.ipTrack({event:'message_copy',tool});
      const copyEvent = dataLayer.filter(item => item && item.event === 'message_copy').at(-1);
      assert.ok(copyEvent);
      assert.equal(copyEvent.source_page, expectedSource);
      assert.equal(gtagCalls.at(-1)[1], 'message_copy');
      assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
      window.ipTrack({event:'download_validation_failed',tool});
      assert.equal(gtagCalls.at(-1)[1], 'download_validation_failed');
      assert.equal(gtagCalls.at(-1)[2].source_page, expectedSource);
    }
    window.ipTrack({event:'example_download',tool});
    assert.equal(gtagCalls.at(-1)[2].source_page, '');
  }
});

test('404 recovery clicks send the destination tool to GA4', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', '404.html'), 'utf8');
  const match = page.match(/document\.addEventListener\('click',(function\(e\)\{[\s\S]*?\}),true\);/);
  assert.ok(match, '404 page has a click-tracking handler');
  const calls = [];
  const handler = vm.runInNewContext('(' + match[1] + ')', {
    location: { pathname: '/invoice-generator' },
    gtag: (...args) => calls.push(args),
  });
  const link = { getAttribute: key => ({ 'data-event': 'cta_click', 'data-tool': 'payment-receipt' })[key] || null };
  handler({ target: { closest: selector => selector === '[data-event]' ? link : null } });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [[
    'event', 'cta_click', { page_path: '/404', source_page: '404', tool_name: 'payment-receipt' },
  ]]);
});

test('visa request template uses visa-specific editable wording', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter', 'index.html'), 'utf8');
  const source = page.match(/function setVisaRequest\(\)\{[\s\S]*?\n  \}/)[0];
  for (const requestedSource of ['employment-verification-letter-for-visa', '', 'unknown-page']) {
    const elements = Object.create(null);
    const window = {};
    vm.runInNewContext('(' + source + ')()', {
      setHrRequest() { window.incomeproofSourcePage = requestedSource === 'employment-verification-letter-for-visa' ? requestedSource : ''; },
      window, $: id => elements[id] || (elements[id] = { value: '' }), paint() {},
    });
    assert.match(elements.title.value, /visa application/);
    assert.match(elements.body.value, /destination and visa category/);
    assert.match(elements.body.value, /approved leave dates/);
    assert.match(elements.body.value, /company policy/);
    assert.equal(window.incomeproofSourcePage, requestedSource === 'employment-verification-letter-for-visa' ? requestedSource : '');
  }
});

test('payment receipt guides users to label installments accurately', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'payment-receipt', 'index.html'), 'utf8');
  assert.match(page, /Installment 2 of 3/);
  assert.match(page, /Record only the amount actually received/);
});

test('receipt tools measure the first real edit without field data', () => {
  for (const tool of ['rent-receipt', 'payment-receipt']) {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const start = page.indexOf('  var startedEditing = false;');
    const source = page.slice(start, page.indexOf('  IDS.forEach', start));
    const calls = [];
    const context = vm.createContext({paint() {}, usingExample: false, window: {ipTrack: event => calls.push({...event})}});
    vm.runInContext(source, context);
    vm.runInContext('onReceiptEdit({isTrusted:false}); usingExample=true; onReceiptEdit({isTrusted:true});', context);
    assert.equal(calls.length, 0);
    vm.runInContext('usingExample=false; onReceiptEdit({isTrusted:true,target:{value:"private"}}); onReceiptEdit({isTrusted:true});', context);
    assert.deepEqual(calls, [{event:'tool_edit_start',tool}]);
  }
});

test('repeat rent receipts keep only reusable details and require a fresh confirmation', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'rent-receipt/index.html'), 'utf8');
  const source = page.match(/function startAnotherReceipt\(\)\{[\s\S]*?\r?\n  \}/)[0];
  const fields = {}, events = [];
  const $ = id => fields[id] ||= { value: 'private', checked: true, style: {}, focus() { this.focused = true; } };
  vm.runInNewContext(source + ';startAnotherReceipt();startAnotherReceipt()', {
    $, usingExample: false, paint() { $('repeatOffer').hidden = true; },
    window: { ipTrack(event) { events.push({...event}); } }
  });
  for (const id of ['receiptNo','paidDate','periodFrom','periodTo','amount','method','note']) assert.equal($(id).value, '');
  for (const id of ['landlord','landlordAddr','tenant','property','currency']) assert.equal($(id).value, 'private');
  assert.equal($('confirmReal').checked, false);
  assert.equal($('receiptNo').focused, true);
  assert.deepEqual(events, [{ event: 'receipt_restart', tool: 'rent-receipt' }]);
});

test('payslip blocks and focuses invalid earning and deduction amounts before export', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'payslip/index.html'), 'utf8');
  const source = page.match(/function validate\(\)\{[\s\S]*?\r?\n  \}/)[0];
  for (const host of ['earningsRows', 'deductionRows']) {
    const msg = {style: {}};
    let focused = false;
    const result = vm.runInNewContext('(' + source + ')()', {
      values: () => ({employer:'A', employee:'B', payDate:'2026-12-18', periodFrom:'2026-12-01', periodTo:'2026-12-15'}),
      totals: () => ({net:120}), earnings: [{amount:'100'}],
      $: id => id === 'msg' ? msg : {checked:true, querySelector(selector) {
        return id === host && selector === '.amt:invalid' ? {focus() { focused = true; }} : null;
      }}
    });
    assert.equal(result, false);
    assert.equal(focused, true);
    assert.match(msg.textContent, /decimal places/);
  }
});

test('payslip tracks one trusted edit on static fields or new line items without values', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'payslip/index.html'), 'utf8');
  const source = page.slice(page.indexOf('  var startedEditing = false;'), page.indexOf("  $('addEarning').addEventListener"));
  for (const id of ['employee','currency','earningsRows','deductionRows']) {
    const calls = [], handlers = {};
    const context = vm.createContext({
      IDS: ['employee','currency'], usingExample:true, paint() {},
      $: name => ({addEventListener(type, handler) { if (id === name) handlers[type] = handler; }}),
      window: {ipTrack(e) { calls.push({...e}); }}
    });
    vm.runInContext(source, context);
    const edit = handlers[id === 'currency' ? 'change' : 'input'];
    edit({isTrusted:true});
    context.usingExample = false;
    edit({isTrusted:false});
    assert.equal(calls.length, 0);
    edit({isTrusted:true, target:{value:'private'}});
    edit({isTrusted:true});
    assert.deepEqual(calls, [{event:'tool_edit_start',tool:'payslip'}]);
  }
});

test('payslip preview hides invalid totals and restores them after correction', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'payslip/index.html'), 'utf8');
  const source = page.match(/function paint\(\)\{[\s\S]*?\r?\n  \}/)[0];
  const nodes = {};
  let invalid = true;
  const $ = id => nodes[id] ||= {style:{}, querySelector: selector => invalid && id === 'deductionRows' && selector === '.amt:invalid'};
  const context = vm.createContext({$, window:{}, needsBrowserFonts:()=>false, usingExample:false, values:()=>({}), totals:()=>({earnings:100,deductions:invalid?-20:20,net:invalid?120:80}),
    readableDate: String, fmt: String, wordsFor: String, fillTable(){}, earnings:[], deductions:[]});
  vm.runInContext(source + ';paint()', context);
  assert.equal($('earningsTotal').textContent, '100');
  assert.equal($('deductionsTotal').textContent, '—');
  assert.equal($('pNet').textContent, '—');
  assert.match($('pNetWords').textContent, /decimal places/);
  invalid = false;
  vm.runInContext('paint()', context);
  assert.equal($('pNet').textContent, '80');
  assert.equal($('deductionsTotal').textContent, '20');
});
for (const tool of ['rent-receipt', 'payment-receipt']) {
  test(tool + ' rejects amounts that would round during export', () => {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const source = page.match(/function validate\(\)\{[\s\S]*?\r?\n  \}/)[0];
    for (const amount of ['0.001', '9.999', '0.01', '0.29', '1500.00']) {
      const msg = {style: {}};
      let focused;
      const valid = vm.runInNewContext('(' + source + ')()', {
        values: () => ({amount, payer:'A', payee:'B', landlord:'A', tenant:'B', property:'C', paidDate:'2026-12-18', method:'Cash'}),
        $: id => id === 'msg' ? msg : {checked:true, focus() { focused = id; }}
      });
      assert.equal(valid, !['0.001', '9.999'].includes(amount), amount);
      if (!valid) {
        assert.equal(focused, 'amount');
        assert.match(msg.textContent, /decimal places/);
      }
    }
  });
}

test('formatter guides users through remaining template fields in message order', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter', 'index.html'), 'utf8');
  assert.match(page, /id="nextPlaceholder"[^>]*hidden/);
  const script = page.split('<script>').find(s => s.includes('function onDocumentEdit')).split('</script>')[0];
  const fields = {};
  const document = { getElementById(id) {
    return fields[id] ||= { value: '', addEventListener(event, fn) { this[event] = fn; },
      focus() {}, setSelectionRange(a,b) { this.selected = this.value.slice(a,b); } };
  }};
  const window = { location: { search: '?template=hr-request&source=employment-verification-letter-for-apartment' } };
  vm.runInNewContext(script, {document, window, URLSearchParams});
  const {nextPlaceholder: button, body} = fields;
  assert.ok(button.textContent.includes('3 left'));
  body.value = '  [list the requested employment details] and [property manager or landlord] [notes]';
  for (const [count, token] of [[2,'[list the requested employment details]'],[1,'[property manager or landlord]'],[0,null]]) {
    body.input({isTrusted:true});
    assert.equal(button.hidden, count === 0);
    if (!count) break;
    assert.ok(button.textContent.includes(String(count)));
    button.click();
    assert.equal(body.selected, token);
    body.value = body.value.replace(token, 'Done');
  }
  fields.clearBtn.click();
  assert.equal(button.hidden, true);
});

test('payment receipts require a chosen method and isolate consecutive payments', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'payment-receipt/index.html'), 'utf8');
  assert.match(page, /<select id="method">\s*<option value="" disabled>/);
  const script = page.split('<script>').find(s => s.includes('function onReceiptEdit')).split('</script>')[0];
  const fields = {}, events = [], pdfs = [];
  const {jsPDF} = require('../assets/jspdf.umd.min.js');
  function ReceiptPDF(options) {
    const doc = new jsPDF(options);
    doc.save = () => pdfs.push(doc.output());
    return doc;
  }
  const $ = id => fields[id] ||= { value: '', style: {}, addEventListener(k,f) { this[k] = f; }, focus() { this.focused = true; } };
  vm.runInNewContext(script, {
    document: {getElementById: $}, window: {jspdf: {jsPDF: ReceiptPDF}, ipTrack(e) { events.push({...e}); }},
    setTimeout() {}, Date
  });
  assert.equal($('repeatOffer').hidden, true);
  const reusable = ['payer','payerAddr','payee','payeeAddr','currency'];
  const payment = ['receiptNo','paidDate','purpose','amount','method'];
  for (const id of reusable.concat(payment)) $(id).value = 'private';
  $('receiptNo').value = 'R-101';
  $('purpose').value = 'First installment';
  $('amount').value = '45.50';
  $('paidDate').value = '2026-12-10';
  $('method').value = '';
  $('confirmReal').checked = true;
  $('dlBtn').click();
  assert.equal($('method').focused, true);
  assert.equal($('repeatOffer').hidden, true);
  $('method').value = 'Cash';
  $('dlBtn').click();
  assert.equal($('repeatOffer').hidden, false);
  assert.match(pdfs[0], /First installment/);
  assert.match(pdfs[0], /Paid by: Cash/);
  $('repeatBtn').click();
  $('repeatBtn').click();
  for (const id of reusable) assert.equal($(id).value, 'private');
  for (const id of payment) assert.equal($(id).value, '');
  assert.equal($('confirmReal').checked, false);
  assert.equal($('receiptNo').focused, true);
  assert.equal($('repeatOffer').hidden, true);
  $('receiptNo').value = 'R-102';
  $('purpose').value = 'Final installment';
  $('amount').value = '54.50';
  $('paidDate').value = '2026-12-11';
  $('method').value = 'Card';
  $('confirmReal').checked = true;
  $('dlBtn').click();
  assert.equal(pdfs.length, 2);
  assert.match(pdfs[1], /Final installment/);
  assert.match(pdfs[1], /Paid by: Card/);
  assert.doesNotMatch(pdfs[1], /First installment|R-101|45\.50|Paid by: Cash/);
  assert.deepEqual(events, [
    {event:'download_validation_failed', tool:'payment-receipt'},
    {event:'download_click', tool:'payment-receipt'},
    {event:'receipt_restart', tool:'payment-receipt'},
    {event:'download_click', tool:'payment-receipt'}
  ]);
});

test('receipt feedback points to public issues without attaching document details', () => {
  for (const tool of ['payment-receipt', 'rent-receipt']) {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const faq = page.split('Can I reuse details or suggest a feature?').pop().split('</details>')[0];
    assert.match(faq, /public/i);
    assert.match(faq, /Do not include/i);
    const link = faq.match(/<a [^>]*>/)[0];
    assert.ok(link.includes('href="https://github.com/GuoXiaoWeiY/proofletter/issues"'));
    assert.ok(link.includes('rel="noopener noreferrer"'));
    assert.ok(link.includes('data-event="feedback_click"'));
    assert.ok(link.includes('data-tool="' + tool + '"'));
  }
});

test('PDF loading never gates form setup and only enables download when ready', () => {
  for (const tool of ['document-formatter','payslip','payment-receipt','rent-receipt']) {
    const html = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    assert.match(html, /<script defer id="pdfLibrary" src="\/assets\/jspdf\.umd\.min\.js"><\/script>/);
    assert.match(html, /id="dlBtn" disabled>Loading PDF/);
    assert.doesNotMatch(html, /id="(?:printBtn|copyBodyBtn)"[^>]*disabled/);
    const start = html.indexOf('  function updatePdfButton(');
    const code = html.slice(start, html.indexOf('  var IDS', start));
    for (const state of ['ready','error','missing']) {
      const fields = { dlBtn: { disabled: true }, pdfFontHint: { hidden: true }, pdfLibrary: { addEventListener(k,fn) { this[k]=fn; } } };
      const window = {};
      vm.runInNewContext(code, {window, $: id => fields[id]});
      assert.equal(fields.dlBtn.disabled, true);
      if (state === 'ready') window.jspdf = {jsPDF: function() {}};
      fields.pdfLibrary[state === 'error' ? 'error' : 'load']();
      assert.equal(fields.dlBtn.disabled, state !== 'ready');
      assert.match(fields.dlBtn.textContent, state === 'ready' ? /Download PDF/ : /Use Print/);
    }
  }
});

test('writing guide offers an editable HR request separately from blank formatting', () => {
  const source = 'how-to-write-employment-verification-letter';
  const guide = fs.readFileSync(path.join(__dirname, '..', source + '.html'), 'utf8');
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter/index.html'), 'utf8');
  const script = page.split('<script>').find(s => s.includes('function onDocumentEdit')).split('</script>')[0];
  const section = guide.split('id="request-email"')[1].split('<h2>')[0];
  assert.ok(section.includes('href="/document-formatter/?template=hr-request&amp;source=' + source + '"'));
  assert.ok(guide.includes('href="/document-formatter/?source=' + source + '"'));
  for (const prefix of ['', 'template=hr-request&']) {
    const fields = {};
    const window = {location:{search:'?' + prefix + 'source=' + source}};
    const document = {getElementById(id) {
      return fields[id] ||= {value:'', addEventListener() {}};
    }};
    vm.runInNewContext(script, {window, document, URLSearchParams});
    assert.equal(window.incomeproofSourcePage, source);
    assert.equal(fields.confirmReal.checked, false);
    if (!prefix) {
      assert.equal(fields.body.value, '');
      continue;
    }
    assert.match(fields.body.value, /job title, employment status, and start date/);
    for (const token of ['[Company]', '[Recipient]', '[date]', '[purpose]', '[delivery instructions]']) {
      assert.ok(fields.body.value.includes(token));
    }
    assert.equal(fields.nextPlaceholder.hidden, false);
  }
});
test('formatter protects unsupported names and symbols without counting print as a download', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter/index.html'), 'utf8');
  const script = page.split('<script>').find(s => s.includes('function onDocumentEdit')).split('</script>')[0];
  const fields = {}, events = [];
  const document = {getElementById(id) {
    return fields[id] ||= {value:'', style:{}, focus(){}, addEventListener(k,fn){this[k]=fn;}};
  }};
  let prints = 0, builds = 0;
  const window = {location:{search:''}, print(){prints++;}, ipTrack(e){events.push(e.event);},
    jspdf:{jsPDF:class {constructor(){builds++; throw Error('test stop');}}}};
  vm.runInNewContext(script, {document,window,URLSearchParams});
  fields.pdfLibrary.load();
  for(const [id,value] of Object.entries({title:'Letter',senderName:'张伟',recipientName:'López',body:'“Hello” — €100',docDate:'2026-12-20'})) fields[id].value=value;
  fields.senderName.input({isTrusted:true});
  assert.match(fields.dlBtn.textContent,/Save as PDF/);
  fields.dlBtn.click();
  assert.equal(prints,0);
  fields.confirmReal.checked=true;
  for(const [key,text] of [['senderName','张伟'],['body','₹500'],['signName','Аня'],['subject','أحمد']]){
    fields[key].value=text;
    fields[key].input({isTrusted:true});
    assert.equal(fields.pdfFontHint.hidden,false);
    fields.dlBtn.click();
    fields[key].value='López — €100';
    fields[key].input({isTrusted:true});
  }
  assert.equal(prints,4);
  assert.equal(builds,0);
  assert.equal(fields.pdfFontHint.hidden,true);
  assert.equal(fields.dlBtn.textContent,'Download PDF');
  assert.deepEqual(events,['tool_edit_start','download_validation_failed']);
  fields.dlBtn.click();
  assert.equal(builds,1);
});

for (const tool of ['payslip','payment-receipt','rent-receipt']) {
  test(tool + ' keeps the complete amount in words and detects unsupported text', () => {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const script = page.split('<script>').find(s => s.includes('function buildPDF'));
    const code = script.slice(script.indexOf('  var IDS'),script.indexOf('  function safeName'));
    const {jsPDF} = require('../assets/jspdf.umd.min.js');
    const fields = {}, $ = id => fields[id] ||= {value:''};
    const ctx = vm.createContext({$,window:{jspdf:{jsPDF}},document:{getElementById:$}});
    vm.runInContext(code,ctx);
    $('currency').value='INR';
    $('amount').value='987654321.67';
    if(tool==='payslip') ctx.earnings.push({desc:'Salary',amount:$('amount').value});
    const pdf = ctx.buildPDF().output();
    assert.match(pdf,/Rs\. 987,654,321\.67/);
    assert.ok(pdf.includes('67/100'));
    assert.equal(ctx.needsBrowserFonts(ctx.values()),false);
    $(tool==='payslip'?'employee':tool==='payment-receipt'?'payer':'tenant').value='张伟';
    assert.equal(ctx.needsBrowserFonts(ctx.values()),true);
    if(tool==='payslip'){
      ctx.deductions.push({desc:'扣款',amount:'10'});
      assert.equal(ctx.needsBrowserFonts({}),true);
    }
  });
}

test('homepage shows a fictional employer pay example next to the full template', () => {
  const home = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const card = home.split('<h2 id="sample-heading">Proof of income letter sample</h2>')[1]?.split('</section>')[0];
  assert.ok(card);
  assert.ok(home.indexOf('id="letter-sample"') < home.indexOf('id="income-guides"'));
  assert.match(card, /Fictional example/);
  assert.match(card, /gross base pay.*every two weeks/);
  assert.match(card, /href="\/employment-verification-letter-template" data-event="guide_click"/);
});


test('edited HR request emits one save initiation only after trusted PDF handoff', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'document-formatter/index.html'), 'utf8');
  const handler = page.match(/\$\('dlBtn'\)\.addEventListener\('click', (function\(\)\{[\s\S]*?\r?\n  \})\);/)[1];
  for(const mode of ['edited','sample','synthetic','unedited','invalid','failed','print']){
    const events = [];
    const context = {
      usingExample:mode==='sample', startedEditing:mode!=='unedited', countedPdfSave:false,
      validate:()=>mode!=='invalid', needsBrowserFonts:()=>mode==='print',
      paint(){}, setTimeout(){}, $:()=>({style:{}}), values:()=>({}), safeName:()=>'',
      buildPDF:()=>({save(){if(mode==='failed')throw Error('unavailable')}}),
      window:{print(){},ipTrack:e=>events.push({...e})}
    };
    const click=vm.runInNewContext('('+handler+')',context);
    click({isTrusted:mode!=='synthetic'});
    click({isTrusted:mode!=='synthetic'});
    assert.deepEqual(events.filter(e=>e.event==='pdf_save_initiated'),mode==='edited'?[{event:'pdf_save_initiated',tool:'document-formatter'}]:[],mode);
  }
});

test('freelance and gig editor links emit one CTA with the guide slug and no private URL data', () => {
  for (const slug of ['1099-freelance-income-verification-letter-for-landlord', 'uber-doordash-proof-of-income-letter']) {
    const html = fs.readFileSync(path.join(__dirname, '..', slug + '.html'), 'utf8');
    const selector = 'a[data-event="cta_click"][data-tool="document-formatter"]';
    const link = html.match(/<a href="\/document-formatter\/\?template=self-employment-statement&amp;source=([^"]+)" data-event="cta_click" data-tool="document-formatter">/);
    assert.equal(link?.[1], slug);
    const clicks = [];
    const anchor = {
      href: 'https://incomeproof.co/?private=secret', textContent: 'private',
      dataset: { event: 'cta_click', tool: 'document-formatter' },
      addEventListener(type, fn) { if (type === 'click') clicks.push(fn); }
    };
    const context = {
      document: { querySelector: key => key === selector ? anchor : null, referrer: 'https://example.org/private' },
      location: { pathname: '/' + slug, search: '?private=secret' }
    };
    context.window = context;
    for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInNewContext(script, context);
    assert.equal(clicks.length, 1, slug);
    clicks[0]();
    const events = [...context.dataLayer].filter(item => item[0] === 'event');
    assert.deepEqual(JSON.parse(JSON.stringify(events.map(item => [...item]))), [
      ['event', 'cta_click', { page_path: '/' + slug, tool_name: 'document-formatter', source_page: slug }]
    ]);
    context.gtag = undefined;
    assert.doesNotThrow(() => clicks[0]());
  }
});

test('sponsorship inquiries stay separate from document activity and work without analytics', () => {
  const home = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const about = fs.readFileSync(path.join(__dirname, '..', 'about.html'), 'utf8');
  assert.ok(home.split('<footer>')[1].includes('href="/about#sponsorship" data-event="sponsor_info_click"'));
  assert.ok(about.includes('id="sponsorship"'));
  const href = about.match(/id="sponsor-email" href="([^"]+)"/)[1];
  const mail = new URL(href);
  assert.equal(mail.protocol, 'mailto:');
  assert.equal(mail.pathname, 'hello@incomeproof.co');
  assert.deepEqual([...mail.searchParams], [['subject', 'IncomeProof sponsorship inquiry']]);
  const calls = [];
  const listeners = [];
  const link = { href, addEventListener(type, callback) { if (type === 'click') listeners.push(callback); } };
  const context = { document: { getElementById: id => id === 'sponsor-email' ? link : null },
    window: { gtag: (...args) => calls.push(args) } };
  const script = [...about.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(m => m[1].includes('sponsor_contact_click'));
  vm.runInNewContext(script[1], context);
  assert.equal(listeners.length, 1);
  assert.equal(calls.length, 0);
  listeners[0]();
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['event', 'sponsor_contact_click', { source_page: 'about' }]]);
  context.window.gtag = undefined;
  assert.doesNotThrow(() => listeners[0]());
});
