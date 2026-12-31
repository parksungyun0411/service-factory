const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// 유언이후 화면 스크립트를 가짜 화면에서 돌린다. saved 는 브라우저에 남아 있던 저장값이다.
function openApp(saved) {
  const els = {};
  const focused = [];
  const element = () => ({
    innerHTML: "", textContent: "", className: "", style: {}, children: [], handlers: {},
    addEventListener(type, fn) { this.handlers[type] = fn; },
    appendChild(child) { this.children.push(child); },
    scrollIntoView() {},
    focus() { focused.push(Object.keys(els).find((id) => els[id] === this)); }
  });
  const get = (id) => (els[id] = els[id] || element());
  const store = Object.assign({}, saved);
  const window = element();
  const context = vm.createContext({
    window, alert() {}, confirm: () => true,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem(k, v) { store[k] = String(v); },
      removeItem(k) { delete store[k]; }
    },
    document: { getElementById: get, createElement: element }
  });
  for (const file of ["data.js", "logic.js", "app.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), context);
  }
  return { get, store, focused, window };
}

const SAVED = {
  jasan_v1_sel: JSON.stringify({ insurance: { items: ["삼성생명", "한화생명"], others: ["<b>보험</b>"] } }),
  jasan_v1_done: "[]"
};

test("저장값이 망가져 있으면 버리고 자산 고르기부터 시작한다", () => {
  for (const sel of ['{"insurance":{"items":5,"others":[]}}', '{"insurance":{"items":[],"others":{}}}', '{"bank":"x"}', "{oops", "5"]) {
    for (const done of ["5", "{}", "[null]", "{oops"]) {
      const app = openApp({ jasan_v1_sel: sel, jasan_v1_done: done });
      assert.strictEqual(app.get("cat-list").children.length, 4, sel);
      assert.strictEqual(app.get("step1").style.display, "block", sel);
      assert.strictEqual(app.get("step2").style.display, "none", sel);
    }
  }
});

test("선택은 멀쩡하고 완료 기록만 망가졌으면 선택은 살린다", () => {
  for (const done of ["5", "{}", "[null]", "{oops"]) {
    const app = openApp({ ...SAVED, jasan_v1_done: done });
    assert.strictEqual(app.get("step2").style.display, "block", done);
    assert.strictEqual(app.get("progress").textContent, "0 / 3 완료", done);
  }
});

test("완료 체크상자는 summary 밖에 있고 항목 이름을 읽어 준다", () => {
  const html = openApp(SAVED).get("task-list").children[0].innerHTML;
  const names = [...html.matchAll(/<input type="checkbox" class="done-chk"[^>]* aria-label="([^"]*)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(names, ["삼성생명 완료", "한화생명 완료", "&lt;b&gt;보험&lt;/b&gt; 완료"]);
  const summaries = html.match(/<summary>.*?<\/summary>/g);
  assert.strictEqual(summaries.length, 3);
  for (const summary of summaries) assert.doesNotMatch(summary, /<input/);
});

test("완료를 체크하면 목록을 다시 그리지 않고 그 항목과 진행 수만 바꾼다", () => {
  const app = openApp(SAVED);
  const list = app.get("task-list");
  const [section] = list.children;
  const before = section.innerHTML;
  const classes = new Set();
  const card = { classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } };
  const check = (checked) => list.handlers.change({
    target: {
      checked, dataset: { key: "insurance::삼성생명" },
      matches: (s) => s === ".done-chk", closest: (s) => (s === ".task-card" ? card : null)
    }
  });
  check(true);
  assert.deepStrictEqual([...classes], ["done"]);
  assert.strictEqual(app.get("progress").textContent, "1 / 3 완료");
  assert.strictEqual(app.store.jasan_v1_done, '["insurance::삼성생명"]');
  check(false);
  assert.deepStrictEqual([...classes], []);
  assert.strictEqual(app.get("progress").textContent, "0 / 3 완료");
  assert.strictEqual(list.children.length, 1);
  assert.strictEqual(list.children[0], section);
  assert.strictEqual(section.innerHTML, before);
});

test("화면이 바뀌면 새로 나온 제목으로 초점을 옮기고, 처음 열 때는 옮기지 않는다", () => {
  const app = openApp(SAVED);
  assert.strictEqual(app.get("step2").style.display, "block");
  assert.deepStrictEqual(app.focused, []);
  app.get("to-step1").handlers.click();
  app.get("to-step2").handlers.click();
  app.get("clear-btn").handlers.click();
  assert.deepStrictEqual(app.focused, ["step1-title", "step2-title", "step1-title"]);
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  for (const id of ["step1-title", "step2-title"]) assert.match(html, new RegExp(`id="${id}" tabindex="-1"`));
});

test("브라우저 메뉴로 인쇄해도 접어 둔 설명을 모두 펼친다", () => {
  const app = openApp(SAVED);
  const cards = [{ open: false }, { open: true }];
  app.get("task-list").querySelectorAll = () => cards;
  app.window.handlers.beforeprint();
  assert.deepStrictEqual(cards, [{ open: true }, { open: true }]);
});

test("띄어쓰기 없는 긴 이름도 좁은 화면에서 잘리지 않게 줄을 바꾼다", () => {
  assert.match(fs.readFileSync(path.join(__dirname, "app.css"), "utf8"), /\.task-name \{ min-width: 0; overflow-wrap: anywhere; \}/);
});
