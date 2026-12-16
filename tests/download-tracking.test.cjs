const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const tool of ['rent-receipt', 'payment-receipt', 'payslip', 'document-formatter']) {
  test(tool, () => {
    const page = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const match = page.match(/\$\('dlBtn'\)\.addEventListener\('click', (function\(\)\{[\s\S]*?\r?\n  \})\);/);
    assert.ok(match, 'download handler exists');
    assert.match(page, /function setSample\(\)\{\s*usingExample = true/);
    assert.match(page, /function clearAll\(\)\{\s*usingExample = false/);
    for (const mode of ['regular', 'example', 'failed', 'invalid', 'tracking-error']) {
      const calls = [];
      const msg = { style: {} };
      vm.runInNewContext('(' + match[1] + ')()', {
        usingExample: mode === 'example',
        $: () => msg,
        validate: () => mode !== 'invalid',
        values: () => ({}),
        safeName: () => 'fixture',
        setTimeout() {},
        buildPDF: () => ({ save() {
          calls.push('save');
          if (mode === 'failed') throw new Error('save failed');
        } }),
        window: { ipTrack(event) {
          calls.push({ ...event });
          if (mode === 'tracking-error') throw new Error('tracking failed');
        } },
      });
      assert.deepEqual(calls, mode === 'invalid' ? [] : mode === 'failed' ? ['save'] : [
        'save', { event: mode === 'example' ? 'example_download' : 'download_click', tool },
      ], mode);
      if (mode === 'failed') assert.match(msg.textContent, /Download failed/);
      if (mode === 'tracking-error') assert.equal(msg.textContent, 'PDF downloaded.');
    }
  });
}
