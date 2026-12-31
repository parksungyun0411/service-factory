export function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value == null) return null;
  const cleaned = String(value).replace(/[₩,\s]/g, '').replace(/원$/, '');
  if (cleaned === '' || cleaned === '-') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

// 이름이 같은 열이 여럿이면 앞에 적은 이름을 고른다. 더 구체적인 이름을 앞에 둔다
const FIELD_KEYWORDS = {
  orderId: ['주문번호', '주문no', '주문아이디', 'orderid', 'order_id', 'orderno', 'order_no', 'ordernum', 'order_num'],
  date: ['결제일', '주문일', '거래일', '일자', '날짜', 'date'],
  orderAmount: ['주문금액', '주문액', '결제금액', '판매금액', '매출'],
  commission: ['중개수수료', '수수료', '차감', 'commission', 'fee'],
  deposit: ['실입금액', '실입금', '정산금액', '입금액', '입금금액', '지급액', '지급금액', '정산액'],
  discountBefore: ['할인전'],
  discountAfter: ['할인후'],
};

// 이름을 견줄 때 대소문자, 띄어쓰기, 단위 '(원)', 덧붙인 비율 '(6.8%)', SheetJS가 같은 이름에 붙이는 '_1'은 빼고 본다
function normalizeHeader(h) {
  return String(h).toLowerCase().replace(/\s|\(원\)|\(?\d+(?:\.\d+)?%\)?|_\d+$/g, '');
}

// 항목마다 이름이 같은 열을 찾고, 없으면 이름에 키워드가 든 열을 모두 돌려준다
export function columnCandidates(headers) {
  // '수수료율(%)' 같은 비율 열은 금액이 아니므로 뺀다
  const norm = headers.map((h) => ({ raw: h, key: normalizeHeader(h) })).filter((h) => !/율|%/.test(h.key));
  return Object.fromEntries(Object.entries(FIELD_KEYWORDS).map(([field, keywords]) => {
    const names = keywords.map(normalizeHeader);
    const same = names.map((name) => norm.filter((h) => h.key === name)).find((hits) => hits.length);
    return [field, (same ?? norm.filter((h) => names.some((name) => h.key.includes(name)))).map((h) => h.raw)];
  }));
}

// 후보가 하나일 때만 고른다. 둘 이상이면 어느 열인지 알 수 없으니 사용자가 고르게 비워 둔다
export function autoDetectColumns(headers) {
  return Object.fromEntries(Object.entries(columnCandidates(headers)).map(([field, hits]) => [field, hits.length === 1 ? hits[0] : null]));
}

const NUMERIC_FIELDS = ['orderAmount', 'commission', 'deposit', 'discountBefore', 'discountAfter'];
const TEXT_FIELDS = ['orderId', 'date'];

// 비어 있지 않은데 숫자로 읽지 못한 칸은 unreadable에 모아 두고 '확인 필요'로 알린다
export function normalizeRows(rawRows, mapping) {
  return rawRows.map((row, rawIndex) => {
    const rec = { rawIndex, unreadable: [] };
    for (const field of TEXT_FIELDS) {
      const col = mapping[field];
      const value = col != null ? row[col] : null;
      rec[field] = value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim();
    }
    for (const field of NUMERIC_FIELDS) {
      const col = mapping[field];
      rec[field] = col != null ? parseNumber(row[col]) : null;
      const text = col != null ? String(row[col] ?? '').trim() : '';
      if (rec[field] == null && text !== '' && text !== '-') rec.unreadable.push(`${col} "${text}"`);
    }
    return rec;
  });
}
