import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkExcessCommission, checkSettlementMismatch, checkUnsettled, checkDuplicateDeduction, configError, runAllChecks } from '../rules.js';

const cfg = { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 };
// 선택 열을 모두 고른 상태
const columns = { orderId: '주문번호', deposit: '정산금액' };

test('checkExcessCommission: 약정율 초과 차감만 플래그', () => {
  const records = [
    { rawIndex: 0, orderId: 'A1', date: '', orderAmount: 10000, commission: 1000 }, // 정상(=기대)
    { rawIndex: 1, orderId: 'A2', date: '', orderAmount: 10000, commission: 1500 }, // 과다 +500
    { rawIndex: 2, orderId: 'A3', date: '', orderAmount: 10000, commission: 800 },  // 덜 떼감 → 무시
  ];
  const flags = checkExcessCommission(records, cfg);
  assert.equal(flags.length, 1);
  assert.equal(flags[0].orderId, 'A2');
  assert.equal(flags[0].type, 'excess_commission');
  assert.equal(flags[0].expected, 1000);
  assert.equal(flags[0].actual, 1500);
  assert.equal(flags[0].diff, 500);
});

test('checkExcessCommission: 오차 이내는 무시, 필수값 null은 건너뜀', () => {
  const records = [
    { rawIndex: 0, orderId: 'B1', date: '', orderAmount: 10000, commission: 1050 }, // +50
    { rawIndex: 1, orderId: 'B2', date: '', orderAmount: null, commission: 5000 },  // null 건너뜀
  ];
  const flags = checkExcessCommission(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 100 });
  assert.equal(flags.length, 0);
});

test('checkSettlementMismatch: 기대 실입금과 다르면 플래그', () => {
  const records = [
    { rawIndex: 0, orderId: 'C1', date: '', orderAmount: 10000, commission: 1000, deposit: 9000 }, // 정상
    { rawIndex: 1, orderId: 'C2', date: '', orderAmount: 10000, commission: 1000, deposit: 8500 }, // 500 덜 받음
  ];
  const flags = checkSettlementMismatch(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 });
  assert.equal(flags.length, 1);
  assert.equal(flags[0].orderId, 'C2');
  assert.equal(flags[0].type, 'settlement_mismatch');
  assert.equal(flags[0].expected, 9000);
  assert.equal(flags[0].actual, 8500);
  assert.equal(flags[0].diff, 500);
});

test('checkSettlementMismatch: otherFixedFee 반영, null 건너뜀', () => {
  const records = [
    { rawIndex: 0, orderId: 'D1', date: '', orderAmount: 10000, commission: 1000, deposit: 8800 }, // 기대 8800(고정200) → 정상
    { rawIndex: 1, orderId: 'D2', date: '', orderAmount: 10000, commission: 1000, deposit: null }, // null 건너뜀
  ];
  const flags = checkSettlementMismatch(records, { agreedRatePct: 10, otherFixedFee: 200, toleranceWon: 0 });
  assert.equal(flags.length, 0);
});

test('checkUnsettled: 주문은 있는데 입금 0/null', () => {
  const records = [
    { rawIndex: 0, orderId: 'E1', date: '', orderAmount: 10000, commission: 1000, deposit: 9000 }, // 정상
    { rawIndex: 1, orderId: 'E2', date: '', orderAmount: 10000, commission: 1000, deposit: 0 },    // 미정산
    { rawIndex: 2, orderId: 'E3', date: '', orderAmount: 10000, commission: 1000, deposit: null }, // 미정산
  ];
  const flags = checkUnsettled(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 });
  assert.equal(flags.length, 2);
  assert.deepEqual(flags.map((f) => f.orderId).sort(), ['E2', 'E3']);
  assert.equal(flags[0].type, 'unsettled');
});

test('checkUnsettled: 주문액 0/null은 대상 아님', () => {
  const records = [
    { rawIndex: 0, orderId: 'F1', date: '', orderAmount: 0, commission: 0, deposit: 0 },
    { rawIndex: 1, orderId: 'F2', date: '', orderAmount: null, commission: 0, deposit: null },
  ];
  const flags = checkUnsettled(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 });
  assert.equal(flags.length, 0);
});

