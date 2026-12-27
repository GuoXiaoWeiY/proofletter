// Run with ego-browser nodejs -e "await import('file:///absolute/path/tests/mobile.mjs')"
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';

const tools = ['rent-receipt', 'payment-receipt', 'payslip'];
const guides = ['salary-verification-letter', 'employment-verification-letter-template'];
const files = new Map();
for (const slug of [...tools, ...guides]) {
  const path = tools.includes(slug) ? slug + '/index.html' : slug + '.html';
  files.set('/' + slug, await readFile(new URL('../' + path, import.meta.url)));
}
const server = createServer((req, res) => {
  if (!files.has(req.url)) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:"});
  res.end(files.get(req.url));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
// Finish in a separate round with (await useTaskSpace('income-fit')).finish({keep:[]})
const existing = (await listTaskSpaces()).find(s => s.name === 'income-fit');
const task = existing ? await useTaskSpace('income-fit') : await createTaskSpace('income-fit');
const page = existing ? task.page('p2') : await task.newPage();
const failures = [];
try {
  for (const slug of [...tools, ...guides]) {
    await page.goto('http://127.0.0.1:' + server.address().port + '/' + slug);
    if (tools.includes(slug)) {
      const sample = 'Sample' + 'A'.repeat(74);
      await page.evaluate(sample => {
        const input = document.querySelector('#landlord, #payer, #employer');
        input.value = sample;
        input.dispatchEvent(new Event('input', {bubbles:true}));
      }, sample);
      await page.waitForFunction(sample => document.querySelector('.paper').textContent.includes(sample), sample, {timeout:3000});
    }
    for (const width of [320, 360, 375, 390, 412, 430, 480, 540, 768, 941, 1280]) {
      await page.cdp('Emulation.setDeviceMetricsOverride', {width, height:844, mobile:width < 768, deviceScaleFactor:1});
      const result = await page.evaluate(({width, isTool, tools}) => {
        const root = document.documentElement;
        const errors = [];
        if (Math.abs(root.clientWidth - width) > 20 || root.scrollWidth > root.clientWidth)
          errors.push('document ' + root.scrollWidth + '/' + root.clientWidth);
        if (isTool) {
          for (const selector of ['.form-panel','.preview-panel','.paper','.btn-primary','.p-sign']) {
            const el = document.querySelector(selector);
            if (!el || !el.offsetWidth || el.scrollWidth > el.clientWidth + 1) errors.push(selector);
          }
          if (width <= 430) {
            if (getComputedStyle(document.querySelector('.paper')).paddingLeft !== '16px') errors.push('preview padding');
            if (getComputedStyle(document.querySelector('.p-sign')).flexDirection !== 'column') errors.push('signature');
          }
        } else {
          for (const tool of tools) {
            if (![...document.links].some(a => a.pathname === '/' + tool + '/' && a.offsetWidth)) errors.push(tool);
          }
        }
        return errors;
      }, {width, isTool:tools.includes(slug), tools});
      if (result.length) failures.push([slug,width,result]);
    }
    if (tools.includes(slug)) {
      await page.cdp('Emulation.setEmulatedMedia', {media:'print'});
      const printOK = await page.evaluate(() => !document.querySelector('.form-panel').offsetWidth && !!document.querySelector('.paper').offsetWidth);
      await page.cdp('Emulation.setEmulatedMedia', {media:''});
      if (!printOK) failures.push([slug,'print']);
    }
  }
  console.log('Layout failures:', failures);
  assert.equal(failures.length, 0);
  console.log('PASS: 55 layouts, 3 print previews');
} finally {
  server.close();
}
