const test = require("node:test");
const assert = require("node:assert");
const { buildTaskList, ACTION_PRIORITY } = require("./logic.js");

const FIXTURE = [
  { id: "insurance", label: "보험", action: "refund", actionLabel: "환급 · 청구",
    items: ["삼성생명"], allowOther: true, guide: { summary: "s", documents: ["d"], how: "h", caution: "c", contact: "k" } },
  { id: "bank", label: "은행", action: "inherit", actionLabel: "승계",
    items: ["KB국민은행"], allowOther: true, guide: { summary: "s", documents: ["d"], how: "h", caution: "c", contact: "k" } },
  { id: "card", label: "카드", action: "cancel", actionLabel: "해지",
    items: ["신한카드"], allowOther: true, guide: { summary: "s", documents: ["d"], how: "h", caution: "c", contact: "k" } }
];

test("선택 없으면 빈 배열", () => {
  assert.deepStrictEqual(buildTaskList({}, FIXTURE), []);
});

test("선택 항목을 카테고리별 그룹으로 변환", () => {
  const sel = { bank: { items: ["KB국민은행"], others: [] } };
  const groups = buildTaskList(sel, FIXTURE);
  assert.strictEqual(groups.length, 1);
  assert.strictEqual(groups[0].categoryId, "bank");
  assert.strictEqual(groups[0].action, "inherit");
  assert.deepStrictEqual(groups[0].entries.map((e) => e.name), ["KB국민은행"]);
});

test("items와 others를 모두 entries에 포함", () => {
  const sel = { bank: { items: ["KB국민은행"], others: ["새마을금고"] } };
  const groups = buildTaskList(sel, FIXTURE);
  assert.deepStrictEqual(groups[0].entries.map((e) => e.name), ["KB국민은행", "새마을금고"]);
});

test("액션 우선순위로 정렬 (refund→inherit→cancel)", () => {
  const sel = {
    card: { items: ["신한카드"], others: [] },
    insurance: { items: ["삼성생명"], others: [] },
    bank: { items: ["KB국민은행"], others: [] }
  };
  const groups = buildTaskList(sel, FIXTURE);
  assert.deepStrictEqual(groups.map((g) => g.action), ["refund", "inherit", "cancel"]);
});

test("빈 선택(items·others 모두 빈) 카테고리는 제외", () => {
  const sel = { bank: { items: [], others: [] }, insurance: { items: ["삼성생명"], others: [] } };
  const groups = buildTaskList(sel, FIXTURE);
  assert.strictEqual(groups.length, 1);
  assert.strictEqual(groups[0].categoryId, "insurance");
});

test("ACTION_PRIORITY 값 확인", () => {
  assert.deepStrictEqual(ACTION_PRIORITY, { stop: 0, refund: 1, inherit: 2, cancel: 3 });
});

const { serializeSelections, deserializeSelections } = require("./logic.js");

test("serialize → deserialize 라운드트립", () => {
  const sel = { bank: { items: ["KB국민은행"], others: ["새마을금고"] } };
  const round = deserializeSelections(serializeSelections(sel));
  assert.deepStrictEqual(round, sel);
});

test("빈 문자열·null 입력은 빈 객체", () => {
  assert.deepStrictEqual(deserializeSelections(""), {});
  assert.deepStrictEqual(deserializeSelections(null), {});
});

test("잘못된 JSON은 빈 객체", () => {
  assert.deepStrictEqual(deserializeSelections("{not json"), {});
});

test("배열 등 객체 아닌 JSON은 빈 객체", () => {
  assert.deepStrictEqual(deserializeSelections("[1,2,3]"), {});
  assert.deepStrictEqual(deserializeSelections("42"), {});
});

test("모양이 어긋난 저장값은 버린다", () => {
  const good = { items: ["우체국"], others: [] };
  for (const bad of [null, "x", 5, {}, { items: 5, others: [] }, { items: "우체국", others: [] },
    { items: [], others: {} }, { items: [null], others: [] }, { items: ["우체국"] }]) {
    assert.deepStrictEqual(deserializeSelections(JSON.stringify({ bank: good, card: bad })), {}, JSON.stringify(bad));
  }
});

test("같은 이름이 items와 others에 모두 있으면 한 번만 entries에 포함", () => {
  const sel = { bank: { items: ["KB국민은행"], others: ["KB국민은행"] } };
  const groups = buildTaskList(sel, FIXTURE);
  assert.deepStrictEqual(groups[0].entries.map((e) => e.name), ["KB국민은행"]);
});

test("안심상속 신청이나 해지로 계좌와 카드가 막히기 전에 자동이체부터 정리하도록 구독이 맨 앞에 나온다", () => {
  const { CATEGORIES } = require("./data.js");
  const all = Object.fromEntries(CATEGORIES.map((c) => [c.id, { items: ["가"], others: [] }]));
  assert.deepStrictEqual(buildTaskList(all, CATEGORIES).map((g) => g.categoryId), ["subscription", "insurance", "bank", "card"]);
});
