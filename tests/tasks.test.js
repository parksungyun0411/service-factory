const { test } = require('node:test');
const assert = require('node:assert');
const TASKS = require('../aedo/tasks.js');

test('tasks.js exports a non-empty array', () => {
  assert.ok(Array.isArray(TASKS));
  assert.ok(TASKS.length >= 8);
});

test('every task has the required, well-formed fields', () => {
  const ids = new Set();
  for (const t of TASKS) {
    assert.strictEqual(typeof t.id, 'string', 'id is string');
    assert.ok(!ids.has(t.id), 'id is unique: ' + t.id);
    ids.add(t.id);
    assert.strictEqual(typeof t.title, 'string');
    assert.strictEqual(typeof t.what, 'string');
    assert.strictEqual(typeof t.where, 'string');
    assert.ok(Array.isArray(t.documents));
    assert.ok(t.source && typeof t.source.label === 'string' && typeof t.source.url === 'string');
    assert.ok(t.source.url.startsWith('http'), 'source.url is a URL: ' + t.id);
    assert.ok(t.severity === 'high' || t.severity === 'normal');
    assert.strictEqual(typeof t.deadlineLabel, 'string');
    assert.ok(t.deadlineMonths === null || typeof t.deadlineMonths === 'number');
    assert.strictEqual(t.deadlineFromMonthEnd === true, t.deadlineLabel.includes('말일부터'),
      'deadlineFromMonthEnd matches the label: ' + t.id);
    assert.strictEqual(typeof t.appliesIf, 'function');
  }
});

test('base tasks always apply; conditional tasks respect the situation', () => {
  const bare = { deathDate: '2026-06-01', hasDebt: false, hasCar: false, housing: 'none', isBusiness: false };
  const full = { deathDate: '2026-06-01', hasDebt: true, hasCar: true, housing: 'own', isBusiness: true };
  const bareCount = TASKS.filter(function (t) { return t.appliesIf(bare); }).length;
  const fullCount = TASKS.filter(function (t) { return t.appliesIf(full); }).length;
  assert.ok(bareCount >= 8, 'at least 8 base tasks always show');
  assert.ok(fullCount > bareCount, 'conditional tasks add when situation matches');
});

test('법령·공식 발표로 확인한 기한을 그대로 쓴다', () => {
  const E = require('../aedo/engine.js');
  const situation = { deathDate: '2026-01-15', hasDebt: false, hasCar: true, housing: 'own', isBusiness: false };
  const items = E.buildTimeline(situation, TASKS, E.parseDate('2026-01-15'));
  const due = (id) => {
    const t = TASKS.find((x) => x.id === id);
    const d = E.deadlineDate(E.parseDate(situation.deathDate), t.deadlineMonths, t.deadlineFromMonthEnd);
    assert.strictEqual(items.find((i) => i.id === id).dday, E.daysBetween(E.parseDate('2026-01-15'), d));
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
  };
  assert.strictEqual(due('report-death'), '2026-2-15');            // 가족관계등록법 제84조: 안 날부터 1개월
  assert.strictEqual(due('safe-inheritance'), '2028-1-31');        // 2026-12-30부터 말일 기준 2년
  assert.strictEqual(due('renounce'), '2026-4-15');                // 민법 제1019조: 안 날부터 3개월
  assert.strictEqual(due('inheritance-tax'), '2026-7-31');         // 말일부터 6개월
  assert.strictEqual(due('car-transfer'), '2026-7-31');            // 자동차등록령 제26조: 말일부터 6개월
  assert.strictEqual(due('property-registration'), '2026-7-31');   // 지방세법 제20조: 말일부터 6개월
});
