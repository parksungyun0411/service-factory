/* global XLSX */

// CSV는 인코딩 표시(BOM)가 없는 경우가 많아 UTF-8로 먼저 풀고, 안 되면 한글 엑셀이 쓰는 CP949로 푼다.
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

export function readWorkbook(arrayBuffer) {
  if (typeof XLSX === 'undefined') throw new Error('엑셀을 읽는 스크립트(SheetJS)를 불러오지 못했습니다. 인터넷 연결을 확인하고 페이지를 새로 고쳐 주세요.');
  const bytes = new Uint8Array(arrayBuffer);
  // xlsx는 zip(PK), xls는 OLE(D0 CF)로 시작한다. 나머지는 글자 파일이다.
  const isExcel = (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf);
  // raw: CSV의 날짜와 0으로 시작하는 주문번호를 숫자로 바꾸지 않는다
  const wb = isExcel
    ? XLSX.read(arrayBuffer, { type: 'array', cellDates: true })
    : XLSX.read(decodeText(bytes), { type: 'string', raw: true });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return { headers: [], rows: [] };
  const sheet = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', UTC: true });
  const headers = rows.length ? Object.keys(rows[0]) : [];
  return { headers, rows };
}
