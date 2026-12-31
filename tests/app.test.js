const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (p) => fs.readFileSync(path.join(__dirname, '../aedo', p), 'utf8');

// 이후에 화면 스크립트를 가짜 화면에서 돌린다. today 는 오늘 날짜다.
function openApp(today, saved) {
  const els = {};
  const get = (id) => (els[id] = els[id] || element());
  const focused = [];
  const element = () => ({
    value: '', checked: false, hidden: false, textContent: '', innerHTML: '', children: [], handlers: {},
    addEventListener(type, fn) { this.handlers[type] = fn; },
    appendChild(child) { this.children.push(child); },
    focus() { focused.push(Object.keys(els).find((id) => els[id] === this)); },
    reset() {}
  });
  const alerts = [];
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [today + 'T09:00:00'])); }
  }
  const window = {
    localStorage: { getItem: () => saved || null, setItem() {}, removeItem() {} }
  };
  const context = vm.createContext({
    window, self: window, Date: FakeDate, alert: (m) => alerts.push(m), confirm: () => true,
    document: { getElementById: get, createElement: element }
  });
  for (const file of ['engine.js', 'tasks.js', 'app.js']) vm.runInContext(read(file), context);
  const submit = (deathDate) => {
    get('death-date').value = deathDate;
    get('timeline').children = [];
    get('intake-form').handlers.submit({ preventDefault() {} });
    return get('timeline').children.map((li) => li.innerHTML);
  };
  return { get, alerts, submit, focused };
}

const classList = () => ({
  names: new Set(),
  toggle(name, on) { if (on) this.names.add(name); else this.names.delete(name); }
});

const card = (cards, title) => cards.find((html) => html.includes('<h3 class="t-title">' + title));

test('안 날부터 세는 기한은 사망일 기준 계산임을 알리고, 지났어도 확인하라고 안내한다', () => {
  const cards = openApp('2026-12-30').submit('2026-09-29');
  const renounce = card(cards, '상속포기');
  assert.match(renounce, /D\+1 지남/);
  assert.match(renounce, /사망일에 바로 안 것으로 보고 계산했습니다/);
  assert.match(renounce, /더 늦게 알았다면 아직 기한이 남았을 수 있으니/);
  assert.doesNotMatch(card(cards, '상속세'), /바로 안 것으로/);
  assert.doesNotMatch(card(openApp('2026-12-30').submit('2026-12-20'), '상속포기'), /더 늦게 알았다면/);
});

test('처분 경고는 빚이 있다고 고르지 않아도 카드에 나온다', () => {
  const app = openApp('2026-12-30');
  app.get('has-car').checked = true;
  app.get('housing').value = 'own';
  const cards = app.submit('2026-12-01');
  for (const title of ['상속포기', '고인 금융재산', '자동차', '부동산']) {
    assert.match(card(cards, title), /수리 심판을 고지받기 전에는/, title);
  }
});

test('빚이 있다고 고르면 기한을 넘겼을 때의 결과를 단정하지 않고 알린다', () => {
  const app = openApp('2026-12-30');
  app.get('has-debt').checked = true;
  assert.match(card(app.submit('2026-12-01'), '상속포기'), /빚도 함께 물려받을 수 있습니다/);
});

test('민법 시행 전이거나 미래인 사망일은 계산하지 않는다', () => {
  for (const date of ['0001-01-01', '1900-01-01', '1959-12-31', '2026-12-31', '']) {
    const app = openApp('2026-12-30');
    assert.deepStrictEqual(app.submit(date), [], date);
    assert.strictEqual(app.alerts.length, 1, date);
  }
  assert.ok(openApp('2026-12-30').submit('1960-01-01').length > 0);
  assert.ok(openApp('2026-12-30').submit('2026-12-30').length > 0);
  const saved = JSON.stringify({ situation: { deathDate: '1900-01-01' }, completed: [] });
  assert.strictEqual(openApp('2026-12-30', saved).get('timeline').children.length, 0);
});

