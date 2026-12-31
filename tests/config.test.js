const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SERVICES = ['lawcheck', 'jeongsan', 'sangjo', 'aedo', 'jasan'];

function element(extra) {
  return Object.assign({
    disabled: false, textContent: '', innerHTML: '', value: '', style: {}, handlers: {}, focused: 0,
    focus() { this.focused++; },
    addEventListener(type, fn) { this.handlers[type] = fn; }
  }, extra);
}

// 스크립트를 가짜 화면에서 돌린다. config 는 배포할 때 채우는 값이다.
function run(script, config, document, reply, rules) {
  const calls = [];
  const window = { SERVICE_CONFIG: config, LAWCHECK_RULES: rules };
  vm.runInNewContext(read(script), {
    window, document,
    FormData: function (form) { this.form = form; },
    fetch: async (url, init) => { calls.push({ url, init }); return reply; }
  });
  return calls;
}

function waitlist(formId, reply) {
  const parts = { input: element(), button: element({ textContent: '출시 알림 받기' }), success: element() };
  const form = element({
    dataset: { service: 'sangjo' },
    querySelector: (s) => parts[s],
    parentElement: { querySelector: () => parts.success }
  });
  const calls = run('shared/form.js', { formspree: { sangjo: formId } }, { querySelectorAll: () => [form] }, reply);
  return { form, calls, ...parts };
}

function lawcheck(api, reply, rules) {
  const parts = { textarea: element(), button: element() };
  const form = element({ querySelector: (s) => parts[s] });
  const result = element();
  const document = { querySelector: (s) => (s === '#lawcheck-form' ? form : result) };
  const calls = run('shared/lawcheck-tool.js', { lawcheckApi: api }, document, reply, rules);
  return { form, result, calls, ...parts };
}

const submit = (form) => form.handlers.submit({ preventDefault() {} });

test('랜딩 5곳의 대기자 폼은 config.js에 있는 서비스 이름을 쓰고 config.js를 먼저 읽는다', () => {
  const window = {};
  vm.runInNewContext(read('shared/config.js'), { window });
  assert.deepStrictEqual(Object.keys(window.SERVICE_CONFIG.formspree).sort(), [...SERVICES].sort());
  for (const name of SERVICES) {
    const html = read(name + '/index.html');
    const used = [...html.matchAll(/<form class="cta-form" data-service="([^"]*)">/g)].map((m) => m[1]);
    assert.deepStrictEqual(used, [name, name], name);
    const scripts = [...html.matchAll(/<script src="\.\.\/shared\/([^"]+)"/g)].map((m) => m[1]);
    assert.strictEqual(scripts[0], 'config.js', name);
  }
});

test('점검 화면은 실제 규칙 수와 법률 검토를 받지 않았다는 사실을 알린다', async () => {
  const { RULESET } = await import('../worker/src/rules.js');
  const notice = read('lawcheck/index.html').match(/<p class="lc-notice">([^<]*)<\/p>/)[1];
  assert.ok(notice.includes('규칙 ' + RULESET.length + '개'));
  assert.match(notice, /법률 검토를 받지 않았고/);
  assert.match(notice, /법률 자문이 아닙니다/);
});

test('폼 ID가 없으면 입력을 막고 안내한다', () => {
  const f = waitlist('');
  assert.strictEqual(f.input.disabled, true);
  assert.strictEqual(f.button.disabled, true);
  assert.match(f.success.textContent, /등록을 받지 않습니다/);
  assert.strictEqual(f.form.handlers.submit, undefined);
});

test('폼 ID가 있으면 그 폼으로 보내고 완료를 알린다', async () => {
  const f = waitlist('abc123', { ok: true });
  assert.strictEqual(f.input.disabled, false);
  await submit(f.form);
  assert.strictEqual(f.calls.length, 1);
  assert.strictEqual(f.calls[0].url, 'https://formspree.io/f/abc123');
  assert.strictEqual(f.calls[0].init.method, 'POST');
  assert.match(f.success.textContent, /등록 완료/);
  assert.strictEqual(f.success.focused, 1);
});

test('폼 전송이 실패하면 다시 누를 수 있게 되돌린다', async () => {
  const f = waitlist('abc123', { ok: false });
  await submit(f.form);
  assert.strictEqual(f.button.disabled, false);
  assert.strictEqual(f.button.textContent, '출시 알림 받기');
  assert.match(f.success.textContent, /다시 시도/);
  assert.strictEqual(f.button.focused, 1);
});

