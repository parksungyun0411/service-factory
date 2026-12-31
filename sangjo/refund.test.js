import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeRefund } from './refund.js';
import { buildNotice } from './notice.js';

const official = JSON.parse(readFileSync(new URL('./official-example.json', import.meta.url), 'utf8'));

test('정기형: 고시 별표 1의 120개 회차와 공제액·환급금·환급률이 모두 일치', () => {
  assert.equal(official.rows.length, 120);
  for (const [round, paid, management, commission, refund, rate] of official.rows) {
    const r = computeRefund({ perPayment: 30000, totalRounds: 120, currentRound: round });
    assert.deepEqual(
      [r.paidTotal, r.deductions.management, r.deductions.commission, r.expectedRefund, r.refundRate],
      [paid, management, commission, refund, rate],
      `${round}회차`,
    );
  }
});

test('정기형 고액 계약: 관리비와 모집수당이 각각 50만원을 넘지 않음', () => {
  const r = computeRefund({ perPayment: 300000, totalRounds: 120, currentRound: 120 });
  assert.equal(r.deductions.management, 500_000);
  assert.equal(r.deductions.commission, 500_000);
  assert.equal(r.expectedRefund, 35_000_000);
  assert.equal(r.refundRate, 97.2);
});

test('부정기형: 납입금액 비율로 모집수당을 공제', () => {
  // 총 400만원 중 100만원 납입: 관리비 5만원, 모집수당 40만원 × (0.75 + 0.25 × 1/4) = 32만 5천원
  const r = computeRefund({ productType: 'irregular', totalContract: 4_000_000, paidTotal: 1_000_000 });
  assert.equal(r.ok, true);
  assert.equal(r.productType, 'irregular');
  assert.equal(r.deductions.management, 50_000);
  assert.equal(r.deductions.commission, 325_000);
  assert.equal(r.expectedRefund, 625_000);
  assert.equal(r.refundRate, 62.5);
});

test('부정기형: 총계약대금보다 많이 낸 입력은 총계약대금 기준으로 계산', () => {
  const r = computeRefund({ productType: 'irregular', totalContract: 1_000_000, paidTotal: 1_200_000 });
  assert.equal(r.capped, true);
  assert.equal(r.paidTotal, 1_000_000);
});

test('만기 초과 회차: capped=true, 만기 기준 계산', () => {
  const r = computeRefund({ perPayment: 30000, totalRounds: 120, currentRound: 130 });
  assert.equal(r.capped, true);
  assert.equal(r.expectedRefund, 3_060_000);
});

test('차액: 실제 받은 금액이 계산값보다 적으면 underpaid', () => {
  const r = computeRefund({ perPayment: 30000, totalRounds: 120, currentRound: 120, actualRefund: 2_500_000 });
  assert.equal(r.shortfall, 560_000);
  assert.equal(r.underpaid, true);
});

test('차액: 실제 받은 금액이 계산값 이상이면 underpaid=false', () => {
  const r = computeRefund({ perPayment: 30000, totalRounds: 120, currentRound: 120, actualRefund: 3_060_000 });
  assert.equal(r.shortfall, 0);
  assert.equal(r.underpaid, false);
});

test('검증: 0/음수 입력은 ok:false', () => {
  const regular = computeRefund({ perPayment: 0, totalRounds: 120, currentRound: 10 });
  assert.equal(regular.ok, false);
  assert.equal(regular.errors.length, 1);
  const irregular = computeRefund({ productType: 'irregular', totalContract: '', paidTotal: -1 });
  assert.equal(irregular.ok, false);
  assert.equal(irregular.errors.length, 2);
});

test('공제 내역 합계가 헤드라인 환급금과 정확히 일치 (반올림 정합)', () => {
  const r = computeRefund({ perPayment: 10001, totalRounds: 14, currentRound: 14 });
  assert.ok(r.expectedRefund > 0);
  assert.equal(r.paidTotal - r.deductions.management - r.deductions.commission, r.expectedRefund);
});

