const test = require("node:test");
const assert = require("node:assert");
const { CATEGORIES } = require("./data.js");

const VALID_ACTIONS = ["refund", "inherit", "cancel", "stop"];

test("CATEGORIES는 4개 이상의 카테고리 배열", () => {
  assert.ok(Array.isArray(CATEGORIES));
  assert.ok(CATEGORIES.length >= 4, `expected >=4, got ${CATEGORIES.length}`);
});

test("각 카테고리는 필수 필드를 모두 갖춤", () => {
  for (const c of CATEGORIES) {
    assert.ok(c.id, `id missing on ${JSON.stringify(c)}`);
    assert.ok(c.label, `label missing on ${c.id}`);
    assert.ok(c.icon, `icon missing on ${c.id}`);
    assert.ok(VALID_ACTIONS.includes(c.action), `bad action "${c.action}" on ${c.id}`);
    assert.ok(c.actionLabel, `actionLabel missing on ${c.id}`);
    assert.ok(Array.isArray(c.items) && c.items.length > 0, `items empty on ${c.id}`);
    assert.strictEqual(typeof c.allowOther, "boolean", `allowOther not boolean on ${c.id}`);
    assert.ok(c.guide && typeof c.guide === "object", `guide missing on ${c.id}`);
    for (const f of ["summary", "how", "caution", "contact"]) {
      assert.ok(c.guide[f], `guide.${f} missing on ${c.id}`);
    }
    assert.ok(Array.isArray(c.guide.documents) && c.guide.documents.length > 0,
      `guide.documents empty on ${c.id}`);
  }
});

test("카테고리 id는 유일", () => {
  const ids = CATEGORIES.map((c) => c.id);
  assert.strictEqual(new Set(ids).size, ids.length, "duplicate id");
});

test("4개 핵심 카테고리(은행·보험·카드·구독)가 존재", () => {
  const ids = CATEGORIES.map((c) => c.id);
  for (const id of ["bank", "insurance", "card", "subscription"]) {
    assert.ok(ids.includes(id), `missing category: ${id}`);
  }
});
