const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { jsPDF } = require('../assets/jspdf.umd.min.js');

function receipt(tool, input) {
  const html = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
  const script = html.split('<script>').find(s => s.includes('function buildPDF'));
  const ctx = { window: { jspdf: { jsPDF } }, $: id => ({ value: input[id] || '' }) };
  vm.runInNewContext(script.slice(script.indexOf('  var IDS'),script.indexOf('  function safeName')), ctx);
  return ctx.buildPDF();
}

const common = { receiptNo: 'PAY-102', paidDate: '2026-12-20', amount: '1234.50', currency: 'USD', method: 'Card' };
const long = (length, end) => 'W'.repeat(length - end.length) + end;

for (const [tool, fields] of Object.entries({
  'payment-receipt': { payer: long(80,'ALPHA'), payee: long(80,'BRAVO'), payerAddr: long(140,'CHARLIE'),
    payeeAddr: long(140,'DELTA'), purpose: long(160,'FINAL') },
  'rent-receipt': { tenant: long(80,'ALPHA'), landlord: long(80,'BRAVO'), landlordAddr: long(140,'CHARLIE'),
    property: long(160,'DELTA'), note: long(240,'FINAL'), periodFrom: '2026-12-01', periodTo: '2026-12-31' }
})) {
  test(tool + ' exports long names, addresses and references without losing their endings', () => {
    const pdf = receipt(tool, { ...common, ...fields });
    const text = pdf.output().replace(/\) Tj\s*[^()]*\(/g, '');
    for (const value of Object.values(fields).filter(v => v.startsWith('W'))) assert.ok(text.includes(value), value.slice(-6));
    for (const marker of ['1,234.50','Paid by: Card','Signature of']) {
      assert.ok(text.includes(marker), marker);
    }
    assert.equal(pdf.getNumberOfPages(), 1);
  });
}

test('rent receipt carries every note line onto numbered continuation pages', () => {
  const note = Array.from({ length: 60 }, (_, i) => 'N' + (10 + i)).join('\n');
  const pdf = receipt('rent-receipt', { ...common, tenant: 'Alex', landlord: 'Morgan', property: 'Unit 2', note });
  const pages = pdf.output().split('endstream').filter(s => s.includes(' Tj'));
  assert.ok(pages.length > 1);
  assert.equal(pages.length, pdf.getNumberOfPages());
  pages.forEach((page, i) => {
    assert.ok(page.includes('PAY-102'));
    assert.ok(page.includes('Page ' + (i+1) + ' of ' + pages.length));
  });
  for (const line of note.split('\n')) assert.equal(pages.filter(p => p.includes('(' + line + ') Tj')).length, 1);
  assert.ok(pages.at(-1).includes('Signature of landlord'));
  assert.ok(pages.at(-1).includes('(N69) Tj'));
});
