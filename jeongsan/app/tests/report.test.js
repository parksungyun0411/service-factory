import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCSV, renderReportHTML, settlementPeriod, TYPE_LABELS } from '../report.js';

const flags = [
  { type: 'excess_commission', orderId: 'A2', date: '2026-01-02', orderAmount: 10000, expected: 1000, actual: 1500, diff: 500, reason: '과다 차감, "주의"' },
];

test('toCSV: 헤더 + 행, 콤마/따옴표 이스케이프', () => {
  const csv = toCSV(flags);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], '유형,주문번호,날짜,주문액,기대값,실제값,차액,사유');
  assert.ok(lines[1].includes('과다 수수료'));
  assert.ok(lines[1].includes('A2'));
  assert.ok(lines[1].includes('"과다 차감, ""주의"""'));
});

test('renderReportHTML: 요약 금액과 고지가 포함된다', () => {
  const result = { flags, summary: { count: 1, totalSuspectWon: 500, byType: { excess_commission: 1, settlement_mismatch: 0, unsettled: 0, duplicate: 0 } } };
  const html = renderReportHTML(result, { fileName: '정산.xlsx', generatedAt: '2026-06-22' });
  assert.ok(html.includes('500'));
  assert.ok(html.includes('A2'));
  assert.ok(html.includes('법률 대리를 하지 않습니다'));
  assert.equal(TYPE_LABELS.unsettled, '미정산');
});

test('renderReportHTML: XSS 방지 - 동적 값이 HTML-escaped된다', () => {
  const xssFlags = [
    { type: 'excess_commission', orderId: '<script>', date: '2026-01-02', orderAmount: 10000, expected: 1000, actual: 1500, diff: 500, reason: '& test' },
  ];
  const result = { flags: xssFlags, summary: { count: 1, totalSuspectWon: 0, byType: { excess_commission: 1, settlement_mismatch: 0, unsettled: 0, duplicate: 0 } } };
  const html = renderReportHTML(result, { fileName: '정산.xlsx', generatedAt: '2026-06-22' });
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('&amp; test'));
});

test('settlementPeriod: 표기가 달라도 가장 이른 날과 늦은 날을 찾는다', () => {
  const records = ['2026-01-15', '2026.1.3', '20260120', '2026년 1월 9일', '', '합계'].map((date) => ({ date }));
  assert.equal(settlementPeriod(records), '2026-01-03 ~ 2026-01-20');
  assert.equal(settlementPeriod([{ date: '' }]), '');
  // 월까지만 적힌 날짜는 '12'를 1월 2일로 나누어 읽지 않는다
  for (const date of ['2026-12', '202612', '2026년 12월']) assert.equal(settlementPeriod([{ date }]), '', date);
  assert.equal(settlementPeriod([{ date: '2026. 12. 3. 18:20' }]), '2026-12-03 ~ 2026-12-03');
});

test('settlementPeriod: 한 칸에 적힌 기간은 구분자, 연도·월 생략, 공백이 달라도 끝나는 날까지 읽는다', () => {
  const day = {
    '.': (y, m, d) => [y, m, d].filter(Boolean).join('.'),
    '. ': (y, m, d) => [y, m, d].filter(Boolean).join('. ') + '.',
    '/': (y, m, d) => [y, m, d].filter(Boolean).join('/'),
    '-': (y, m, d) => [y, m, d].filter(Boolean).join('-'),
    '한글': (y, m, d) => [y && `${y}년`, m && `${m}월`, `${d}일`].filter(Boolean).join(' '),
    '붙여 씀': (y, m, d) => [y, m, d].filter(Boolean).join(''),
  };
  // [끝 날짜, 연도를 생략할 수 있는지, 월도 생략할 수 있는지]
  const ends = [[['2026', '12', '07'], true, true], [['2027', '01', '04'], true, false], [['2027', '12', '29'], false, false]];
  let read = 0, blank = 0;
  for (const [style, write] of Object.entries(day)) {
    for (const mark of ['~', '-', '\u2013']) for (const gap of ['', ' ']) for (const [[y, m, d], noYear, noMonth] of ends) {
      const forms = [write(y, m, d), noYear && write('', m, d), noMonth && write('', '', d)].filter(Boolean);
      forms.forEach((end, omitted) => {
        const date = `${write('2026', '12', '01')}${gap}${mark}${gap}${end}`;
        // 하이픈이 날짜 구분자인지 기간 구분자인지 알 수 없거나, 붙여 쓴 '1207'처럼 나눌 곳을 알 수 없으면 비워 둔다
        const unclear = omitted > 0 && ((mark === '-' && !gap && ['-', '붙여 씀'].includes(style)) || (style === '붙여 씀' && omitted === 1));
        assert.equal(settlementPeriod([{ date }]), unclear ? '' : `2026-12-01 ~ ${y}-${m}-${d}`, `${style}: ${date}`);
        unclear ? blank++ : read++;
      });
    }
  }
  assert.deepEqual([read, blank], [200, 16]);
});

