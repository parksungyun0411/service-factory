export const TYPE_LABELS = {
  excess_commission: '과다 수수료',
  settlement_mismatch: '정산액 불일치',
  unsettled: '미정산',
  duplicate: '중복 차감',
  unreadable: '확인 필요',
};

export const formatWon = (n) => (n == null ? '' : Number(n).toLocaleString());

// 정산서에 적힌 날짜 중 가장 이른 날과 늦은 날. 날짜를 읽지 못하면 빈 문자열.
export function settlementPeriod(records) {
  const dates = records
    .flatMap((r) => [...String(r.date ?? '').matchAll(/(\d{4})(?:(\d{2})(\d{2})|\D{1,2}(\d{1,2})\D{1,2}(\d{1,2}))/g)])
    .map(([, y, m2, d2, m = m2, d = d2]) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`)
    .sort();
  return dates.length ? `${dates[0]} ~ ${dates.at(-1)}` : '';
}

export function uncheckedNote(summary) {
  const notes = [];
  if (summary.byType.unsettled === null) notes.push('실입금액 열을 고르지 않아 미정산과 정산액 불일치는 점검하지 않음');
  if (summary.byType.duplicate === null) notes.push('주문번호 열을 고르지 않아 중복 차감은 점검하지 않음');
  if (summary.byType.unreadable) notes.push(`숫자로 읽지 못해 확인이 필요한 행 ${formatWon(summary.byType.unreadable)}개`);
  if (summary.blankRows) notes.push(`주문액이나 수수료가 비어 수수료를 대조하지 못한 행 ${formatWon(summary.blankRows)}개`);
  if (summary.blankIdRows) notes.push(`주문번호가 비어 중복 차감을 확인하지 못한 행 ${formatWon(summary.blankIdRows)}개`);
  if (summary.flippedRows) notes.push(`수수료가 음수로 적혀 있어 부호를 바꿔 계산한 행 ${formatWon(summary.flippedRows)}개`);
  if (summary.overlapWon) notes.push(`중복 차감 금액에 이미 들어 있어 총액에서 뺀 과다 수수료 ${formatWon(summary.overlapWon)}원`);
  return notes.join(' · ');
}

// 정산서에서 온 글자가 엑셀에서 수식으로 실행되지 않게 앞에 작은따옴표를 붙인다. 숫자는 음수여도 그대로 둔다.
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(flags) {
  const header = ['유형', '주문번호', '날짜', '주문액', '기대값', '실제값', '차액', '사유'];
  const rows = flags.map((f) => [
    TYPE_LABELS[f.type] ?? f.type, f.orderId, f.date,
    f.orderAmount, f.expected, f.actual, f.diff, f.reason,
  ].map(csvCell).join(','));
  return [header.join(','), ...rows].join('\n') + '\n';
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

export function renderReportHTML(result, meta) {
  const { summary, flags } = result;
  const rows = flags.map((f) => `<tr>
    <td>${esc(TYPE_LABELS[f.type] ?? f.type)}</td>
    <td>${esc(f.orderId)}</td><td>${esc(f.date)}</td>
    <td style="text-align:right">${formatWon(f.orderAmount)}</td>
    <td style="text-align:right">${formatWon(f.expected)}</td>
    <td style="text-align:right">${formatWon(f.actual)}</td>
    <td style="text-align:right">${formatWon(f.diff)}</td>
    <td>${esc(f.reason)}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8" />
    <title>정산 점검 리포트</title>
    <style>body{font-family:sans-serif;padding:24px;color:#111}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}th,td{border:1px solid #ccc;padding:6px 8px}.big{font-size:22px;font-weight:800}</style>
    </head><body>
    <h1>정산 점검 리포트</h1>
    <p>파일: ${esc(meta.fileName)}${meta.period ? ` · 기간: ${esc(meta.period)}` : ''} · 생성: ${esc(meta.generatedAt)}</p>
    <p class="big">총 의심 금액 ${formatWon(summary.totalSuspectWon)}원 · ${formatWon(summary.count)}건</p>
    <p>${uncheckedNote(summary)}</p>
    <table><thead><tr><th>유형</th><th>주문번호</th><th>날짜</th><th>주문액</th><th>기대값</th><th>실제값</th><th>차액</th><th>사유</th></tr></thead><tbody>${rows}</tbody></table>
    <p style="margin-top:20px;color:#666;font-size:12px">본 문서는 자동 계산으로 만든 사실관계 정리 자료입니다. 법률 검토를 받지 않았고, 법률 자문이 아니며 법률 대리를 하지 않습니다. 제출 여부와 책임은 이용자에게 있습니다.</p>
    </body></html>`;
}
