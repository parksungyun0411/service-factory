// 약정 입력값이 계산할 수 있는 범위인지 본다. 문제가 없으면 빈 문자열을 돌려준다.
export function configError({ agreedRatePct, otherFixedFee, toleranceWon }) {
  if (!(agreedRatePct > 0 && agreedRatePct <= 100)) return '약정 수수료율을 0보다 크고 100 이하인 값으로 입력해 주세요.';
  if (!(otherFixedFee >= 0)) return '건당 기타 고정 항목은 0원 이상으로 입력해 주세요.';
  if (!(toleranceWon >= 0)) return '허용 오차는 0원 이상으로 입력해 주세요.';
  return '';
}

// 금액에 수수료율을 매겨 원 단위로 반올림한다. 소수끼리 곱하면 420.5원이 420.49…원이 되어
// 1원 적게 나올 수 있어, 수수료율을 정수(소수 넷째 자리까지)로 바꿔 곱하고 한 번만 나눈다.
export function commissionAt(amount, ratePct) {
  return Math.round(amount * Math.round(ratePct * 10000) / 1000000);
}

// 할인 전·후 금액이 둘 다 있으면 수수료를 어느 금액에 매겼는지 함께 알린다
function discountBasis(r, config) {
  if (r.discountBefore == null || r.discountAfter == null || r.discountBefore === r.discountAfter) return '';
  const before = commissionAt(r.discountBefore, config.agreedRatePct);
  const after = commissionAt(r.discountAfter, config.agreedRatePct);
  const fitsBefore = Math.abs(r.commission - before) <= config.toleranceWon;
  const fitsAfter = Math.abs(r.commission - after) <= config.toleranceWon;
  let verdict = '어느 쪽과도 맞지 않음';
  if (fitsBefore && fitsAfter) verdict = '어느 쪽인지 구분되지 않음';
  else if (fitsBefore) verdict = '할인 전 금액에 매긴 값과 일치';
  else if (fitsAfter) verdict = '할인 후 금액에 매긴 값과 일치';
  return ` (할인 전 기준 ${before.toLocaleString()}원, 할인 후 기준 ${after.toLocaleString()}원: ${verdict})`;
}

export function checkExcessCommission(records, config) {
  const flags = [];
  for (const r of records) {
    if (r.orderAmount == null || r.commission == null) continue;
    const expected = commissionAt(r.orderAmount, config.agreedRatePct);
    const diff = r.commission - expected;
    if (diff > config.toleranceWon) {
      flags.push({
        type: 'excess_commission',
        rawIndex: r.rawIndex,
        orderId: r.orderId,
        date: r.date,
        orderAmount: r.orderAmount,
        expected,
        actual: r.commission,
        diff,
        reason: `약정 ${config.agreedRatePct}% 기준 기대 수수료 ${expected.toLocaleString()}원보다 ${diff.toLocaleString()}원 과다 차감${discountBasis(r, config)}`,
      });
    }
  }
  return flags;
}

export function checkSettlementMismatch(records, config) {
  const flags = [];
  for (const r of records) {
    if (r.orderAmount == null || r.commission == null || r.deposit == null || r.deposit === 0) continue;
    // 취소 행은 고정 항목을 돌려주는지 알 수 없어, 그 금액까지의 차이는 넘어간다
    const cancelled = r.orderAmount < 0;
    const expected = r.orderAmount - r.commission - (cancelled ? 0 : config.otherFixedFee);
    const diff = expected - r.deposit;
    if (Math.abs(diff) > config.toleranceWon + (cancelled ? config.otherFixedFee : 0)) {
      flags.push({
        type: 'settlement_mismatch',
        orderId: r.orderId,
        date: r.date,
        orderAmount: r.orderAmount,
        expected,
        actual: r.deposit,
        diff,
        reason: `기대 실입금 ${expected.toLocaleString()}원 vs 실제 ${r.deposit.toLocaleString()}원 (차액 ${diff.toLocaleString()}원)`,
      });
    }
  }
  return flags;
}

