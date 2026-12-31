const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../aedo/engine.js');
const TASKS = require('../aedo/tasks.js');
const { CATEGORIES } = require('../jasan/app/data.js');
const { buildTaskList } = require('../jasan/app/logic.js');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const plain = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '').replace(/<(title|h\d|p|li|div|span|label|button|option|section)\b[^>]*>/g, '\n').replace(/<[^>]*>/g, '');

// 순서를 말하는 안내 문장과, 그 말대로라면 목록에서 앞과 뒤에 있어야 할 항목
const AEDO = [
  ['이후 거의 모든 절차의 출발점입니다', 'report-death', TASKS.map((t) => t.id).filter((id) => id !== 'report-death')],
  ['상속포기 기한(3개월)이 지나기 전에 신청하세요', 'safe-inheritance', ['renounce']],
  ['안심상속 조회부터 신청하세요', 'safe-inheritance', ['renounce']],
  ['가정법원의 수리 심판을 고지받기 전에는', 'renounce', ['financial-claim', 'car-transfer', 'property-registration']],
  ['재산조회 결과를 바탕으로', 'safe-inheritance', ['financial-claim']],
  // 안심상속을 신청하면 고인 계좌의 자동이체가 제한될 수 있다(행정안전부예규 제403호 별지 1)
  ['안심상속을 신청하기 전에 그 계좌에서 자동이체로 나가는 요금부터', 'cancel-subscriptions', ['safe-inheritance', 'renounce', 'financial-claim']],
  ['가능한 한 빨리 · 안심상속 신청 전에', 'cancel-subscriptions', ['safe-inheritance']],
  ['신청하기 전에 그 계좌에서 자동이체로 나가는 요금을 확인해', 'cancel-subscriptions', ['safe-inheritance']],
  ['사망신고 후 확인', 'report-death', ['health-insurance']],
];
const JASAN = [
  ['자동결제(통신·구독·공과금 등)부터 파악해', 'subscription', ['card']],
  ['카드를 먼저 해지하면', 'subscription', ['card']],
  ['계좌에서 나가는 자동이체부터', 'subscription', ['bank']],
  // 보험과 은행 항목이 안심상속 조회를 권하므로 자동이체 정리가 그보다 앞에 있어야 한다
  ['안심상속을 신청하기 전에 그 계좌에서 자동이체로 나가는 요금부터', 'subscription', ['insurance', 'bank']],
  ["안심상속은 '구독·통신' 항목의 자동이체부터 정리한 뒤에 신청하세요", 'subscription', ['insurance']],
  ['해지 전 카드·계좌를 먼저 막으면', 'subscription', ['bank', 'card']],
  ['서비스 해지를 먼저 처리하세요', 'subscription', ['bank', 'card']],
];
// 한 파일 안에서 앞 글이 뒤 글보다 먼저 나와야 하는 곳
const PAGES = [
  ['jasan/app/index.html', '내역을 먼저 한 번에 조회해 보세요', 'id="cat-list"'],
  ['jasan/app/index.html', '신청하기 전에 그 계좌에서 자동이체로 나가는 요금부터', 'id="cat-list"'],
  ['README.md', '배포하기 전에 Anthropic 콘솔에서 월 지출 한도를', 'npx wrangler deploy  '],
];
// 순서를 말하지만 목록의 순서와는 상관없는 글
const OUTSIDE = [
  '무엇부터', '가장 먼저 알려 드릴게요', '먼저 써 보기 신청', // 소개 제목과 대기자 폼
  '올리기 전에', // 광고를 올리는 일
  '상속인이 그 전에 출국하면', // 출국하는 사람의 신고 기한
  '정부24나 주민센터에 먼저 확인하세요', // 신청 기한이 지났을 수 있을 때의 확인
  '보험조회 서비스로 먼저 확인하세요', // 보험 항목 안에서 끝나는 일
  '수리 심판을 고지받기 전에는', // 유언이후에는 상속포기 항목이 없다
  '그 내용부터 확인하세요', // 회사의 설명을 읽는 일
  '나중에 확인되면', // 입력을 고치는 때
  '기한 순', '기한이 빠른 순서', '이 순서로 붙여 둡니다', // 아래 '소개와 화면의 나열' 테스트에서 본다
];
const ORDER_WORDS = /먼저|기 전|전에|나중에|그다음|출발점|바탕으로|신고 후|순으로|순서|정렬|(?<!일|날|날로|날'|처음|\d회)부터/;

function strings(value) {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
}
const unlisted = (texts, known) => texts.flatMap((text) => text.split(/(?<=[.?!])\s+|\n/))
  .filter((s) => ORDER_WORDS.test(s) && !known.some((k) => s.includes(k))).map((s) => s.trim());

function aedoLists() {
  const situation = { hasDebt: true, hasCar: true, housing: 'own', isBusiness: true };
  const lists = [];
  for (const deathDate of ['2024-02-29', '2026-01-01', '2026-08-31', '2026-12-31']) {
    for (const days of [0, 29, 30, 89, 95, 200, 500, 800]) {
      const today = E.parseDate(deathDate);
      today.setDate(today.getDate() + days);
      lists.push(E.buildTimeline({ ...situation, deathDate }, TASKS, today).map((t) => t.id));
    }
  }
  return lists;
}
const jasanList = () => buildTaskList(Object.fromEntries(CATEGORIES.map((c) => [c.id, { items: ['가'], others: [] }])), CATEGORIES);

function checkOrder(rows, texts, lists) {
  for (const [text, first, later] of rows) {
    assert.ok(texts.some((t) => t.includes(text)), `문장이 없음: ${text}`);
    for (const ids of lists) {
      for (const id of later) assert.ok(ids.includes(first) && ids.includes(id) && ids.indexOf(first) < ids.indexOf(id), `"${text}"인데 ${first}가 ${id}보다 뒤에 있음: ${ids}`);
    }
  }
}

test('이후에: 순서를 말하는 안내와 할 일 목록의 순서가 같다', () => {
  checkOrder(AEDO, strings(TASKS), aedoLists());
});

test('유언이후: 순서를 말하는 안내와 할 일 목록의 순서가 같다', () => {
  checkOrder(JASAN, strings(CATEGORIES), [jasanList().map((g) => g.categoryId)]);
});

test('먼저 하라는 안내는 그 일을 시작하는 곳보다 앞에 적는다', () => {
  for (const [file, first, later] of PAGES) {
    const text = read(file);
    assert.ok(text.includes(first) && text.includes(later) && text.indexOf(first) < text.indexOf(later), `${file}: ${first}`);
  }
});

test('순서를 말하는 문장은 모두 위 표에 있다', () => {
  const pages = ['index.html', 'aedo/index.html', 'aedo/app.html', 'jasan/index.html', 'jasan/app/index.html',
    'jeongsan/index.html', 'jeongsan/app/index.html', 'sangjo/index.html', 'sangjo/calc.html', 'lawcheck/index.html'];
  assert.deepEqual(unlisted(strings(TASKS), [...AEDO.map((r) => r[0]), ...OUTSIDE]), []);
  assert.deepEqual(unlisted(strings(CATEGORIES), [...JASAN.map((r) => r[0]), ...OUTSIDE]), []);
  for (const page of pages) {
    assert.deepEqual(unlisted([plain(read(page))], [...PAGES.map((r) => r[1]), ...OUTSIDE]), [], page);
  }
});

test('소개와 화면의 나열도 실제 목록의 순서와 같다', () => {
  const inOrder = (text, words) => {
    const at = words.map((word) => text.indexOf(word));
    assert.ok(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1])), `${words} 순서가 아님: ${text.trim()}`);
  };
  const line = (file, mark) => plain(read(file)).split('\n').find((l) => l.includes(mark)) ?? assert.fail(`${file}: ${mark}`);

  const names = { 'report-death': '사망신고', 'safe-inheritance': '안심상속', renounce: '상속포기', 'inheritance-tax': '상속세' };
  for (const ids of aedoLists()) inOrder(line('aedo/index.html', '기한 순'), ids.filter((id) => names[id]).map((id) => names[id]));
  // 기한 순에서 벗어나는 세 가지 일의 순서와 까닭을 목록 위에 적는다
  assert.match(plain(read('aedo/app.html')), /기한이 빠른 순서.*정기결제 해지, 안심상속 신청, 상속포기는 이 순서로 붙여 둡니다.*정해지지 않은 나머지 일은 맨 뒤.*빨리 할수록 좋은 일/);
  for (const ids of aedoLists()) assert.ok(ids.join().includes('cancel-subscriptions,safe-inheritance,renounce'), ids.join());

  const actions = jasanList().map((g) => ({ refund: '환급', stop: '중지', inherit: '승계', cancel: '해지' })[g.action]);
  inOrder(line('jasan/index.html', '한눈에'), actions.map((a) => (a === '중지' ? '멈출' : a)));
  for (const [file, mark] of [['jasan/index.html', '중지·'], ['jasan/app/index.html', '할 일 목록으로'], ['index.html', '항목을 정리']]) {
    inOrder(line(file, mark), actions);
  }
  for (const file of ['index.html', 'jasan/index.html', 'jasan/app/index.html', 'README.md']) {
    for (const [found] of read(file).matchAll(/(?:환급|중지|승계|해지)(?:·(?:환급|중지|승계|해지)){2,}/g)) assert.equal(found, actions.join('·'), file);
  }
  // 고르는 화면은 자산 종류 순서대로 나온다
  const kinds = CATEGORIES.map((c) => ({ insurance: '보험', bank: '은행', card: '카드', subscription: '구독' })[c.id]);
  for (const mark of ['목록에서 체크', '보험·은행']) inOrder(line('jasan/index.html', mark), kinds);
});

