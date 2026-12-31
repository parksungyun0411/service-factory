import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNumber, autoDetectColumns, columnCandidates, normalizeRows } from '../mapping.js';

test('parseNumber: 콤마·원화기호·공백 제거 후 숫자', () => {
  assert.equal(parseNumber('₩1,234'), 1234);
  assert.equal(parseNumber(' 12,500 '), 12500);
  assert.equal(parseNumber(5000), 5000);
  assert.equal(parseNumber('-2,000'), -2000);
  assert.equal(parseNumber('10,000원'), 10000);
  assert.equal(parseNumber('-1,500 원'), -1500);
});

test('parseNumber: 빈 값·하이픈·숫자아님 → null', () => {
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('   '), null);
  assert.equal(parseNumber('-'), null);
  assert.equal(parseNumber(null), null);
  assert.equal(parseNumber(undefined), null);
  assert.equal(parseNumber('abc'), null);
  assert.equal(parseNumber('원'), null);
  assert.equal(parseNumber('1만원'), null);
});

test('autoDetectColumns: 키워드로 열 추측', () => {
  const headers = ['주문번호', '결제일', '주문금액', '중개수수료', '정산금액', '할인전금액', '할인후금액', '비고'];
  const m = autoDetectColumns(headers);
  assert.equal(m.orderId, '주문번호');
  assert.equal(m.date, '결제일');
  assert.equal(m.orderAmount, '주문금액');
  assert.equal(m.commission, '중개수수료');
  assert.equal(m.deposit, '정산금액');
  assert.equal(m.discountBefore, '할인전금액');
  assert.equal(m.discountAfter, '할인후금액');
});

test('autoDetectColumns: 매칭 없으면 null', () => {
  const m = autoDetectColumns(['가', '나']);
  assert.equal(m.orderAmount, null);
  assert.equal(m.commission, null);
});

test('normalizeRows: 매핑대로 숫자 정규화 + rawIndex', () => {
  const raw = [
    { '주문번호': 'A1', '주문금액': '10,000', '중개수수료': '₩1,500', '정산금액': '8,500' },
    { '주문번호': 'A2', '주문금액': '20,000', '중개수수료': '3,000', '정산금액': '' },
  ];
  const mapping = { orderId: '주문번호', date: null, orderAmount: '주문금액', commission: '중개수수료', deposit: '정산금액', discountBefore: null, discountAfter: null };
  const recs = normalizeRows(raw, mapping);
  assert.equal(recs.length, 2);
  assert.deepEqual({ orderId: recs[0].orderId, orderAmount: recs[0].orderAmount, commission: recs[0].commission, deposit: recs[0].deposit, rawIndex: recs[0].rawIndex }, { orderId: 'A1', orderAmount: 10000, commission: 1500, deposit: 8500, rawIndex: 0 });
  assert.equal(recs[1].deposit, null);
  assert.equal(recs[1].date, '');
  assert.equal(recs[1].discountBefore, null);
});

test('normalizeRows: 숫자로 읽지 못한 칸만 unreadable에 담고 엑셀 날짜는 yyyy-mm-dd로 바꾼다', () => {
  const mapping = { orderId: '번호', date: '날짜', orderAmount: '금액', commission: '수수료', deposit: null, discountBefore: null, discountAfter: null };
  const recs = normalizeRows([
    { '번호': '001', '날짜': new Date(Date.UTC(2026, 0, 2)), '금액': '확인중', '수수료': '-' },
    { '번호': '002', '날짜': '2026.1.3', '금액': 10000, '수수료': '' },
  ], mapping);
  assert.deepEqual(recs[0].unreadable, ['금액 "확인중"']);
  assert.equal(recs[0].date, '2026-01-02');
  assert.equal(recs[0].orderId, '001');
  assert.deepEqual(recs[1].unreadable, []);
});

test('autoDetectColumns: 비율 열은 금액으로 고르지 않고 더 구체적인 이름을 먼저 고른다', () => {
  const pick = (headers, field) => autoDetectColumns(headers)[field];
  assert.equal(pick(['주문번호', '수수료율(%)', '중개수수료'], 'commission'), '중개수수료');
  assert.equal(pick(['수수료 합계', '중개수수료'], 'commission'), '중개수수료');
  assert.equal(pick(['수수료(%)'], 'commission'), null);
  assert.equal(pick(['결제수수료', '중개수수료(6.8%)'], 'commission'), '중개수수료(6.8%)'); // 이름에 비율을 적은 금액 열
  assert.equal(pick(['정산금액', '실입금액'], 'deposit'), '실입금액');
  assert.equal(pick(['입금금액'], 'deposit'), '입금금액');
  assert.equal(pick(['지급금액'], 'deposit'), '지급금액');
});

test('autoDetectColumns: 주문번호 열이 없으면 금액이나 날짜 열을 주문번호로 고르지 않는다', () => {
  assert.equal(autoDetectColumns(['Order Date', 'Order Amount']).orderId, null);
  assert.equal(autoDetectColumns(['주문일시', '주문금액']).orderId, null);
  for (const h of ['Order ID', 'order_id', 'Order No.', 'orderNumber']) assert.equal(autoDetectColumns([h]).orderId, h);
});

function permutations(list) {
  return list.length < 2 ? [list] : list.flatMap((x, i) => permutations(list.toSpliced(i, 1)).map((rest) => [x, ...rest]));
}

test('autoDetectColumns: 이름이 같은 열이 있으면 비슷한 열이 어디에 있든 그 열을 고른다', () => {
  const headers = ['주문번호', '할인 전 주문금액', '할인 후 주문금액', '주문금액', '중개수수료 부가세', '중개수수료(6.8%)', '정산금액'];
  const orders = permutations(headers);
  assert.equal(orders.length, 5040);
  for (const order of orders) {
    assert.deepEqual(autoDetectColumns(order), {
      orderId: '주문번호', date: null, orderAmount: '주문금액', commission: '중개수수료(6.8%)', deposit: '정산금액',
      discountBefore: '할인 전 주문금액', discountAfter: '할인 후 주문금액',
    }, order.join());
  }
  assert.equal(autoDetectColumns(['할인 전 주문금액(원)', '주문금액(원)']).orderAmount, '주문금액(원)');
});

test('autoDetectColumns: 이름이 같은 열이 없고 비슷한 열이 둘 이상이면 고르지 않고 후보로 알려 준다', () => {
  for (const [field, ...headers] of [
    ['orderAmount', '할인 전 주문금액', '할인 후 주문금액'],
    ['commission', '중개수수료 부가세', '결제수수료'],
    ['commission', '중개수수료(6.8%)', '중개수수료(9.8%)'],
    ['commission', '중개수수료', '중개수수료_1'], // SheetJS는 이름이 같은 두 번째 열에 _1을 붙인다
    ['deposit', '입금예정금액 합계', '정산금액 소계', '실입금 합계'],
    ['date', '주문일자', '결제일시'],
    ['orderId', '원주문번호', '주문번호(배달)'],
  ]) {
    for (const order of permutations(headers)) {
      assert.equal(autoDetectColumns(order)[field], null, order.join());
      assert.deepEqual(columnCandidates(order)[field].toSorted(), headers.filter((h) => !h.startsWith('입금예정')).toSorted(), order.join());
    }
  }
});
