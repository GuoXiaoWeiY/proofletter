const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { jsPDF } = require('../assets/jspdf.umd.min.js');

function exportPay(fields, earnings, deductions, sample = false) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'payslip/index.html'), 'utf8');
  const script = html.split('<script>').find(s => s.includes('function buildPDF'));
  const ctx = { window: { jspdf: { jsPDF } }, $: id => ({ value: fields[id] || '' }) };
  vm.runInNewContext(script.slice(script.indexOf('  var IDS'), script.indexOf('  function safeName')), ctx);
  Object.assign(ctx, { earnings, deductions, usingExample: sample });
  return ctx.buildPDF();
}

const base = { employer: 'Example Studio', employee: 'Example Employee', currency: 'USD',
  periodFrom: '2026-09-01', periodTo: '2026-09-30', payDate: '2026-09-30' };
const long = (n, suffix) => 'W'.repeat(n - suffix.length) + suffix;
const text = pdf => pdf.output().replace(/\) Tj\s*[^()]*\(/g, '');

test('payslip keeps full identity fields, all eight rows per column and totals on a crowded example', () => {
  const fields = { ...base, employer: long(80,'FIRM'), employerAddr: long(140,'HQ'),
    employee: long(80,'STAFF'), employeeAddr: long(140,'HOME'), employeeId: long(40,'ID'), jobTitle: long(60,'TITLE') };
  const rows = (prefix, amount) => Array.from({ length: 8 }, (_, i) => ({desc:long(60,prefix+i),amount}));
  const earnings = rows('EARN', '1234.56'), deductions = rows('DEDUCT', '111.11');
  const pdf = exportPay(fields, earnings, deductions, true);
  const output = text(pdf);
  for (const value of [...Object.values(fields).filter(v => v.startsWith('W')), ...earnings.concat(deductions).map(r => r.desc)]) {
    assert.ok(output.includes(value), value.slice(-8));
  }
  for (const amount of ['$9,876.48','$888.88','$8,987.60']) assert.equal(output.split(amount).length, 2);
  assert.equal(output.split('$1,234.56').length, 9);
  assert.equal(output.split('$111.11').length, 9);
  assert.equal(output.split('EXAMPLE PAYSLIP').length - 1, pdf.getNumberOfPages());
  assert.equal(output.split('NET PAY').length, 2);
  assert.ok(pdf.getNumberOfPages() > 1);
});

test('ordinary payslips with asymmetric columns keep the full reference and fit one page', () => {
  const desc = 'Reimbursement for September client travel - project OAK-432';
  const pdf = exportPay(base, [{desc,amount:'245.67'},{desc:'Basic pay',amount:'2000'}], []);
  assert.equal(pdf.getNumberOfPages(), 1);
  const output = text(pdf);
  assert.ok(output.includes('OAK-432'));
  assert.ok(output.includes('$2,245.67'));
  assert.ok(output.includes('$0.00'));
  assert.ok(output.includes('Pay date:'));
});

test('each exported line keeps its own amount when only earnings continue onto another page', () => {
  const rows = Array.from({length: 8}, (_, i) => ({desc: long(60, 'LINE'+i), amount: String(100+i)}));
  const pdf = exportPay({ ...base, employer: long(80,'FIRM'), employerAddr: long(140,'HQ'),
    employee: long(80,'STAFF'), employeeAddr: long(140,'HOME') }, rows, [{desc:'Tax',amount:'24'}], true);
  const pages = pdf.output().split('endstream').filter(s => s.includes(' Tj'));
  assert.equal(pages.length, 2);
  pages.forEach((s, index) => {
    assert.ok(s.includes('EXAMPLE PAYSLIP'));
    assert.ok(s.includes('Page ' + (index+1) + ' of 2'));
    assert.equal(s.includes('NET PAY'), index === 1);
    assert.equal(s.includes('Signature of employer'), index === 1);
  });
  const output = text(pdf);
  for (const row of rows) assert.ok(output.includes(row.desc + '$' + row.amount + '.00'));
  assert.ok(output.includes('$804.00'));
});
