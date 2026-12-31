export function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value == null) return null;
  const cleaned = String(value).replace(/[₩,\s]/g, '').replace(/원$/, '');
  if (cleaned === '' || cleaned === '-') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

// 앞에 적은 이름부터 맞춰 본다. 더 구체적인 이름을 앞에 둔다
const FIELD_KEYWORDS = {
  orderId: ['주문번호', '주문no', '주문아이디', 'orderid', 'order_id', 'orderno', 'order_no', 'ordernum', 'order_num'],
  date: ['결제일', '주문일', '거래일', '일자', '날짜', 'date'],
  orderAmount: ['주문금액', '주문액', '결제금액', '판매금액', '매출'],
  commission: ['중개수수료', '수수료', '차감', 'commission', 'fee'],
  deposit: ['실입금', '정산금액', '입금액', '입금금액', '지급액', '지급금액', '정산액'],
  discountBefore: ['할인전', '할인 전'],
  discountAfter: ['할인후', '할인 후'],
};

function normalizeHeader(h) {
  return String(h).toLowerCase().replace(/\s/g, '');
}

export function autoDetectColumns(headers) {
  // '수수료율(%)' 같은 비율 열은 금액이 아니므로 고르지 않는다. '중개수수료(6.8%)'처럼 비율을 덧붙인 금액 열은 고른다
  const norm = headers.map((h) => ({ raw: h, key: normalizeHeader(h) })).filter((h) => !/율|%/.test(h.key.replace(/\d%/g, '')));
  const mapping = {};
  for (const [field, keywords] of Object.entries(FIELD_KEYWORDS)) {
    const hits = keywords.map((kw) => norm.find((h) => h.key.includes(normalizeHeader(kw))));
    mapping[field] = hits.find(Boolean)?.raw ?? null;
  }
  return mapping;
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
