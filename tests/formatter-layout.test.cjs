const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { jsPDF } = require('../assets/jspdf.umd.min.js');

function exportLetter(fields, usingExample = false) {
  const page = fs.readFileSync(path.join(__dirname, '../document-formatter/index.html'), 'utf8');
  const code = page.slice(page.indexOf('  function wrap(doc'), page.indexOf('  function safeName'));
  const lines = [];
  function measuredPDF(options) {
    const pdf = new jsPDF(options);
    const write = pdf.text;
    pdf.text = function (text, x, y, opts) {
      for (const [i, str] of [text].flat().entries()) {
        if (!str) continue;
        const width = pdf.getTextWidth(str);
        const left = x - (opts?.align === 'right' ? width : opts?.align === 'center' ? width / 2 : 0);
        lines.push({ str, page: pdf.getCurrentPageInfo().pageNumber, left, right: left + width,
          y: y + i * pdf.getLineHeight() / pdf.internal.scaleFactor });
      }
      return write.apply(this, arguments);
    };
    return pdf;
  }
  const ctx = { window: { jspdf: { jsPDF: measuredPDF } }, usingExample, values: () => fields, readableDate: () => '29 December 2026' };
  vm.runInNewContext(code, ctx);
  const pdf = ctx.buildPDF();
  assert.ok(pdf.output().startsWith('%PDF-'));
  return { lines, pages: pdf.getNumberOfPages() };
}

test('formatter preserves long fields within the margins and keeps signatures above the footer', () => {
  const fields = { title: 'W'.repeat(115) + 'TITLE', senderName: 'W'.repeat(74) + 'SENDER',
    senderContact: 'W'.repeat(175) + 'PHONE', recipientName: 'W'.repeat(74) + 'OFFICE',
    recipientContact: 'W'.repeat(175) + 'EMAIL', subject: 'W'.repeat(155) + 'TOPIC',
    body: 'Line of text\n'.repeat(70) + 'Final message', signName: 'W'.repeat(74) + 'SIGNED' };
  const { lines, pages } = exportLetter(fields);
  assert.ok(pages > 1);
  const content = lines.map(l => l.str).join('');
  for (const value of Object.values(fields)) assert.ok(content.includes(value.replace(/\n/g, '')), value.slice(-6));
  for (const line of lines) {
    assert.ok(line.left >= 19.99 && line.right <= 190.01, line.str);
    if (line.str.includes('SIGNED')) assert.ok(line.y <= 274);
  }
});

test('formatter page numbers never cover footer text on short or example letters', () => {
  for (const example of [true, false]) {
    const { lines, pages } = exportLetter({ title: 'Letter', body: 'Hello' }, example);
    assert.equal(pages, 1);
    const footer = lines.filter(l => l.y > 278);
    assert.equal(footer.length, 3);
    for (const line of footer) for (const other of footer) {
      if (line === other || Math.abs(line.y - other.y) >= 4) continue;
      assert.ok(line.right + 2 <= other.left || other.right + 2 <= line.left, line.str);
    }
  }
});

test('formatter moves the complete signature block when the last line approaches the footer', () => {
  const signaturePages = new Set();
  for (let n = 20; n <= 32; n++) {
    const { lines } = exportLetter({ title: 'Letter', senderName: 'Alex', recipientName: 'Pat',
      body: Array(n).fill('Message').join('\n'), closing: 'Regards', signName: 'W'.repeat(74) + 'SIGNED' });
    const closing = lines.find(line => line.str === 'Regards,');
    const signature = lines.find(line => line.str.endsWith('SIGNED'));
    assert.equal(signature.page, closing.page);
    assert.ok(signature.y <= 274);
    signaturePages.add(signature.page);
  }
  assert.deepEqual([...signaturePages], [1, 2]);
});
