const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const tool of ['rent-receipt', 'payment-receipt', 'payslip', 'document-formatter']) {
  test(tool + ' protects drafts and provides a clear way out of example mode', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', tool, 'index.html'), 'utf8');
    const start = html.indexOf('  function hasDraft()');
    assert.ok(start > 0);
    const script = html.slice(start, html.indexOf("  $('dlBtn').addEventListener", start));
    const fields = {};
    const $ = id => fields[id] ||= {value:'', addEventListener(k,fn){this[k]=fn;}, focus(){this.focused=true;}};
    let approved = false;
    const prompts = [];
    const ctx = vm.createContext({ $, IDS:['name','currency'], earnings:[], deductions:[], usingExample:false,
      window:{confirm(message){prompts.push(message);return approved;}} });
    vm.runInContext("function setSample(){usingExample=true; $('name').value='sample';} function clearAll(){usingExample=false; $('name').value='';}", ctx);
    vm.runInContext(script, ctx);
    $('currency').tagName='SELECT';
    $('currency').selectedIndex=0;
    $('currency').value='USD';
    ctx.IDS.push('method');
    Object.assign($('method'), { tagName:'SELECT', selectedIndex:tool === 'rent-receipt' ? 1 : 0 });
    $('resetBtn').click();
    assert.equal(prompts.length, 0);
    assert.equal(ctx.usingExample,true);
    $('startBlank').click();
    assert.equal(ctx.usingExample,false);
    assert.equal($('name').value,'');
    $('name').value='personal draft';
    $('resetBtn').click();
    assert.equal($('name').value,'personal draft');
    assert.equal(ctx.usingExample,false);
    assert.equal(prompts.length,1);
    assert.ok(!prompts[0].includes('personal draft'));
    if(tool==='payslip'){
      $('name').value='';
      ctx.earnings.push({desc:'',amount:'125.00'});
      $('resetBtn').click();
      assert.equal(ctx.usingExample,false);
      assert.equal(prompts.length,2);
    }
    approved=true;
    $('resetBtn').click();
    assert.equal(ctx.usingExample,true);
    assert.ok(html.includes("$('exampleHelp').hidden = !usingExample;"));
    assert.ok(html.indexOf('id="exampleHelp"') > html.indexOf('class="panel form-panel"'));
    assert.ok(html.indexOf('id="exampleHelp"') < html.indexOf('id="confirmReal"'));
  });
}
