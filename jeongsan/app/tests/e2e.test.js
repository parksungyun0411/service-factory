import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoDetectColumns, normalizeRows } from '../mapping.js';
import { runAllChecks } from '../rules.js';
import { toCSV, renderReportHTML } from '../report.js';

// 합성 정산서 픽스처 (make-sample.js 와 동일한 데이터, 브라우저·xlsx 없이 인라인 정의)
// 헤더: 주문번호, 결제일, 주문금액, 중개수수료, 정산금액
const rows = [
  { '주문번호': 'A1', '결제일': '2026-01-01', '주문금액': '10000', '중개수수료': '1000', '정산금액': '9000' }, // 정상
  { '주문번호': 'A2', '결제일': '2026-01-02', '주문금액': '10000', '중개수수료': '1500', '정산금액': '8500' }, // 과다 수수료 +500
  { '주문번호': 'A3', '결제일': '2026-01-03', '주문금액': '20000', '중개수수료': '2000', '정산금액': '0' },   // 미정산
  { '주문번호': 'A4', '결제일': '2026-01-04', '주문금액': '15000', '중개수수료': '1500', '정산금액': '13000' }, // 정산액 불일치 (기대 13500)
  { '주문번호': 'A5', '결제일': '2026-01-05', '주문금액': '10000', '중개수수료': '1000', '정산금액': '9000' },
  { '주문번호': 'A5', '결제일': '2026-01-05', '주문금액': '10000', '중개수수료': '1000', '정산금액': '9000' }, // 중복 차감
];

const headers = Object.keys(rows[0]);
const mapping = autoDetectColumns(headers);
const records = normalizeRows(rows, mapping);
const result = runAllChecks(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 }, mapping);

test('E2E: byType 집계가 정확히 각 1건', () => {
  assert.deepEqual(result.summary.byType, {
    excess_commission: 1,
    settlement_mismatch: 1,
    unsettled: 1,
    duplicate: 1,
    unreadable: 0,
  });
});

test('E2E: summary.count === 4', () => {
  assert.equal(result.summary.count, 4);
});

test('E2E: totalSuspectWon === 20000', () => {
  // A2 과다 +500, A4 불일치 +500, A3 미정산 +18000, A5 중복 +1000 = 20000
  assert.equal(result.summary.totalSuspectWon, 20000);
});

test('E2E: excess_commission 플래그는 A2, diff=500', () => {
  const flag = result.flags.find((f) => f.type === 'excess_commission');
  assert.ok(flag, 'excess_commission 플래그 존재해야 함');
  assert.equal(flag.orderId, 'A2');
  assert.equal(flag.diff, 500);
});

test('E2E: settlement_mismatch 플래그는 A4, diff=500', () => {
  const flag = result.flags.find((f) => f.type === 'settlement_mismatch');
  assert.ok(flag, 'settlement_mismatch 플래그 존재해야 함');
  assert.equal(flag.orderId, 'A4');
  assert.equal(flag.diff, 500);
});

test('E2E: unsettled 플래그는 A3', () => {
  const flag = result.flags.find((f) => f.type === 'unsettled');
  assert.ok(flag, 'unsettled 플래그 존재해야 함');
  assert.equal(flag.orderId, 'A3');
});

test('E2E: duplicate 플래그는 A5', () => {
  const flag = result.flags.find((f) => f.type === 'duplicate');
  assert.ok(flag, 'duplicate 플래그 존재해야 함');
  assert.equal(flag.orderId, 'A5');
});

test('E2E: A1(정상행)은 플래그 없음', () => {
  const a1Flags = result.flags.filter((f) => f.orderId === 'A1');
  assert.equal(a1Flags.length, 0);
});

test('E2E: toCSV — 헤더 1행 + 데이터 4행', () => {
  const csv = toCSV(result.flags);
  const lines = csv.split('\n').filter((l) => l.length > 0);
  assert.equal(lines.length, 5, 'CSV는 헤더 1행 + 데이터 4행 = 5줄이어야 함');
  assert.equal(lines[0], '유형,주문번호,날짜,주문액,기대값,실제값,차액,사유');
});

test('E2E: renderReportHTML — 총액 20,000 포함', () => {
  const html = renderReportHTML(result, { fileName: 'sample.csv', generatedAt: '2026-06-22' });
  assert.ok(html.includes('20,000'), '리포트에 20,000 포함되어야 함');
});

test('E2E: renderReportHTML — 법적 고지 포함', () => {
  const html = renderReportHTML(result, { fileName: 'sample.csv', generatedAt: '2026-06-22' });
  assert.ok(html.includes('법률 대리를 하지 않습니다'), '법적 고지 문구가 포함되어야 함');
});