test('Worker 주소가 없으면 규칙셋 표현만 브라우저에서 찾고 그 한계를 알린다', async () => {
  const { RULESET } = await import('../worker/src/rules.js');
  const l = lawcheck('', undefined, RULESET);
  assert.match(l.result.innerHTML, /AI 점검 서버가 연결돼 있지 않아, 규칙 15개의 표현이 글자 그대로/);
  l.textarea.value = '아토피  완치 크림, 국내유일!';
  await submit(l.form);
  assert.strictEqual(l.calls.length, 0);
  assert.strictEqual(l.result.innerHTML.match(/class="lc-card/g).length, 2);
  assert.ok(l.result.innerHTML.includes('아토피 완치'));
  assert.ok(l.result.innerHTML.includes('의료법 제56조'));
  assert.ok(!l.result.innerHTML.includes('대안:'));
  assert.match(l.result.innerHTML, /법률 자문이 아닌/);
  l.textarea.value = '촉촉한 수분 크림';
  await submit(l.form);
  assert.match(l.result.innerHTML, /규칙에 걸린 표현이 없습니다. 안전하다는 뜻은 아닙니다/);
  assert.match(l.result.innerHTML, /글자 그대로/);
});

test("심심하다는 뜻의 '무료함'은 '무료' 규칙에 걸리지 않는다", async () => {
  const { RULESET } = await import('../worker/src/rules.js');
  const l = lawcheck('', undefined, RULESET);
  const hits = async (text) => {
    l.textarea.value = text;
    await submit(l.form);
    return (l.result.innerHTML.match(/class="lc-card/g) || []).length;
  };
  for (const text of ['무료함을 달래는 책', '무료한 오후에 읽기 좋은 책', '주말이 무료하다면']) {
    assert.strictEqual(await hits(text), 0, text);
  }
  for (const text of ['배송비 무료', '무료 한정 수량', '무료한정', '무료 함께 체험', '무료 하루 체험', '무료함을 달랠 무료 체험']) {
    assert.strictEqual(await hits(text), 1, text);
  }
});

test('Worker 주소도 규칙셋도 없으면 점검 입력을 막고 안내한다', () => {
  const l = lawcheck('');
  assert.strictEqual(l.textarea.disabled, true);
  assert.strictEqual(l.button.disabled, true);
  assert.match(l.result.innerHTML, /지금은 점검할 수 없습니다/);
});

test('점검 문안이 4000자를 넘으면 보내지 않고 알린다', async () => {
  const l = lawcheck('https://api.example', { ok: true });
  l.textarea.value = '가'.repeat(4001);
  await submit(l.form);
  assert.strictEqual(l.calls.length, 0);
  assert.match(l.result.innerHTML, /4000자까지/);
});

test('Worker 주소가 있으면 /check로 보내고 결과를 이스케이프해 보여 준다', async () => {
  const finding = {
    excerpt: '<b>완치</b>', severity: 'red', category: '의료광고',
    basis: '의료법 제56조', explanation: '이유', suggestion: '대안'
  };
  const l = lawcheck('https://api.example', {
    ok: true, status: 200, json: async () => ({ overall_risk: 'high', findings: [finding], disclaimer: '고지' })
  });
  l.textarea.value = ' 카피 ';
  await submit(l.form);
  assert.strictEqual(l.calls[0].url, 'https://api.example/check');
  assert.strictEqual(l.calls[0].init.body, JSON.stringify({ text: '카피' }));
  assert.ok(l.result.innerHTML.includes('&lt;b&gt;완치&lt;/b&gt;'));
  assert.strictEqual(l.button.disabled, false);
  assert.strictEqual(l.button.focused, 1);
});

test('법률·세무 판단처럼 보이는 화면은 법률 검토를 받지 않았고 자문이 아니라고 알린다', () => {
  const pages = ['aedo/index.html', 'aedo/app.html', 'jasan/index.html', 'jasan/app/index.html',
    'jeongsan/index.html', 'jeongsan/app/index.html', 'jeongsan/app/report.js',
    'sangjo/index.html', 'sangjo/calc.html'];
  for (const page of pages) {
    assert.match(read(page), /검토를 받지 않았/, page);
    assert.match(read(page), /자문/, page);
  }
});

test('법규나라 소개에 적은 규칙 수는 규칙셋과 같고, 수정 예시는 AI 점검을 연결했을 때로 적는다', async () => {
  const { RULESET } = await import('../worker/src/rules.js');
  const html = read('lawcheck/index.html');
  const counts = [...html.matchAll(/규칙 (\d+)개/g)].map((m) => Number(m[1]));
  assert.ok(counts.length >= 2);
  assert.deepStrictEqual([...new Set(counts)], [RULESET.length]);
  const examples = html.split('\n').filter((line) => line.includes('수정 예시'));
  assert.ok(examples.length > 0);
  for (const line of examples) assert.match(line, /AI 점검을 연결하면/);
});

test('허브는 폼을 연결하지 않은 동안 대기자 등록을 권하지 않는다', () => {
  assert.doesNotMatch(read('index.html'), /대기자|수요를 재고 있는/);
});

test('허브 첫 화면도 결과가 자문이 아니라고 알린다', () => {
  assert.match(read('index.html'), /법률·세무 검토를 받지 않았고.*자문이 아닙니다/);
});

test('화면에 나오는 파일에는 이모지를 쓰지 않는다', () => {
  const dirs = ['.', 'aedo', 'jasan', 'jasan/app', 'jeongsan', 'jeongsan/app', 'lawcheck', 'sangjo', 'shared', 'worker/src'];
  const files = dirs.flatMap((dir) => fs.readdirSync(path.join(ROOT, dir))
    .filter((name) => /\.(html|js)$/.test(name) && !name.endsWith('.test.js')).map((name) => path.join(dir, name)));
  assert.ok(files.length > 20);
  for (const file of files) assert.doesNotMatch(read(file), /(?!↗)\p{Extended_Pictographic}/u, file);
});

// 화면, 리포트, README의 글에서 같은 말은 한 가지로 적는다
test('띄어쓰기와 표기를 한 가지로 맞춘다', () => {
  const files = fs.readdirSync(ROOT, { recursive: true }).map((file) => file.split(path.sep).join('/'))
    .filter((file) => /\.(html|js|css|md)$/.test(file) && !/node_modules|^\./.test(file));
  assert.ok(files.length > 40);
  const particle = /[A-Za-z0-9)}`'"] (?:에|에서|은|는|이|가|을|를|의|로|으로|와|과|도|만|까지|부터|에게)(?= |$)/m;
  for (const file of files) {
    const text = read(file);
    assert.doesNotMatch(text, /\u2014/, file + ': 줄표');
    if (/test|\.css$/.test(file)) continue;
    const shown = text.replace(/^\s*\/\/.*$|\s\/\/ .*$|\/\*[\s\S]*?\*\//gm, ''); // 코드 주석은 뺀다
    assert.doesNotMatch(shown, particle, file + ': 앞말에 붙여 쓸 조사');
    // 보조 용언은 띄어 쓴다. 사전에 한 낱말로 오른 말(돌려주다, 살펴보다, 도와드리다 등)은 붙인다
    const joined = shown.match(/[가-힣]*[아어여해와워려겨쳐져춰둬써떠돼봐꺼켜펴](?:보|봅|봤|봐|본|볼|드리|드려|드린|드릴|드립|주|줍|준|줄|줘|줬|두|둡|둔|둘|둬|뒀|놓|놔)[가-힣]*/g) ?? [];
    assert.deepEqual(joined.filter((word) => !/^(?:돌려|살펴|도와|물려|손해보험)/.test(word)), [], file + ': 띄어 쓸 보조 용언');
    assert.doesNotMatch(shown, /떼간|중복차감|컬럼|플래그|\d(?:만|억|조)원/, file);
  }
});

test('모든 페이지가 파비콘을 가리키고 그 파일이 있다', () => {
  const pages = ['index.html', 'aedo/app.html', 'jasan/app/index.html', 'jeongsan/app/index.html', 'sangjo/calc.html',
    ...SERVICES.map((name) => name + '/index.html')];
  for (const page of pages) {
    const icon = read(page).match(/<link rel="icon" href="([^"]+)" type="image\/svg\+xml"/);
    assert.ok(icon, page);
    assert.match(read(path.join(path.dirname(page), icon[1])), /^<svg /, page);
  }
});

test('바깥에서 불러오는 스크립트는 버전과 내용(integrity)을 고정한다', () => {
  let count = 0;
  for (const page of ['index.html', ...SERVICES.map((s) => s + '/index.html'), 'aedo/app.html', 'jasan/app/index.html', 'jeongsan/app/index.html', 'sangjo/calc.html']) {
    for (const [tag, url] of read(page).matchAll(/<script\b[^>]*src="(https?:[^"]+)"[^>]*>/g)) {
      count++;
      assert.match(url, /^https:.*-\d+\.\d+\.\d+\//, page);
      assert.match(tag, / integrity="sha384-[A-Za-z0-9+/]{64}"/, page);
      assert.match(tag, / crossorigin="anonymous"/, page);
    }
  }
  assert.strictEqual(count, 1);
});

test('점검 결과가 빠진 응답은 걸린 표현이 없다고 보지 않는다', async () => {
  const l = lawcheck('https://api.example', { ok: true, status: 200, json: async () => ({}) });
  l.textarea.value = '아토피 완치';
  await submit(l.form);
  assert.doesNotMatch(l.result.innerHTML, /규칙에 걸린 표현이 없습니다/);
  assert.match(l.result.innerHTML, /다시 시도/);
});
