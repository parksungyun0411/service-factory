const { test } = require('node:test');
const assert = require('node:assert');
const E = require('../aedo/engine.js');

test('parseDate parses YYYY-MM-DD to local midnight', () => {
  const d = E.parseDate('2026-06-22');
  assert.strictEqual(d.getFullYear(), 2026);
  assert.strictEqual(d.getMonth(), 5); // 0-based
  assert.strictEqual(d.getDate(), 22);
  assert.strictEqual(d.getHours(), 0);
});

test('daysBetween counts whole days, ignoring time-of-day', () => {
  const a = new Date(2026, 5, 1, 23, 30);
  const b = new Date(2026, 5, 4, 1, 0);
  assert.strictEqual(E.daysBetween(a, b), 3);
  assert.strictEqual(E.daysBetween(b, a), -3);
  assert.strictEqual(E.daysBetween(a, a), 0);
});

function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

test('deadlineDate counts calendar months, expiring on the same day N months later', () => {
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-06-22'), 1)), '2026-07-22');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-06-01'), 3)), '2026-09-01');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-11-15'), 3)), '2027-02-15');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-02-01'), 1)), '2026-03-01');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-02-01'), 3)), '2026-05-01');
});

test('deadlineDate falls back to the last day when the target month has no such day', () => {
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-01-31'), 1)), '2026-02-28');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-01-30'), 1)), '2026-02-28');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-01-31'), 3)), '2026-04-30');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-01-29'), 1)), '2026-02-28');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2028-01-30'), 1)), '2028-02-29');
});

test('deadlineDate ends on the last day of the month when death is on a month end', () => {
  // 초일 불산입으로 다음 달 1일부터 기산하므로 N개월 뒤 달의 말일에 만료한다
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-02-28'), 1)), '2026-03-31');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-04-30'), 1)), '2026-05-31');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2027-11-30'), 3)), '2028-02-29');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-01-31'), 6)), '2026-07-31');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2028-02-28'), 1)), '2028-03-28'); // 윤년이라 말일이 아니다
});

test('deadlineDate with fromMonthEnd counts from the last day of the death month', () => {
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-06-22'), 6, true)), '2026-12-31');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-08-10'), 6, true)), '2027-02-28');
  assert.strictEqual(ymd(E.deadlineDate(E.parseDate('2026-01-15'), 12, true)), '2027-01-31');
});

test('ddayFrom is positive when deadline is in the future, negative when past', () => {
  const today = E.parseDate('2026-06-22');
  assert.strictEqual(E.ddayFrom(today, E.parseDate('2026-06-30')), 8);
  assert.strictEqual(E.ddayFrom(today, E.parseDate('2026-06-12')), -10);
});

test('isValidDate returns true for a valid Date object', () => {
  const d = E.parseDate('2026-06-22');
  assert.strictEqual(E.isValidDate(d), true);
});

test('isValidDate returns false for parseDate with slash-separated input', () => {
  // parseDate expects YYYY-MM-DD; a slash-separated string yields Invalid Date
  const d = E.parseDate('2026/06/22');
  assert.strictEqual(E.isValidDate(d), false);
});

test('isValidDate returns false for parseDate(null)', () => {
  const d = E.parseDate(null);
  assert.strictEqual(E.isValidDate(d), false);
});

test('isValidDate returns false for parseDate("")', () => {
  const d = E.parseDate('');
  assert.strictEqual(E.isValidDate(d), false);
});