test('checkDuplicateDeduction: 같은 주문번호 수수료 중복 차감', () => {
  const records = [
    { rawIndex: 0, orderId: 'G1', date: '', orderAmount: 10000, commission: 1000, deposit: 9000 },
    { rawIndex: 1, orderId: 'G1', date: '', orderAmount: 10000, commission: 1000, deposit: 9000 }, // 중복
    { rawIndex: 2, orderId: 'G2', date: '', orderAmount: 5000, commission: 500, deposit: 4500 },
  ];
  const flags = checkDuplicateDeduction(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 });
  assert.equal(flags.length, 1);
  assert.equal(flags[0].orderId, 'G1');
  assert.equal(flags[0].type, 'duplicate');
  assert.equal(flags[0].diff, 1000);
  assert.equal(flags[0].reason, '주문번호 G1에서 수수료 1,000원이 또 차감됨(2번째)');
});

test('checkDuplicateDeduction: 빈 주문번호/1회 등장은 무시', () => {
  const records = [
    { rawIndex: 0, orderId: '', date: '', orderAmount: 10000, commission: 1000, deposit: 9000 },
    { rawIndex: 1, orderId: '', date: '', orderAmount: 10000, commission: 1000, deposit: 9000 },
    { rawIndex: 2, orderId: 'H1', date: '', orderAmount: 5000, commission: 500, deposit: 4500 },
  ];
  const flags = checkDuplicateDeduction(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 });
  assert.equal(flags.length, 0);
});

test('checkSettlementMismatch: deposit===0인 행은 플래그 없음 (미정산 우선)', () => {
  const records = [
    { rawIndex: 0, orderId: 'Z1', date: '', orderAmount: 20000, commission: 2000, deposit: 0 },
  ];
  const flags = checkSettlementMismatch(records, { agreedRatePct: 10, otherFixedFee: 0, toleranceWon: 0 });
  assert.equal(flags.length, 0, 'deposit===0인 행은 settlement_mismatch 대상 아님');
});

test('runAllChecks: 4체크 통합 + 요약 집계', () => {
  const records = [
    { rawIndex: 0, orderId: 'X1', date: '', orderAmount: 10000, commission: 1500, deposit: 8500 }, // 과다 +500
    { rawIndex: 1, orderId: 'X2', date: '', orderAmount: 10000, commission: 1000, deposit: 0 },    // 미정산
  ];
  const result = runAllChecks(records, cfg, columns);
  assert.ok(result.summary.count >= 2);
  assert.equal(result.summary.byType.excess_commission, 1);
  assert.equal(result.summary.byType.unsettled, 1);
  assert.ok(result.summary.totalSuspectWon > 0);
  assert.equal(result.flags.length, result.summary.count);
});

test('checkExcessCommission: 할인 전·후 금액이 있으면 어느 기준으로 매겼는지 알린다', () => {
  const base = { rawIndex: 0, orderId: 'D1', date: '', orderAmount: 10000, discountBefore: 12000, discountAfter: 10000 };
  const reason = (r, tol = 0) => checkExcessCommission([{ ...base, ...r }], { ...cfg, toleranceWon: tol })[0].reason;
  assert.match(reason({ commission: 1200 }), /할인 전 기준 1,200원, 할인 후 기준 1,000원: 할인 전 금액에 매긴 값과 일치/);
  assert.match(reason({ commission: 1500 }), /어느 쪽과도 맞지 않음/);
  assert.match(reason({ orderAmount: 8000, commission: 1000 }), /할인 후 금액에 매긴 값과 일치/);
  assert.match(reason({ orderAmount: 8000, commission: 1100 }, 100), /어느 쪽인지 구분되지 않음/);
  assert.doesNotMatch(reason({ commission: 1200, discountAfter: null }), /할인/);
});

test('runAllChecks: 숫자로 읽지 못한 행은 대조하지 않고 확인 필요로 알린다', () => {
  const records = [
    { rawIndex: 0, orderId: 'U1', date: '', orderAmount: 10000, commission: 1000, deposit: null, unreadable: ['정산금액 "보류"'] },
    { rawIndex: 1, orderId: 'U2', date: '', orderAmount: 10000, commission: null, deposit: 9000, unreadable: [] },
  ];
  const { flags, summary } = runAllChecks(records, cfg, columns);
  assert.deepEqual(flags.map((f) => [f.type, f.orderId]), [['unreadable', 'U1']]);
  assert.match(flags[0].reason, /정산금액 "보류"/);
  assert.equal(summary.count, 0);
  assert.equal(summary.byType.unreadable, 1);
  assert.equal(summary.blankRows, 1);
  assert.equal(summary.totalSuspectWon, 0);
});

const signedRows = (sign) => [
  { rawIndex: 0, orderId: 'A1', date: '', orderAmount: 10000, commission: sign * 680, deposit: 9320 },
  { rawIndex: 1, orderId: 'A2', date: '', orderAmount: 10000, commission: sign * 1500, deposit: 8500 },
  { rawIndex: 2, orderId: 'A2', date: '', orderAmount: 10000, commission: sign * 1500, deposit: 8500 },
];
const cfg68 = { agreedRatePct: 6.8, otherFixedFee: 0, toleranceWon: 0 };

