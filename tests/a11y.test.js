const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const shared = read('shared/style.css');

// 페이지에 걸리는 CSS 변수. 공유 값 위에 페이지가 정한 값을 덮는다.
function tokens(page) {
  const vars = {};
  for (const [, body] of (shared + read(page)).matchAll(/:root\s*\{([^}]*)\}/g)) {
    for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[name] = value.trim();
  }
  return vars;
}

// 선택자가 그대로 적힌 규칙의 글자색
function colorOf(css, selector) {
  const rule = css.split('}').map((r) => r.replace(/\/\*[\s\S]*?\*\//g, '').split('{'))
    .find(([s, body]) => body && s.trim().split('\n').pop().trim() === selector);
  assert.ok(rule, selector);
  return rule[1].match(/(?:^|[;\s])color:\s*([^;]+);/)[1].trim();
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(page, fg, bg) {
  const vars = tokens(page);
  const [a, b] = [fg, bg].map((c) => luminance(c.replace(/^var\((--[\w-]+)\)$/, (_, name) => vars[name])));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function assertReadable(page, fg, backgrounds) {
  for (const bg of backgrounds) {
    const ratio = contrast(page, fg, bg);
    assert.ok(ratio >= 4.5, `${page}: ${bg} 위의 ${fg} 대비 ${ratio.toFixed(2)}`);
  }
}

const LANDINGS = ['lawcheck', 'jeongsan', 'sangjo', 'aedo', 'jasan'].map((name) => name + '/index.html');
const TOOLS = ['aedo/app.html', 'jasan/app/index.html', 'jeongsan/app/index.html', 'sangjo/calc.html'];

test('대비 계산이 WCAG 2 정의와 맞는다', () => {
  assert.strictEqual(contrast('index.html', '#ffffff', '#000000'), 21);
  assert.strictEqual(contrast('index.html', '#767676', '#ffffff').toFixed(2), '4.54');
});

test('링크 색은 모든 페이지의 배경에서 읽힌다', () => {
  for (const page of ['index.html', ...LANDINGS, ...TOOLS]) {
    assertReadable(page, colorOf(shared, 'a'), ['var(--bg)', 'var(--surface)', 'var(--surface-2)']);
  }
});

test('강조색 단추의 글자가 읽힌다', () => {
  for (const page of LANDINGS) assertReadable(page, colorOf(shared, '.cta-form button'), ['var(--accent)']);
  assertReadable('lawcheck/index.html', colorOf(read('lawcheck/index.html'), '.lc-form button'), ['var(--accent)']);
  assertReadable('sangjo/calc.html', colorOf(read('sangjo/calc.html'), '.calc button, .notice button'), ['var(--accent)']);
  assertReadable('jasan/app/index.html', colorOf(read('jasan/app/app.css'), '.primary-btn'), ['var(--accent)']);
  assertReadable('jeongsan/app/index.html', colorOf(read('jeongsan/app/app.css'), '.step-panel button'), ['var(--accent)']);
  const link = read('sangjo/index.html').match(/<a href="\.\/calc\.html"[^>]*;color:([^;]+);/)[1];
  assertReadable('sangjo/index.html', link, ['var(--accent)']);
});

test('오류와 부족 금액 글자가 읽힌다', () => {
  const calc = read('sangjo/calc.html');
  assertReadable('sangjo/calc.html', colorOf(calc, '.errs'), ['var(--bg)']);
  assertReadable('sangjo/calc.html', colorOf(calc, '.under'), ['var(--surface)']);
  assertReadable('jeongsan/app/index.html', colorOf(read('jeongsan/app/app.css'), '.msg.error'), ['var(--surface)']);
});

test('정산말끔 파일 입력칸은 키보드로 갈 수 있고 올리는 영역이 그 이름표다', () => {
  const html = read('jeongsan/app/index.html');
  const css = read('jeongsan/app/app.css');
  const input = html.match(/<input id="file-input"[^>]*>/)[0];
  assert.doesNotMatch(input, /\shidden|tabindex="-1"/);
  assert.match(html, /<input id="file-input"[^>]*>\s*<label id="drop" class="dropzone" for="file-input">/);
  assert.doesNotMatch(css.match(/\.visually-hidden \{[^}]*\}/)[0], /display:\s*none|visibility:\s*hidden/);
  assert.match(css, /\.visually-hidden:focus-visible \+ \.dropzone \{ outline: 3px solid/);
});

test('오류와 결과가 나오는 칸은 화면 낭독기에 알린다', () => {
  const regions = [
    ['sangjo/calc.html', /<div class="errs" id="errs" role="alert">/],
    ['sangjo/calc.html', /<div aria-live="polite"><div class="result" id="result">/],
    ['sangjo/calc.html', /<button [^>]*id="notice-copy" aria-live="polite">/],
    ['jeongsan/app/index.html', /<p id="upload-msg" [^>]*role="status">/],
    ['jeongsan/app/index.html', /<p id="config-msg" [^>]*role="alert">/],
    ['jeongsan/app/index.html', /<h2 id="result-title" [^>]*tabindex="-1">/],
    ['lawcheck/index.html', /<div id="lawcheck-result" aria-live="polite">/],
    ['aedo/app.html', /<p id="progress-text" role="status">/],
    ['jasan/app/index.html', /<div [^>]*id="progress" role="status">/]
  ];
  for (const [page, tag] of regions) assert.match(read(page), tag, page);
  for (const page of LANDINGS) {
    assert.strictEqual(read(page).match(/<div class="success" role="status" tabindex="-1">/g).length, 2, page);
  }
  // 숨겨 둔 칸에 글을 넣으며 드러내면 알림이 빠질 수 있다
  assert.doesNotMatch(shared.match(/\.success \{[^}]*\}/)[0], /display:\s*none/);
  assert.doesNotMatch(read('lawcheck/index.html').match(/#lawcheck-result \{[^}]*\}/)[0], /display:\s*none/);
});

// label 로 감싸거나 for 로 잇거나 aria-label 을 단 입력칸만 이름이 있는 것으로 본다.
// 안내 글(placeholder)은 값을 넣으면 사라져 이름이 될 수 없다.
test('모든 입력칸에 이름이 있다', () => {
  const files = ['index.html', ...LANDINGS, ...TOOLS, 'aedo/app.js', 'jasan/app/app.js', 'jeongsan/app/app.js', 'shared/form.js', 'shared/lawcheck-tool.js'];
  let count = 0;
  for (const file of files) {
    const source = read(file);
    for (const m of source.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
      count++;
      const before = source.slice(0, m.index);
      const wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label>');
      const id = (m[0].match(/\sid="([^"]+)"/) || [])[1];
      assert.ok(wrapped || / aria-label="[^"]+"/.test(m[0]) || (id && source.includes(`for="${id}"`)), `${file}: ${m[0]}`);
    }
  }
  assert.ok(count > 25, '입력칸을 찾지 못했다');
});

test('모든 페이지에 본문 영역(main)이 하나 있다', () => {
  for (const page of ['index.html', ...LANDINGS, ...TOOLS]) {
    const html = read(page);
    assert.strictEqual((html.match(/<main\b/g) || []).length, 1, page);
    assert.match(html, /<\/header>\s*<main\b[\s\S]*<\/main>\s*(<footer|<script)/, page);
  }
});

test('제목 단계를 건너뛰지 않는다', () => {
  for (const page of ['index.html', ...LANDINGS, ...TOOLS]) {
    const levels = [...read(page).matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    assert.strictEqual(levels[0], 1, page);
    levels.reduce((prev, level) => {
      assert.ok(level <= prev + 1, `${page}: h${prev} 다음 h${level}`);
      return level;
    });
  }
});
