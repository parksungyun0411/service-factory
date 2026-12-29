const { test } = require('node:test');
const assert = require('node:assert');
const E = require('../aedo/engine.js');

// 고정 픽스처 (실제 tasks.js와 무관 — 엔진만 검증)
const TASKS = [
  { id: 'always-soon', title: 'A', what: '', where: '', documents: [], source: { label: '', url: '' },
    severity: 'normal', deadlineLabel: '', deadlineMonths: 1, appliesIf: function () { return true; } },
  { id: 'always-late', title: 'B', what: '', where: '', documents: [], source: { label: '', url: '' },
    severity: 'high', deadlineLabel: '', deadlineMonths: 3, appliesIf: function () { return true; } },
  { id: 'car-only', title: 'C', what: '', where: '', documents: [], source: { label: '', url: '' },
    severity: 'normal', deadlineLabel: '', deadlineMonths: 3, appliesIf: function (s) { return s.hasCar; } },
  { id: 'no-deadline', title: 'D', what: '', where: '', documents: [], source: { label: '', url: '' },
    severity: 'normal', deadlineLabel: '', deadlineMonths: null, appliesIf: function () { return true; } }
];

test('buildTimeline filters out tasks whose appliesIf is false', () => {
  const s = { deathDate: '2026-06-01', hasDebt: false, hasCar: false, housing: 'none', isBusiness: false };
  const items = E.buildTimeline(s, TASKS, E.parseDate('2026-06-22'));
  const ids = items.map(function (i) { return i.id; });
  assert.ok(!ids.includes('car-only'));
  assert.ok(ids.includes('always-soon'));
});

test('buildTimeline includes conditional task when situation matches', () => {
  const s = { deathDate: '2026-06-01', hasDebt: false, hasCar: true, housing: 'none', isBusiness: false };
  const ids = E.buildTimeline(s, TASKS, E.parseDate('2026-06-22')).map(function (i) { return i.id; });
  assert.ok(ids.includes('car-only'));
});

test('buildTimeline computes dday and overdue from deathDate + deadlineMonths', () => {
  const s = { deathDate: '2026-06-01', hasDebt: false, hasCar: false, housing: 'none', isBusiness: false };
  const items = E.buildTimeline(s, TASKS, E.parseDate('2026-06-22'));
  const a = items.find(function (i) { return i.id === 'always-soon'; }); // due 2026-07-01
  assert.strictEqual(a.dday, 9);
  assert.strictEqual(a.overdue, false);
  const nd = items.find(function (i) { return i.id === 'no-deadline'; });
  assert.strictEqual(nd.dday, null);
  assert.strictEqual(nd.overdue, false);
});

test('buildTimeline sorts by dday ascending, null deadlines last, high severity wins ties', () => {
  const s = { deathDate: '2026-06-01', hasDebt: false, hasCar: false, housing: 'none', isBusiness: false };
  const ids = E.buildTimeline(s, TASKS, E.parseDate('2026-06-22')).map(function (i) { return i.id; });
  // always-soon dday=9 (07-01), always-late dday=71 (09-01), no-deadline last
  assert.deepStrictEqual(ids, ['always-soon', 'always-late', 'no-deadline']);
  assert.strictEqual(ids[ids.length - 1], 'no-deadline');
});
