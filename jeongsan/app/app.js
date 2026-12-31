import { readWorkbook } from './parse.js';
import { autoDetectColumns, columnCandidates, normalizeRows } from './mapping.js';
import { configError, runAllChecks } from './rules.js';
import { toCSV, renderReportHTML, settlementPeriod, uncheckedNote, formatWon, TYPE_LABELS } from './report.js';

const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const FIELDS = [
  { key: 'orderId', label: '주문번호', required: false },
  { key: 'date', label: '날짜', required: false },
  { key: 'orderAmount', label: '주문액', required: true },
  { key: 'commission', label: '차감 수수료', required: true },
  { key: 'deposit', label: '실입금액', required: false },
  { key: 'discountBefore', label: '할인 전 금액(선택)', required: false },
  { key: 'discountAfter', label: '할인 후 금액(선택)', required: false },
];

const state = { headers: [], rows: [], mapping: {}, lastResult: null, period: '', fileName: '' };

const $ = (id) => document.getElementById(id);
function show(step) { $(`step-${step}`).hidden = false; }
function setMsg(id, text, isError) { const el = $(id); el.textContent = text; el.classList.toggle('error', !!isError); }
// 파일이나 입력이 바뀌면 앞의 결과는 맞지 않으므로 치운다
function clearResult() { state.lastResult = null; $('step-result').hidden = true; }

// --- 업로드 ---
const drop = $('drop');
const fileInput = $('file-input');
['dragover', 'dragleave', 'drop'].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.toggle('drag', ev === 'dragover'); }));
drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) handleFile(f); });
fileInput.addEventListener('change', () => {
  const f = fileInput.files[0];
  fileInput.value = ''; // 비워 두어야 고쳐서 저장한 같은 이름의 파일을 다시 고를 수 있다
  if (f) handleFile(f);
});

let latestFile = null;
async function handleFile(file) {
  latestFile = file;
  clearResult();
  $('step-mapping').hidden = true;
  $('step-config').hidden = true;
  try {
    const buf = await file.arrayBuffer();
    if (file !== latestFile) return; // 읽는 동안 다른 파일을 골랐다
    const { headers, rows } = readWorkbook(buf);
    if (!rows.length) { setMsg('upload-msg', '빈 파일이거나 읽을 행이 없습니다.', true); return; }
    state.fileName = file.name;
    state.headers = headers;
    state.rows = rows;
    setMsg('upload-msg', `${rows.length}행 / ${headers.length}열을 읽었습니다.`, false);
    state.mapping = autoDetectColumns(headers);
    renderMapping();
    show('mapping'); show('config');
    validateMapping();
  } catch (err) {
    if (file !== latestFile) return;
    // SheetJS의 오류는 영어라서 무엇을 확인할지로 바꿔 알린다
    setMsg('upload-msg', `파일을 읽지 못했습니다. ${/[가-힣]/.test(err.message) ? err.message : '엑셀(.xlsx, .xls)이나 CSV 파일이 맞는지, 암호가 걸려 있지 않은지 확인해 주세요.'}`, true);
  }
}

// --- 매핑 ---
function renderMapping() {
  const container = $('mapping-fields');
  container.innerHTML = '';
  for (const field of FIELDS) {
    const label = document.createElement('label');
    label.textContent = `${field.label}${field.required ? ' *' : ''}: `;
    const select = document.createElement('select');
    select.dataset.field = field.key;
    select.appendChild(new Option('(없음)', ''));
    for (const h of state.headers) {
      const opt = new Option(h, h);
      if (state.mapping[field.key] === h) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => { state.mapping[field.key] = select.value || null; clearResult(); validateMapping(); });
    label.appendChild(select);
    container.appendChild(label);
  }
}

function validateMapping() {
  const candidates = columnCandidates(state.headers);
  const unsure = FIELDS.filter((f) => !state.mapping[f.key] && candidates[f.key].length > 1)
    .map((f) => `${f.label}: ${candidates[f.key].join(', ')}`);
  setMsg('mapping-msg', unsure.length ? `비슷한 열이 여러 개라 고르지 않았습니다. 직접 골라 주세요. ${unsure.join(' / ')}` : '', false);
  const missing = FIELDS.filter((f) => f.required && !state.mapping[f.key]).map((f) => f.label);
  const ok = missing.length === 0;
  $('run-btn').disabled = !ok;
  setMsg('config-msg', ok ? '' : `꼭 골라야 하는 열: ${missing.join(', ')}`, !ok);
  return ok;
}

// --- 분석 ---
$('step-config').addEventListener('input', clearResult);
$('run-btn').addEventListener('click', () => {
  if (!validateMapping()) return;
  // 숫자가 아닌 글자를 넣으면 value가 빈 글자로 오므로, 비워 둔 칸(화면의 기본값)과 구분한다
  const num = (id) => ($(id).validity.badInput ? NaN : Number($(id).value || $(id).defaultValue));
  const config = { agreedRatePct: num('cfg-rate'), otherFixedFee: num('cfg-fixed'), toleranceWon: num('cfg-tol') };
  const error = configError(config);
  if (error) { setMsg('config-msg', error, true); return; }
  const records = normalizeRows(state.rows, state.mapping);
  const result = runAllChecks(records, config, state.mapping);
  state.lastResult = result;
  state.period = settlementPeriod(records) || (state.mapping.date ? '날짜를 읽지 못해 적지 않음' : '');
  renderResult(result);
  show('result');
  $('step-result').scrollIntoView({ behavior: 'smooth' });
  $('result-title').focus({ preventScroll: true });
});

function renderResult(result) {
  const { summary, flags } = result;
  const count = (type) => summary.byType[type] ?? '점검 안 함';
  $('summary').innerHTML = `<p><span class="summary-num">${summary.totalSuspectWon.toLocaleString()}원</span> · 의심 ${summary.count}건</p>
    <p class="msg">과다 수수료 ${count('excess_commission')} · 정산액 불일치 ${count('settlement_mismatch')} · 미정산 ${count('unsettled')} · 중복 차감 ${count('duplicate')}</p>
    <p class="msg">${uncheckedNote(summary)}</p>`;
  if (!flags.length) { $('result-table').innerHTML = '<p class="msg">의심 건이 없습니다.</p>'; return; }
  const body = flags.map((f) => `<tr><td>${escHtml(TYPE_LABELS[f.type])}</td><td>${escHtml(f.orderId)}</td><td>${escHtml(f.date)}</td>
    <td>${formatWon(f.orderAmount)}</td><td>${formatWon(f.expected)}</td>
    <td>${formatWon(f.actual)}</td><td>${formatWon(f.diff)}</td><td>${escHtml(f.reason)}</td></tr>`).join('');
  $('result-table').innerHTML = `<table class="flags"><thead><tr><th>유형</th><th>주문번호</th><th>날짜</th><th>주문액</th><th>기대값</th><th>실제값</th><th>차액</th><th>사유</th></tr></thead><tbody>${body}</tbody></table>`;
}

// --- 출력 ---
$('print-btn').addEventListener('click', () => {
  if (!state.lastResult) return;
  const html = renderReportHTML(state.lastResult, { fileName: state.fileName, period: state.period, generatedAt: new Date().toLocaleDateString('ko-KR') });
  const w = window.open('', '_blank');
  if (!w) { alert('팝업이 차단되었습니다. 팝업을 허용해 주세요.'); return; }
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
});

$('csv-btn').addEventListener('click', () => {
  if (!state.lastResult) return;
  const csv = '﻿' + toCSV(state.lastResult.flags); // BOM for Excel 한글
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = '정산_의심건.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
