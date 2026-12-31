import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkExcessCommission, checkUnsettled, commissionAt } from '../rules.js';

test('commissionAt: 수수료율 0.01~20%, 금액 1~200,000원 전체가 정수로 계산한 반올림 값과 같다', () => {
  let count = 0;
  for (let rate = 1; rate <= 2000; rate++) { // 0.01% 단위
    const pct = rate / 100;
    for (let amount = 1; amount <= 200000; amount++) {
      const product = amount * rate, rest = product % 10000;
      const expected = (product - rest) / 10000 + (rest >= 5000 ? 1 : 0);
      if (commissionAt(amount, pct) !== expected) assert.fail(`${amount}원 × ${pct}%: ${commissionAt(amount, pct)} (기준 ${expected})`);
      count++;
    }
  }
  assert.equal(count, 400000000);
});

test('commissionAt: 소수 넷째 자리 수수료율과 큰 금액도 정수 계산과 같다', () => {
  for (const [pct, scaled] of [[7.48, 74800], [2.9535, 29535], [10.7811, 107811]]) {
    for (let amount = 1; amount < 1_000_000_000; amount = amount * 3 + 7) {
      const product = BigInt(amount) * BigInt(scaled);
      assert.equal(commissionAt(amount, pct), Number((product + 500000n) / 1000000n), `${amount}원 × ${pct}%`);
    }
  }
});

test('반올림한 수수료가 420.5원 → 421원이면 허용 오차가 0원이어도 과다 수수료가 아니다', () => {
  const cfg = { agreedRatePct: 2.9, otherFixedFee: 0, toleranceWon: 0 };
  const row = { rawIndex: 0, orderId: 'A1', date: '', orderAmount: 14500, deposit: 0 };
  assert.deepEqual(checkExcessCommission([{ ...row, commission: 421 }], cfg), []);
  assert.equal(checkUnsettled([{ ...row, commission: null }], cfg)[0].expected, 14500 - 421);
});

test('절사·반올림·올림 차이는 화면의 기본 허용 오차 1원 안에 들어오고, 2원 차이는 표시한다', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const toleranceWon = Number(html.match(/<input id="cfg-tol"[^>]*value="(\d+)"/)[1]);
  assert.equal(toleranceWon, 1);
  for (const agreedRatePct of [2.9, 6.8, 7.48, 9.8]) for (let orderAmount = 5000; orderAmount <= 60000; orderAmount += 10) {
    const exact = orderAmount * agreedRatePct / 100;
    const flags = (commission) => checkExcessCommission([{ rawIndex: 0, orderId: '', date: '', orderAmount, commission }], { agreedRatePct, otherFixedFee: 0, toleranceWon });
    for (const commission of [Math.floor(exact), Math.round(exact), Math.ceil(exact)]) assert.deepEqual(flags(commission), [], `${orderAmount} ${agreedRatePct}`);
    assert.equal(flags(commissionAt(orderAmount, agreedRatePct) + 2).length, 1);
  }
});