test('완료를 체크하면 목록을 다시 그리지 않고 그 카드와 진행 수만 바꾼다', () => {
  const app = openApp('2026-12-30');
  app.submit('2026-12-01');
  const timeline = app.get('timeline');
  const cards = [...timeline.children];
  const card = classList();
  const check = (checked) => timeline.handlers.change({
    target: {
      checked, classList: { contains: (name) => name === 'done-toggle' },
      getAttribute: () => 'renounce', closest: (s) => (s === '.t-card' ? { classList: card } : null)
    }
  });
  check(true);
  assert.deepStrictEqual([...card.names], ['done']);
  assert.strictEqual(app.get('progress-text').textContent, '1 / ' + cards.length + ' 완료');
  check(false);
  assert.deepStrictEqual([...card.names], []);
  assert.strictEqual(app.get('progress-text').textContent, '0 / ' + cards.length + ' 완료');
  assert.strictEqual(timeline.children.length, cards.length);
  cards.forEach((li, i) => assert.strictEqual(timeline.children[i], li));
});

test('화면이 바뀌면 새로 나온 구역으로 초점을 옮기고, 처음 열 때는 옮기지 않는다', () => {
  const app = openApp('2026-12-30');
  assert.deepStrictEqual(app.focused, []);
  app.submit('2026-12-31');
  assert.deepStrictEqual(app.focused, []);
  app.submit('2026-12-01');
  app.get('edit-btn').handlers.click();
  app.submit('2026-12-01');
  app.get('reset-btn').handlers.click();
  assert.deepStrictEqual(app.focused, ['result-title', 'intake-form', 'result-title', 'intake-form']);
  const saved = JSON.stringify({ situation: { deathDate: '2026-12-01' }, completed: [] });
  const restored = openApp('2026-12-30', saved);
  assert.strictEqual(restored.get('result-section').hidden, false);
  assert.deepStrictEqual(restored.focused, []);
  for (const id of ['result-title', 'intake-form']) {
    assert.match(read('app.html'), new RegExp('id="' + id + '"[^>]* tabindex="-1"'), id);
  }
});

test('저장값이 망가져 있으면 버리고 입력 화면부터 시작한다', () => {
  const situation = { deathDate: '2026-12-01', housing: 'none' };
  const open = (data) => openApp('2026-12-30', typeof data === 'string' ? data : JSON.stringify(data));
  const broken = ['{oops', '5', 'null', { situation: 5, completed: [] }, { situation: {}, completed: [] }, { situation },
    ...[5, 'renounce', {}, null, [null], [5]].map((completed) => ({ situation, completed }))];
  for (const data of broken) {
    const app = open(data);
    assert.strictEqual(app.get('timeline').children.length, 0, JSON.stringify(data));
    assert.strictEqual(app.get('death-date').value, '', JSON.stringify(data));
    assert.strictEqual(app.get('intake-section').hidden, false, JSON.stringify(data));
  }
  const app = open({ situation, completed: ['renounce'] });
  assert.strictEqual(app.get('intake-section').hidden, true);
  assert.match(app.get('progress-text').textContent, /^1 \/ /);
});

test('화면에 계산 기준과 토요일·공휴일 규정을 적는다', () => {
  const note = read('app.html').match(/<p class="disclaimer" id="basis-note">([\s\S]*?)<\/p>/)[1];
  assert.match(note, /입력한 사망일에 바로 안 것으로/);
  assert.match(note, /안 날/);
  assert.match(note, /토요일이나 공휴일이면 다음 날까지/);
  assert.match(note, /사망신고는 안 날을 첫날로 넣어 세고/);
  // 화면의 기한 확인 날짜는 README 출처 절에 적은 날짜와 같아야 한다
  const [, checked] = read('../README.md').match(/## 법·제도 정보 출처\n\n(2026년 [^.]*?까지) 확인했다/);
  assert.ok(read('app.html').includes(`기한은 ${checked} 확인한 내용이니`), checked);
});

test("'모름'으로 둔 자동차·부동산·사업자 할 일은 목록에 없다는 것을 결과에 알린다", () => {
  const result = read('app.html').split('id="result-section"')[1];
  assert.match(result, /<p class="disclaimer" id="omitted-note">[^<]*자동차, 부동산, 사업자 할 일은 입력에서 고른 것만 나옵니다/);
});