export function checkUnsettled(records, config) {
  const flags = [];
  for (const r of records) {
    if (r.orderAmount == null || r.orderAmount <= 0) continue;
    if (r.deposit != null && r.deposit !== 0) continue;
    const commission = r.commission ?? commissionAt(r.orderAmount, config.agreedRatePct);
    const expected = r.orderAmount - commission - config.otherFixedFee;
    const actual = r.deposit ?? 0;
    flags.push({
      type: 'unsettled',
      orderId: r.orderId,
      date: r.date,
      orderAmount: r.orderAmount,
      expected,
      actual,
      diff: expected - actual,
      reason: `주문액 ${r.orderAmount.toLocaleString()}원이나 실입금이 ${r.deposit == null ? '비어 있음' : '0원'}(미정산 의심)${r.commission == null ? `. 수수료 칸이 비어 약정 ${config.agreedRatePct}%로 계산` : ''}`,
    });
  }
  return flags;
}

export function checkDuplicateDeduction(records, config) {
  const seen = new Map(); // orderId -> count of rows with commission>0
  const flags = [];
  for (const r of records) {
    if (!r.orderId || r.commission == null || r.commission <= 0) continue;
    const count = (seen.get(r.orderId) ?? 0) + 1;
    seen.set(r.orderId, count);
    if (count >= 2) {
      flags.push({
        type: 'duplicate',
        rawIndex: r.rawIndex,
        orderId: r.orderId,
        date: r.date,
        orderAmount: r.orderAmount,
        expected: 0,
        actual: r.commission,
        diff: r.commission,
        reason: `주문번호 ${r.orderId}에서 수수료 ${r.commission.toLocaleString()}원이 또 차감됨(${count}번째)`,
      });
    }
  }
  return flags;
}

export function checkUnreadable(records) {
  return records.filter((r) => r.unreadable?.length).map((r) => ({
    type: 'unreadable',
    orderId: r.orderId,
    date: r.date,
    orderAmount: r.orderAmount,
    expected: null,
    actual: null,
    diff: null,
    reason: `숫자로 읽지 못한 칸: ${r.unreadable.join(', ')}. 이 행은 대조하지 않았으니 원본에서 확인하세요`,
  }));
}

// 차감액을 음수로 적는 정산서: 주문액이 양수인 행의 수수료가 대부분 음수면 부호를 뒤집는다.
// 주문액과 수수료가 모두 음수인 취소 행은 그대로 둔다.
function flipNegativeCommission(records) {
  const charged = records.filter((r) => r.orderAmount > 0 && r.commission);
  const negative = charged.filter((r) => r.commission < 0).length;
  if (negative * 2 <= charged.length) return { records, flippedRows: 0 };
  let flippedRows = 0;
  const flipped = records.map((r) => {
    if (!r.commission || (r.orderAmount < 0 && r.commission < 0)) return r;
    flippedRows += 1;
    return { ...r, commission: -r.commission };
  });
  return { records: flipped, flippedRows };
}

// mapping 에 열이 없으면 그 열이 필요한 점검은 하지 않고 byType 을 null 로 둔다. 칸만 빈 것과는 다르다.
export function runAllChecks(records, config, mapping) {
  const { records: readable, flippedRows } = flipNegativeCommission(records.filter((r) => !r.unreadable?.length));
  const flags = [
    ...checkExcessCommission(readable, config),
    ...(mapping.deposit ? [...checkSettlementMismatch(readable, config), ...checkUnsettled(readable, config)] : []),
    ...(mapping.orderId ? checkDuplicateDeduction(readable, config) : []),
    ...checkUnreadable(records),
  ];
  const byDeposit = mapping.deposit ? 0 : null;
  const byType = { excess_commission: 0, settlement_mismatch: byDeposit, unsettled: byDeposit, duplicate: mapping.orderId ? 0 : null, unreadable: 0 };
  // 중복으로 잡힌 행은 수수료 전액을 더하므로, 그 안에 든 과다분은 다시 더하지 않는다
  const duplicateRows = new Set(flags.filter((f) => f.type === 'duplicate').map((f) => f.rawIndex));
  let totalSuspectWon = 0;
  let overlapWon = 0;
  for (const f of flags) {
    byType[f.type] += 1;
    if (f.type === 'excess_commission' && duplicateRows.has(f.rawIndex)) overlapWon += f.diff;
    else if (f.diff > 0) totalSuspectWon += f.diff;
  }
  // 주문액이나 수수료 칸이 비어 수수료를 대조하지 못한 행
  const blankRows = readable.filter((r) => r.orderAmount == null || r.commission == null).length;
  const blankIdRows = mapping.orderId ? readable.filter((r) => !r.orderId && r.commission > 0).length : 0;
  return { flags, summary: { count: flags.length - byType.unreadable, totalSuspectWon, overlapWon, byType, blankRows, blankIdRows, flippedRows } };
}
