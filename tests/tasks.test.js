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
  assert.strictEqual(due('income-tax'), '2026-7-31');              // 소득세법 제74조: 말일부터 6개월
  assert.strictEqual(due('car-transfer'), '2026-7-31');            // 자동차등록령 제26조·제31조: 말일부터 6개월
  assert.strictEqual(due('property-registration'), '2026-7-31');   // 지방세법 제20조: 말일부터 6개월
});

test('사망신고 창구는 방문과 우편만 안내한다', () => {
  // 가족관계의 등록 등에 관한 규칙 제36조의2: 전자문서로 할 수 있는 신고에 사망신고가 없다
  const { where } = TASKS.find((t) => t.id === 'report-death');
  assert.match(where, /방문하거나 우편/);
  assert.match(where, /대법원 전자가족관계등록시스템.*인터넷 사망신고가 없었으니.*확인하세요/);
});

test('상속재산을 다루는 항목은 법원의 심판을 고지받기 전에 처분하지 말라고 알린다', () => {
  // 대법원 2013다73520: 상속포기를 신고했어도 수리 심판이 고지되기 전에 처분하면 단순승인으로 본다
  const warned = TASKS.filter((t) => t.caution).map((t) => t.id);
  assert.deepStrictEqual(warned, ['renounce', 'financial-claim', 'car-transfer', 'property-registration']);
  for (const id of warned) {
    const t = TASKS.find((x) => x.id === id);
    assert.match(t.caution, /수리 심판을 고지받기 전에는/, id);
    assert.match(t.caution, /신고만 한 상태에서 처분해도 단순승인한 것으로 보아 .*수 있습니다\(민법 제1026조, 대법원 2013다73520 판결\)/, id);
    assert.match(t.caution, /전문가에게 확인하세요/, id);
    assert.doesNotMatch(t.what + t.caution, /먼저 정하세요|여부부터 정하세요|그다음/, id);
  }
  assert.match(TASKS.find((t) => t.id === 'car-transfer').caution, /폐차/);
  assert.match(TASKS.find((t) => t.id === 'property-registration').caution, /분할협의.*82도2421/);
});

test('상속포기 안내는 다음 순위 상속인과 예외 규정을 함께 알린다', () => {
  const { what } = TASKS.find((t) => t.id === 'renounce');
  assert.match(what, /다음 순위 상속인/);
  assert.match(what, /중대한 과실 없이/);
  assert.match(what, /미성년/);
});

test("'안 날부터' 세는 기한은 표시해 둔다", () => {
  for (const t of TASKS) assert.strictEqual(t.deadlineFromKnowing === true, /안 날부터/.test(t.deadlineLabel), t.id);
  assert.deepStrictEqual(TASKS.filter((t) => t.deadlineFromKnowing).map((t) => t.id), ['report-death', 'renounce']);
});

test('고인의 종합소득세는 사업자가 아니어도 안내하고, 폐업 부가세 기한을 적는다', () => {
  const tax = TASKS.find((t) => t.id === 'income-tax');
  assert.ok(tax.appliesIf({ isBusiness: false }));
  assert.match(tax.what, /사업자가 아니어도/);
  assert.match(TASKS.find((t) => t.id === 'business-close').deadlineLabel, /다음 달 25일/);
});

test('외국 주소 기한과 연금 수급자, 자동차 말소 근거를 적는다', () => {
  const by = (id) => TASKS.find((t) => t.id === id);
  assert.match(by('inheritance-tax').what, /외국에 주소.*9개월/);
  assert.match(by('property-registration').what, /외국에 주소.*9개월/);
  assert.match(by('pension-survivor').what, /연금을 받고 있었다면/);
  assert.match(by('car-transfer').source.label, /제26조.*제31조/);
  assert.match(by('safe-inheritance').what, /1년이 지났다면.*정부24나 주민센터/);
});

test('부동산 선택지는 고르는 값마다 할 일 목록이 달라진다', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../aedo/app.html'), 'utf8');
  const select = html.match(/<select id="housing">([\s\S]*?)<\/select>/)[1];
  const values = [...select.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
  const lists = values.map((housing) => TASKS.filter((t) => t.appliesIf({ housing })).map((t) => t.id).join());
  assert.ok(values.includes('none') && values.includes('own'));
  assert.strictEqual(new Set(lists).size, values.length);
});
