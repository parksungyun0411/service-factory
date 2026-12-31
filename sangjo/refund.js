// 공정위 「선불식 할부계약의 해제에 따른 해약환급금 산정기준 고시」(제2023-14호) 제4조제1항 산식.
//   해약환급금 = 납입금 누계 − 관리비 누계 − 모집수당 공제액 (음수면 0)
//   관리비 누계 = 납입금 누계의 5%, 합계 한도 50만 원
//   모집수당 = 총계약대금의 10%, 한도 50만 원
//   모집수당 공제액 = 모집수당 × 0.75 + 모집수당 × 0.25 × 납입 비율
//   납입 비율: 정기형은 기 납입 월수/총 납입기간 월수, 부정기형은 기 납입 선수금액/총계약대금
// 고시의 비율은 사업자가 뗄 수 있는 최대치이므로, 결과는 고시 기준으로 받아야 할 최소 금액이다.

const ADMIN_CAP = 500000;
const COMMISSION_CAP = 500000;
const REGULAR_MIN_ROUNDS = 12; // 정기형은 1년 이상 매월 같은 금액을 내는 계약
const MAX_WON = 1_000_000_000; // 0을 더 붙인 입력을 거르려고 정한 상한. 고시에 있는 값은 아니다

// 입력을 두 유형이 함께 쓰는 { totalContract, paidTotal } 로 바꾼다.
// 정기형은 매월 같은 금액을 내므로 납입 월수 비율과 납입금 비율이 같다.
function readContract(input) {
  const errors = [];
  if (input.productType === 'irregular') {
    const totalContract = Number(input.totalContract);
    const paid = Number(input.paidTotal);
    if (!(totalContract > 0)) errors.push('총계약대금은 0보다 커야 합니다.');
    if (!(paid > 0)) errors.push('지금까지 낸 금액은 0보다 커야 합니다.');
    return { errors, totalContract, paid };
  }
  const perPayment = Number(input.perPayment);
  const totalRounds = Number(input.totalRounds);
  const currentRound = Number(input.currentRound);
  if (!(perPayment > 0)) errors.push('1회 납입금은 0보다 커야 합니다.');
  if (!(totalRounds > 0)) errors.push('만기 납입 횟수는 0보다 커야 합니다.');
  else if (totalRounds < REGULAR_MIN_ROUNDS) errors.push('만기 납입 횟수가 12회보다 적으면 정기형이 아닙니다. 상품 유형에서 부정기형을 골라 주세요.');
  if (!(currentRound > 0)) errors.push('현재 납입 회차는 0보다 커야 합니다.');
  return { errors, totalContract: perPayment * totalRounds, paid: perPayment * currentRound };
}

export function computeRefund(input) {
  const { errors, totalContract, paid } = readContract(input);
  if (Math.max(totalContract, paid) > MAX_WON || Number(input.actualRefund) > MAX_WON) {
    errors.push('10억 원을 넘는 금액은 계산하지 않습니다. 입력한 금액을 확인해 주세요.');
  }
  if (errors.length) return { ok: false, errors };

  const capped = paid > totalContract;
  const paidTotal = Math.min(paid, totalContract);

  // 소수를 곱하면 0.5원 자리에서 1원이 어긋날 수 있어, 정수끼리 곱하고 한 번만 나눈다
  const management = Math.round(Math.min(paidTotal / 20, ADMIN_CAP)); // 5%
  const commissionBase = Math.min(totalContract, COMMISSION_CAP * 10); // 10%가 한도에 닿는 총계약대금까지
  // 10% × (75% + 25% × 납입 비율)
  const commission = Math.round(commissionBase * (3 * totalContract + paidTotal) / (40 * totalContract));
  const expectedRefund = Math.max(0, paidTotal - management - commission);

  const result = {
    ok: true,
    productType: input.productType === 'irregular' ? 'irregular' : 'regular',
    capped,
    totalContract,
    paidTotal,
    deductions: {
      management,
      commission,
    },
    expectedRefund,
    refundRate: Math.round(expectedRefund * 1000 / paidTotal) / 10,
  };

  const hasActual = input.actualRefund !== undefined
    && input.actualRefund !== null
    && input.actualRefund !== ''
    && !Number.isNaN(Number(input.actualRefund))
    && Number(input.actualRefund) >= 0;
  if (hasActual) {
    const actual = Number(input.actualRefund);
    result.actualRefund = actual;
    result.shortfall = result.expectedRefund - actual;
    result.underpaid = result.shortfall > 1; // 1원은 공제액을 절사했는지 반올림했는지에 따른 차이로 본다
  }
  return result;
}
