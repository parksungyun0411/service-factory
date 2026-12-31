import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// app.js 를 가짜 화면에서 돌린다. 파일 내용은 쉼표로 나눈 글자다.
function element() {
  const classes = new Set();
  return {
    hidden: true, disabled: true, value: '', defaultValue: '', textContent: '', innerHTML: '', files: [], validity: {}, dataset: {}, children: [], handlers: {},
    classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); }, contains: (name) => classes.has(name) },
    addEventListener(type, fn) { this.handlers[type] = fn; },
    appendChild(child) { this.children.push(child); },
    scrollIntoView() {}, focus() {},
  };
}

const parse = (text) => {
  if (text.startsWith('망가진')) throw new Error('Unsupported file');
  const [head, ...lines] = text.split('\n').map((l) => l.split(','));
  return lines.map((cells) => Object.fromEntries(head.map((h, i) => [h, cells[i]])));
};

let opened = 0;
async function openApp({ xlsx = true } = {}) {
  const els = {};
  const printed = [];
  const document = { getElementById: (id) => (els[id] ??= element()), createElement: element };
  Object.assign(globalThis, {
    document,
    window: { open: () => ({ document: { write: (html) => printed.push(html), close() {} }, focus() {}, print() {} }) },
    Option: function (text, value) { return { text, value }; },
  });
  if (xlsx) {
    globalThis.XLSX = {
      read: (text) => ({ SheetNames: ['s'], Sheets: { s: text } }),
      utils: { sheet_to_json: parse },
    };
  } else delete globalThis.XLSX;
  await import(`../app.js?${++opened}`);
  const $ = document.getElementById;
  const file = (name, text, delay = 0) => ({
    name,
    arrayBuffer: () => new Promise((done) => setTimeout(() => done(new TextEncoder().encode(text).buffer), delay)),
  });
  const pick = async (...files) => {
    for (const f of files) {
      $('file-input').files = [f];
      $('file-input').value = 'C:\\fakepath\\' + f.name;
      $('file-input').handlers.change();
    }
    await new Promise((done) => setTimeout(done, 40));
  };
  const analyze = () => { $('cfg-rate').value = '10'; $('run-btn').handlers.click(); };
  const print = () => { $('print-btn').handlers.click(); return printed.at(-1); };
  return { $, file, pick, analyze, print, printed };
}

const NOVEMBER = '주문번호,결제일,주문금액,중개수수료,정산금액\nA1,2026-11-01,10000,1500,8500';
const DECEMBER = '주문번호,결제일,주문금액,중개수수료,정산금액\nB1,2026-12-01,20000,9000,11000';

test('화면: 올린 파일을 분석하면 그 파일 이름으로 리포트를 만든다', async () => {
  const app = await openApp();
  await app.pick(app.file('11월.csv', NOVEMBER));
  app.analyze();
  assert.equal(app.$('step-result').hidden, false);
  assert.match(app.print(), /11월\.csv/);
});

for (const [name, text, message] of [
  ['12월_망가진파일.csv', '망가진 파일', /^파일을 읽지 못했습니다\. 엑셀\(\.xlsx, \.xls\)이나 CSV 파일이 맞는지, 암호가 걸려 있지 않은지 확인해 주세요\.$/],
  ['12월_빈파일.csv', '주문번호,결제일', /빈 파일이거나 읽을 행이 없습니다/],
]) {
  test(`화면: ${name} 을 읽지 못하면 앞 파일의 결과를 치우고 오류를 알린다`, async () => {
    const app = await openApp();
    await app.pick(app.file('11월.csv', NOVEMBER));
    app.analyze();
    await app.pick(app.file(name, text));
    assert.match(app.$('upload-msg').textContent, message);
    assert.equal(app.$('upload-msg').classList.contains('error'), true);
    for (const step of ['mapping', 'config', 'result']) assert.equal(app.$(`step-${step}`).hidden, true, step);
    app.print();
    assert.equal(app.printed.length, 0);
  });
}

test('화면: 먼저 고른 파일이 늦게 읽혀도 나중에 고른 파일을 쓴다', async () => {
  const app = await openApp();
  await app.pick(app.file('11월.csv', NOVEMBER, 20), app.file('12월.csv', DECEMBER));
  app.analyze();
  const report = app.print();
  assert.match(report, /12월\.csv/);
  assert.match(report, /B1/);
});

test('화면: 같은 이름의 파일을 다시 고를 수 있게 입력값을 비운다', async () => {
  const app = await openApp();
  await app.pick(app.file('11월.csv', NOVEMBER));
  assert.equal(app.$('file-input').value, '');
});

test('화면: 분석한 뒤 약정 값이나 열을 바꾸면 앞의 결과를 치운다', async () => {
  const app = await openApp();
  await app.pick(app.file('11월.csv', NOVEMBER));
  const column = app.$('mapping-fields').children[0].children[0];
  for (const change of [() => app.$('step-config').handlers.input(), () => column.handlers.change()]) {
    app.analyze();
    assert.equal(app.$('step-result').hidden, false);
    change();
    assert.equal(app.$('step-result').hidden, true);
  }
  app.print();
  assert.equal(app.printed.length, 0);
});

test('화면: 엑셀을 읽는 스크립트를 불러오지 못하면 그 사실을 알린다', async () => {
  const app = await openApp({ xlsx: false });
  await app.pick(app.file('11월.csv', NOVEMBER));
  assert.match(app.$('upload-msg').textContent, /SheetJS.*불러오지 못했습니다/);
  assert.doesNotMatch(app.$('upload-msg').textContent, /not defined/);
});