test('음수 actualRefund 는 미입력으로 취급 (shortfall 없음)', () => {
  const r = computeRefund({ perPayment: 30000, totalRounds: 120, currentRound: 120, actualRefund: -100 });
  assert.equal(r.shortfall, undefined);
  assert.equal(r.underpaid, undefined);
  assert.equal(r.actualRefund, undefined);
});

test('내용증명 초안: 계산 내역과 차액, 유형에 맞는 고시 조항이 들어감', () => {
  const regular = buildNotice(computeRefund({
    perPayment: 30000, totalRounds: 120, currentRound: 60, actualRefund: 1_000_000,
  }));
  for (const s of ['1,800,000원', '90,000원', '315,000원', '1,395,000원', '차액은 395,000원', '제4조제1항제1호(정기형)']) {
    assert.ok(regular.includes(s), s);
  }
  const irregular = buildNotice(computeRefund({
    productType: 'irregular', totalContract: 4_000_000, paidTotal: 1_000_000, actualRefund: 0,
  }));
  assert.ok(irregular.includes('제4조제1항제2호(부정기형)'));
  assert.ok(irregular.includes('차액은 625,000원'));
});

test('정기형은 만기 12회부터 계산하고, 그보다 짧으면 부정기형을 고르라고 알린다', () => {
  const r = computeRefund({ perPayment: 30000, totalRounds: 11, currentRound: 3 });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /부정기형/);
  assert.equal(computeRefund({ perPayment: 30000, totalRounds: 12, currentRound: 3 }).ok, true);
});

test('총계약대금·낸 금액·환급금이 10억 원을 넘으면 입력을 확인하라고 알린다', () => {
  const over = [
    { perPayment: 1e21, totalRounds: 120, currentRound: 1 },
    { productType: 'irregular', totalContract: 1_000_000_001, paidTotal: 1_000_000 },
    { productType: 'irregular', totalContract: 4_000_000, paidTotal: 1e21 },
    { perPayment: 30000, totalRounds: 120, currentRound: 60, actualRefund: 1e21 },
  ];
  for (const input of over) {
    const r = computeRefund(input);
    assert.equal(r.ok, false);
    assert.match(r.errors.join(' '), /10억 원/);
  }
  assert.equal(computeRefund({ productType: 'irregular', totalContract: 1_000_000_000, paidTotal: 1_000_000 }).ok, true);
});

test('공제액과 환급률은 정수로 계산한 반올림 값과 같다', () => {
  const round = (n, d) => Number((2n * n + d) / (2n * d));
  const check = (totalContract, paidTotal) => {
    const r = computeRefund({ productType: 'irregular', totalContract, paidTotal });
    const t = BigInt(totalContract), p = BigInt(paidTotal);
    const management = Math.min(round(p, 20n), 500000);
    // 모집수당(10%, 한도 50만원) × (75% + 25% × 납입 비율)
    const commission = t < 5000000n ? round(3n * t + p, 40n) : round(375000n * t + 125000n * p, t);
    const refund = Math.max(0, paidTotal - management - commission);
    assert.deepEqual([r.deductions.management, r.deductions.commission, r.expectedRefund, r.refundRate],
      [management, commission, refund, round(BigInt(refund) * 1000n, p) / 10], `${totalContract} ${paidTotal}`);
  };
  // 소수로 곱하면 0.5원이나 0.05%에서 어긋나던 값
  for (const [total, paid] of [[329921, 75897], [2659073, 2260881], [16770000, 860000]]) check(total, paid);
  for (let total = 100001; total <= 1_000_000_000; total = Math.floor(total * 1.07) + 3) {
    for (let k = 1; k <= 200; k++) check(total, Math.ceil(total * k / 200));
  }
});

test('차액이 1원이면 반올림 차이로 보고 underpaid로 세지 않는다', () => {
  const input = { perPayment: 30000, totalRounds: 120, currentRound: 120 };
  const { expectedRefund } = computeRefund(input);
  assert.equal(computeRefund({ ...input, actualRefund: expectedRefund - 1 }).underpaid, false);
  assert.equal(computeRefund({ ...input, actualRefund: expectedRefund - 2 }).underpaid, true);
});