test('settlementPeriod: 해를 넘기거나 시각·요일이 붙은 기간을 읽고, 읽을 수 없는 칸이 있으면 비워 둔다', () => {
  const period = (...dates) => settlementPeriod(dates.map((date) => ({ date })));
  for (const [date, expected] of [
    ['2026.12.29~01.04', '2026-12-29 ~ 2027-01-04'],
    ['2026년 12월 29일부터 1월 4일까지', '2026-12-29 ~ 2027-01-04'],
    ['2026년 12월 1일 부터 12월 7일 까지', '2026-12-01 ~ 2026-12-07'],
    ['2026.12.29 ~ 2027.01.04', '2026-12-29 ~ 2027-01-04'],
    ['2026-12-01(화) ~ 12-07(월)', '2026-12-01 ~ 2026-12-07'],
    ['2026-12-01 00:00 ~ 2026-12-07 23:59:59', '2026-12-01 ~ 2026-12-07'],
    ['2026. 12. 1. 오후 6:20:00', '2026-12-01 ~ 2026-12-01'],
    ['2026-12-01T09:00:00+09:00', '2026-12-01 ~ 2026-12-01'],
    ['2026/12/1 6:20 PM', '2026-12-01 ~ 2026-12-01'],
    ['2026년 12월 1일 화요일', '2026-12-01 ~ 2026-12-01'],
    ['2026.12.01\uff5e12.07', '2026-12-01 ~ 2026-12-07'], // 한글 입력기의 전각 물결표
  ]) assert.equal(period(date), expected, date);
  for (const date of [
    '12.01~12.07', '26.12.01~26.12.07', '2026.12.01~26.12.07', '2026.12~2027.01', '2026.12.01~', '~2026.12.07',
    '2026.12.07~12.01', '2026.12.29~04', '2026.12.07 ~ 2026.12.01', '2026.13.01', '2026.02.30', '2026.12.01~12.32',
    '2026-12-01-12-07', '2026.12.01, 2026.12.07',
  ]) assert.equal(period(date), '', date);
  assert.equal(period('2026.12.08~12.14', '2026.12.01~12.07', '합계', ''), '2026-12-01 ~ 2026-12-14');
  assert.equal(period('2026.12.01~12.07', '12.08~12.14'), '');
});

test('renderReportHTML: 기간과 대조하지 못한 행 수를 적고, 모르는 금액은 0으로 쓰지 않는다', () => {
  const unread = { type: 'unreadable', orderId: 'U1', date: '', orderAmount: null, expected: null, actual: null, diff: null, reason: '확인' };
  const summary = { count: 0, totalSuspectWon: 0, byType: { excess_commission: 0, settlement_mismatch: 0, unsettled: 0, duplicate: 0, unreadable: 1 }, blankRows: 2 };
  const html = renderReportHTML({ flags: [unread], summary }, { fileName: 'a.csv', period: '2026-01-03 ~ 2026-01-20', generatedAt: '2026. 1. 21.' });
  assert.match(html, /기간: 2026-01-03 ~ 2026-01-20/);
  assert.match(html, /확인이 필요한 행 1개 · 주문액이나 수수료가 비어 수수료를 대조하지 못한 행 2개/);
  assert.doesNotMatch(html, /text-align:right">0</);
});

test('renderReportHTML: 부호를 바꿔 계산한 행과 총액에서 뺀 겹친 금액을 알린다', () => {
  const byType = { excess_commission: 2, settlement_mismatch: 0, unsettled: 0, duplicate: 1, unreadable: 0 };
  const summary = { count: 3, totalSuspectWon: 2320, byType, blankRows: 0, flippedRows: 3, overlapWon: 820 };
  const html = renderReportHTML({ flags, summary }, { fileName: 'a.csv', period: '', generatedAt: '2026. 1. 21.' });
  assert.match(html, /수수료가 음수로 적혀 있어 부호를 바꿔 계산한 행 3개/);
  assert.match(html, /중복 차감 금액에 이미 들어 있어 총액에서 뺀 과다 수수료 820원/);
});

test('toCSV: 수식으로 읽힐 수 있는 글자 칸은 앞에 작은따옴표를 붙이고 음수 금액은 그대로 둔다', () => {
  const flag = { type: 'excess_commission', date: '', orderAmount: -10000, expected: 0, actual: 0, diff: -500, reason: '' };
  for (const orderId of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1']) {
    assert.equal(toCSV([{ ...flag, orderId }]).split('\n')[1], `과다 수수료,'${orderId},,-10000,0,0,-500,`);
  }
  const quoted = toCSV([{ ...flag, orderId: '=HYPERLINK("a","b")' }]).split('\n')[1];
  assert.ok(quoted.includes(`"'=HYPERLINK(""a"",""b"")"`));
});

// 종이는 옆으로 밀어 볼 수 없으므로 긴 주문번호가 표를 밀어내지 않아야 한다
test('renderReportHTML: 유형과 금액은 한 줄로 두고 주문번호와 사유만 줄을 바꾼다', () => {
  const html = renderReportHTML({ summary: { totalSuspectWon: 0, count: 0, byType: {} }, flags: [] }, { fileName: 'a.csv', period: '', generatedAt: '' });
  assert.match(html, /th,td\{[^}]*white-space:nowrap/);
  assert.match(html, /td:nth-child\(2\),td:last-child\{white-space:normal;overflow-wrap:anywhere/);
});