test('화면: 실입금액 열이 없으면 미정산으로 잡지 않고 점검하지 않았다고 알린다', async () => {
  const app = await openApp();
  await app.pick(app.file('11월.csv', '주문번호,결제일,주문금액,중개수수료\nA1,2026-11-01,10000,1000'));
  app.analyze();
  const summary = app.$('summary').innerHTML;
  assert.match(summary, /0원<\/span> · 의심 0건/);
  assert.match(summary, /정산액 불일치 점검 안 함 · 미정산 점검 안 함 · 중복 차감 0/);
  for (const text of [summary, app.print()]) assert.match(text, /실입금액 열을 고르지 않아 미정산과 정산액 불일치는 점검하지 않음/);
});

test('화면: 숫자로 읽지 못한 고정 항목과 허용 오차는 0원으로 보지 않고 알린다', async () => {
  for (const [id, message] of [['cfg-fixed', /고정 항목/], ['cfg-tol', /허용 오차/]]) {
    const app = await openApp();
    await app.pick(app.file('11월.csv', NOVEMBER));
    app.$(id).validity.badInput = true; // 숫자가 아닌 글자를 넣으면 브라우저는 value 를 빈 글자로 준다
    app.analyze();
    assert.match(app.$('config-msg').textContent, message);
    assert.equal(app.$('step-result').hidden, true);
  }
});

test('화면: 허용 오차를 비워 두면 0원이 아니라 화면의 기본값으로 계산한다', async () => {
  const app = await openApp();
  await app.pick(app.file('11월.csv', '주문번호,결제일,주문금액,중개수수료,정산금액\nA1,2026-11-01,10000,1001,8999'));
  app.$('cfg-tol').defaultValue = '1';
  app.analyze();
  assert.match(app.$('summary').innerHTML, /의심 0건/);
  app.$('cfg-tol').value = '0';
  app.analyze();
  assert.doesNotMatch(app.$('summary').innerHTML, /의심 0건/);
});

test('화면: 이름이 비슷한 열이 앞에 있어도 정상 행을 의심 건으로 잡지 않는다', async () => {
  for (const [head, row] of [
    ['할인 전 주문금액,할인 후 주문금액,주문금액,중개수수료,정산금액', '20000,18000,18000,1800,16200'],
    ['주문금액,중개수수료 부가세,중개수수료,정산금액', '18000,180,1800,16200'],
  ]) {
    const app = await openApp();
    await app.pick(app.file('11월.csv', `${head}\n${row}`));
    assert.equal(app.$('mapping-msg').textContent, '');
    app.analyze();
    assert.match(app.$('summary').innerHTML, /의심 0건/, head);
  }
});

test('화면: 어느 열인지 확실하지 않으면 고르지 않고, 고를 때까지 후보를 알린다', async () => {
  const app = await openApp();
  await app.pick(app.file('11월.csv', '할인 전 주문금액,할인 후 주문금액,중개수수료,정산금액\n20000,18000,1800,16200'));
  assert.equal(app.$('run-btn').disabled, true);
  assert.equal(app.$('mapping-msg').textContent, '비슷한 열이 여러 개라 고르지 않았습니다. 직접 골라 주세요. 주문액: 할인 전 주문금액, 할인 후 주문금액');
  const select = app.$('mapping-fields').children[2].children[0];
  select.value = '할인 후 주문금액';
  select.handlers.change();
  assert.equal(app.$('mapping-msg').textContent, '');
  assert.equal(app.$('run-btn').disabled, false);
});

test('화면: 날짜를 읽지 못하면 리포트에 기간을 뺀 까닭을 적는다', async () => {
  for (const [date, expected] of [['11월 초', /기간: 날짜를 읽지 못해 적지 않음/], ['2026-11-01', /기간: 2026-11-01 ~ 2026-11-01/]]) {
    const app = await openApp();
    await app.pick(app.file('11월.csv', NOVEMBER.replace('2026-11-01', date)));
    app.analyze();
    assert.match(app.print(), expected);
  }
  const app = await openApp();
  await app.pick(app.file('11월.csv', '주문금액,중개수수료\n10000,1000'));
  app.analyze();
  assert.doesNotMatch(app.print(), /기간:/);
});

// 유형, 금액, 날짜가 한 글자씩 쪼개지지 않아야 한다. 긴 주문번호와 사유는 정한 너비 안에서 줄을 바꾼다
test('화면: 결과 표는 주문번호와 사유 열만 줄을 바꾼다', () => {
  const css = readFileSync(new URL('../app.css', import.meta.url), 'utf8');
  assert.match(css, /table\.flags th, table\.flags td \{[^}]*white-space: nowrap/);
  const wraps = [...css.matchAll(/([^{}]+)\{[^}]*white-space: normal[^}]*\}/g)];
  assert.equal(wraps.length, 1);
  assert.equal(wraps[0][1].trim(), 'table.flags td:nth-child(2), table.flags td:last-child');
  assert.match(wraps[0][0], /overflow-wrap: anywhere/);
  assert.match(css, /table\.flags td:nth-child\(2\) \{ min-width: \d+px/);
  assert.match(css, /table\.flags td:last-child \{ min-width: \d+px/);
});