test('안심상속을 신청하면 계좌가 제한될 수 있다고 단정하지 않고 알리며, 근거와 확인한 날을 적는다', () => {
  const note = /신청한 사실이 금융회사에 통보되면 고인 계좌의 입출금과 자동이체가 제한될 수 있/;
  const source = /행정안전부예규 제403호 별지 1[^)]*2026년 12월 31일 확인\)/;
  const task = (id) => TASKS.find((t) => t.id === id);
  const texts = {
    '이후에 안심상속': task('safe-inheritance').caution,
    '이후에 결과 화면': plain(read('aedo/app.html')),
    '유언이후 구독·통신': CATEGORIES.find((c) => c.id === 'subscription').guide.caution,
    '유언이후 첫 화면': plain(read('jasan/app/index.html')),
  };
  for (const [name, text] of Object.entries(texts)) {
    assert.match(text, note, name);
    assert.match(text, source, name);
  }
  assert.match(task('safe-inheritance').source.label, /제403호 제6조·별지 1/);
  assert.match(read('README.md'), /금융회사마다 조치가 다를 수 있고, 통보가 언제 되는지는 확인하지 못했다/);
  for (const text of [...strings(TASKS), ...strings(CATEGORIES)]) assert.doesNotMatch(text, /(?:지급|거래)정지(?:됩니다|된다)/);
});
