import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoDetectColumns, normalizeRows } from '../mapping.js';
import { runAllChecks } from '../rules.js';
import { settlementPeriod, uncheckedNote } from '../report.js';

// 네 가지 의심이 한 건씩 든 정산서. 필수 열은 주문금액과 중개수수료뿐이다.
const HEADERS = ['주문번호', '결제일', '주문금액', '중개수수료', '정산금액', '할인전금액', '할인후금액'];
const ROWS = [
  ['A1', '2026-01-01', 10000, 1000, 9000, 10000, 10000],  // 정상
  ['A2', '2026-01-02', 10000, 1500, 8500, 15000, 10000],  // 과다 수수료 500원. 할인 전 금액에 매긴 값
  ['A3', '2026-01-03', 20000, 2000, 0, 20000, 20000],     // 미정산 18,000원
  ['A4', '2026-01-04', 15000, 1500, 13000, 15000, 15000], // 정산액 불일치 500원
  ['A5', '2026-01-05', 10000, 1000, 9000, 10000, 10000],
  ['A5', '2026-01-05', 10000, 1000, 9000, 10000, 10000],  // 중복 차감 1,000원
];
const OPTIONAL = ['주문번호', '결제일', '정산금액', '할인전금액', '할인후금액'];

function analyze(missing, edit = (row) => row) {
  const headers = HEADERS.filter((h) => !missing.includes(h));
  const rows = ROWS.map((cells) => {
    const row = edit(Object.fromEntries(HEADERS.map((h, i) => [h, cells[i]])));
    return Object.fromEntries(headers.map((h) => [h, row[h]]));
  });
  const mapping = autoDetectColumns(headers);
  const records = normalizeRows(rows, mapping);
  const result = runAllChecks(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 }, mapping);
  return { ...result, period: settlementPeriod(records), note: uncheckedNote(result.summary) };
}

test('선택 열 다섯 개가 있고 없는 32가지 조합: 없는 열은 의심으로 세지 않고, 못 한 점검은 알린다', () => {
  for (let bits = 0; bits < 2 ** OPTIONAL.length; bits++) {
    const missing = OPTIONAL.filter((_, i) => bits & (1 << i));
    const has = (h) => !missing.includes(h);
    const label = `없는 열: ${missing.join(', ') || '없음'}`;
    const { flags, summary, period, note } = analyze(missing);
    assert.deepEqual(summary.byType, {
      excess_commission: 1,
      settlement_mismatch: has('정산금액') ? 1 : null,
      unsettled: has('정산금액') ? 1 : null,
      duplicate: has('주문번호') ? 1 : null,
      unreadable: 0,
    }, label);
    assert.equal(summary.count, 1 + (has('정산금액') ? 2 : 0) + (has('주문번호') ? 1 : 0), label);
    assert.equal(summary.totalSuspectWon, 500 + (has('정산금액') ? 18500 : 0) + (has('주문번호') ? 1000 : 0), label);
    assert.equal(note.includes('실입금액 열을 고르지 않아 미정산과 정산액 불일치는 점검하지 않음'), !has('정산금액'), label);
    assert.equal(note.includes('주문번호 열을 고르지 않아 중복 차감은 점검하지 않음'), !has('주문번호'), label);
    const [excess] = flags.filter((f) => f.type === 'excess_commission');
    assert.equal(excess.reason.includes('할인 전 금액에 매긴 값과 일치'), has('할인전금액') && has('할인후금액'), label);
    assert.equal(period, has('결제일') ? '2026-01-01 ~ 2026-01-05' : '', label);
  }
});

test('열은 있고 칸만 비면: 실입금액은 미정산으로 잡고, 주문번호는 중복을 확인하지 못했다고 알린다', () => {
  const blank = (column) => analyze([], (row) => (row['주문번호'] === 'A1' ? { ...row, [column]: '' } : row));
  const deposit = blank('정산금액');
  assert.equal(deposit.summary.byType.unsettled, 2);
  assert.match(deposit.flags.find((f) => f.orderId === 'A1').reason, /실입금이 비어 있음/);
  const orderId = blank('주문번호');
  assert.equal(orderId.summary.byType.duplicate, 1);
  assert.match(orderId.note, /주문번호가 비어 중복 차감을 확인하지 못한 행 1개/);
  assert.equal(analyze([]).note, '');
});
