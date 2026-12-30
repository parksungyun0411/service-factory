import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { computeRefund } from './refund.js';
import { buildNotice } from './notice.js';

function element(extra) {
  const classes = new Set();
  return {
    textContent: '', innerHTML: '', value: '', hidden: true, handlers: {},
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    addEventListener(type, fn) { this.handlers[type] = fn; },
    ...extra,
  };
}

// calc.html 의 스크립트를 가짜 화면에서 돌린다
function openCalc() {
  const html = readFileSync(new URL('./calc.html', import.meta.url), 'utf8');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import .*$/gm, '');
  const els = {
    'calc-form': element({ querySelectorAll: () => [] }),
    productType: element({ value: 'regular' }),
  };
  const $ = (id) => (els[id] ??= element());
  vm.runInNewContext(script, {
    computeRefund, buildNotice,
    document: { getElementById: $ },
    navigator: { clipboard: { writeText: async () => {} } },
    FormData: function (form) { return new Map(Object.entries(form.data)); },
  });
  const form = $('calc-form');
  return { $, form, submit(data) { form.data = data; form.handlers.submit({ preventDefault() {} }); } };
}

const UNDERPAID = { productType: 'regular', perPayment: '30000', totalRounds: '120', currentRound: '60', actualRefund: '100000' };

test('화면: 계산한 뒤 입력을 바꾸면 앞의 결과와 내용증명 초안을 치운다', () => {
  const { $, form, submit } = openCalc();
  submit(UNDERPAID);
  assert.equal($('result').classList.contains('show'), true);
  assert.equal($('notice').hidden, false);
  form.handlers.input();
  assert.equal($('result').classList.contains('show'), false);
  assert.equal($('notice').hidden, true);
  submit(UNDERPAID);
  assert.equal($('result').classList.contains('show'), true);
  assert.equal($('notice').hidden, false);
});

test('화면: 초안을 복사한 뒤 고치면 복사했다는 표시를 되돌린다', async () => {
  const { $, submit } = openCalc();
  submit(UNDERPAID);
  await $('notice-copy').handlers.click();
  assert.equal($('notice-copy').textContent, '복사했습니다');
  $('notice-text').handlers.input();
  assert.equal($('notice-copy').textContent, '초안 복사하기');
});