test('runAllChecks: 수수료를 음수로 적은 정산서도 양수로 적은 것과 같은 결과를 낸다', () => {
  const plus = runAllChecks(signedRows(1), cfg68, columns);
  const minus = runAllChecks(signedRows(-1), cfg68, columns);
  assert.deepEqual(plus.summary.byType, { excess_commission: 2, settlement_mismatch: 0, unsettled: 0, duplicate: 1, unreadable: 0 });
  assert.deepEqual(minus.flags, plus.flags);
  assert.equal(plus.summary.flippedRows, 0);
  assert.equal(minus.summary.flippedRows, 3);
});

test('runAllChecks: 음수 정산서에서 취소 행과 수수료 0원 행은 의심 건이 되지 않는다', () => {
  const { flags, summary } = runAllChecks([
    ...signedRows(-1).slice(0, 1),
    { rawIndex: 1, orderId: 'C1', date: '', orderAmount: -10000, commission: 680, deposit: -9320 },
    { rawIndex: 2, orderId: 'C2', date: '', orderAmount: -10000, commission: -680, deposit: -9320 },
    { rawIndex: 3, orderId: 'Z1', date: '', orderAmount: 10000, commission: 0, deposit: 10000 },
  ], cfg68, columns);
  assert.deepEqual(flags, []);
  assert.equal(summary.flippedRows, 2);
});

test('runAllChecks: 양수 정산서의 취소 행과 일부 환급 행 때문에 부호를 뒤집지 않는다', () => {
  const { flags, summary } = runAllChecks([
    ...signedRows(1).slice(0, 2),
    { rawIndex: 2, orderId: 'C1', date: '', orderAmount: -10000, commission: -680, deposit: -9320 },
    { rawIndex: 3, orderId: 'R1', date: '', orderAmount: 10000, commission: -300, deposit: 10300 },
  ], cfg68, columns);
  assert.deepEqual(flags.map((f) => [f.type, f.orderId]), [['excess_commission', 'A2']]);
  assert.equal(summary.flippedRows, 0);
});

test('runAllChecks: 중복으로 잡힌 행의 과다분은 총 의심 금액에 두 번 더하지 않는다', () => {
  const { summary } = runAllChecks(signedRows(1), cfg68, columns);
  assert.equal(summary.totalSuspectWon, 820 + 1500);
  assert.equal(summary.overlapWon, 820);
});

test('configError: 수수료율은 0 초과 100 이하, 고정 항목과 허용 오차는 0 이상만 받는다', () => {
  assert.equal(configError(cfg), '');
  assert.equal(configError({ agreedRatePct: 100, otherFixedFee: 300, toleranceWon: 10 }), '');
  for (const agreedRatePct of [0, -1, 100.1, 1000, NaN]) assert.match(configError({ ...cfg, agreedRatePct }), /수수료율/);
  assert.match(configError({ ...cfg, otherFixedFee: -1 }), /고정 항목/);
  assert.match(configError({ ...cfg, toleranceWon: -100 }), /허용 오차/);
});

test('checkUnsettled: 수수료 칸이 비면 0원이 아니라 약정 수수료율로 기대 입금액을 계산한다', () => {
  const row = { rawIndex: 0, orderId: 'N1', date: '', orderAmount: 20000, deposit: 0 };
  const [blank] = checkUnsettled([{ ...row, commission: null }], { ...cfg, otherFixedFee: 500 });
  assert.equal(blank.expected, 17500);
  assert.match(blank.reason, /수수료 칸이 비어 약정 10%로 계산/);
  const [filled] = checkUnsettled([{ ...row, commission: 0 }], cfg);
  assert.equal(filled.expected, 20000);
  assert.doesNotMatch(filled.reason, /약정/);
});

test('checkSettlementMismatch: 취소 행은 고정 항목을 돌려줬는지와 상관없이 그 금액까지의 차이는 넘어간다', () => {
  const cancel = (deposit) => checkSettlementMismatch(
    [{ rawIndex: 0, orderId: 'C1', date: '', orderAmount: -10000, commission: -1000, deposit }],
    { ...cfg, otherFixedFee: 500 },
  );
  for (const deposit of [-8500, -9000, -9500]) assert.deepEqual(cancel(deposit), [], String(deposit));
  for (const deposit of [-8400, -9600]) assert.equal(cancel(deposit).length, 1, String(deposit));
});
