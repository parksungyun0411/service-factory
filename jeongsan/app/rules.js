// 할인 전·후 금액이 둘 다 있으면 수수료를 어느 금액에 매겼는지 함께 알린다
function discountBasis(r, config) {
  if (r.discountBefore == null || r.discountAfter == null || r.discountBefore === r.discountAfter) return '';
  const before = Math.round(r.discountBefore * config.agreedRatePct / 100);
  const after = Math.round(r.discountAfter * config.agreedRatePct / 100);
  const fitsBefore = Math.abs(r.commission - before) <= config.toleranceWon;
  const fitsAfter = Math.abs(r.commission - after) <= config.toleranceWon;
  let verdict = '어느 쪽과도 맞지 않음';
  if (fitsBefore && fitsAfter) verdict = '어느 쪽인지 구분되지 않음';
  else if (fitsBefore) verdict = '할인 전 금액에 매긴 값과 일치';
  else if (fitsAfter) verdict = '할인 후 금액에 매긴 값과 일치';
  return ` (할인 전 기준 ${before.toLocaleString()}원, 할인 후 기준 ${after.toLocaleString()}원: ${verdict})`;
}

export function checkExcessCommission(records, config) {
  const rate = config.agreedRatePct / 100;
  const flags = [];
  for (const r of records) {
    if (r.orderAmount == null || r.commission == null) continue;
    const expected = Math.round(r.orderAmount * rate);
    const diff = r.commission - expected;
    if (diff > config.toleranceWon) {
      flags.push({
        type: 'excess_commission',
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
    const expected = r.orderAmount - r.commission - config.otherFixedFee;
    const diff = expected - r.deposit;
    if (Math.abs(diff) > config.toleranceWon) {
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
    const commission = r.commission ?? 0;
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
      reason: `주문액 ${r.orderAmount.toLocaleString()}원이나 실입금이 ${r.deposit == null ? '비어 있음' : '0원'} — 미정산 의심`,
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
        orderId: r.orderId,
        date: r.date,
        orderAmount: r.orderAmount,
        expected: 0,
        actual: r.commission,
        diff: r.commission,
        reason: `주문번호 ${r.orderId} 에 수수료 ${r.commission.toLocaleString()}원이 ${count}번째 중복 차감`,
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

export function runAllChecks(records, config) {
  const readable = records.filter((r) => !r.unreadable?.length);
  const flags = [
    ...checkExcessCommission(readable, config),
    ...checkSettlementMismatch(readable, config),
    ...checkUnsettled(readable, config),
    ...checkDuplicateDeduction(readable, config),
    ...checkUnreadable(records),
  ];
  const byType = { excess_commission: 0, settlement_mismatch: 0, unsettled: 0, duplicate: 0, unreadable: 0 };
  let totalSuspectWon = 0;
  for (const f of flags) {
    byType[f.type] += 1;
    if (f.diff > 0) totalSuspectWon += f.diff;
  }
  // 주문액이나 수수료 칸이 비어 수수료를 대조하지 못한 행
  const blankRows = readable.filter((r) => r.orderAmount == null || r.commission == null).length;
  return { flags, summary: { count: flags.length - byType.unreadable, totalSuspectWon, byType, blankRows } };
}
