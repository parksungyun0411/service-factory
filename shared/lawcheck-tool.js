// 법규나라 점검 도구: 프론트 핸들러
(function () {
  const form = document.querySelector('#lawcheck-form');
  if (!form) return;
  const api = window.SERVICE_CONFIG.lawcheckApi;
  const rules = window.LAWCHECK_RULES || [];
  const input = form.querySelector('textarea');
  const btn = form.querySelector('button');
  const result = document.querySelector('#lawcheck-result');
  if (!input || !btn || !result) return;

  const esc = (s) => s.replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function show(html) { result.innerHTML = html; }

  function renderResult(data) {
    const disclaimer = `<p class="lc-disclaimer">${esc(data.disclaimer || '법률 자문이 아닌 위험 점검 보조 도구입니다.')}</p>`;
    if (!data.findings || data.findings.length === 0) {
      show(`<div class="lc-empty">규칙에 걸린 표현이 없습니다. 안전하다는 뜻은 아닙니다.</div>${disclaimer}`);
      return;
    }
    const cards = data.findings.map((f) => `
      <div class="lc-card lc-${f.severity === 'red' ? 'red' : 'yellow'}">
        <div class="lc-excerpt">${f.severity === 'red' ? '위험' : '주의'} · "${esc(f.excerpt)}"</div>
        <div class="lc-basis">${esc(f.basis)} · ${esc(f.category)}</div>
        <div class="lc-why">${esc(f.explanation)}</div>
        ${f.suggestion ? `<div class="lc-suggest">대안: ${esc(f.suggestion)}</div>` : ''}
      </div>`).join('');
    show(cards + disclaimer);
  }

  // 점검 서버가 연결되지 않았으면 규칙셋의 표현이 들어 있는지만 브라우저에서 찾는다
  const localNote = `지금은 AI 점검 서버가 연결돼 있지 않아, 규칙 ${rules.length}개의 표현이 글자 그대로 들어 있는지만 이 브라우저 안에서 찾습니다. 비슷하게 바꿔 쓴 표현이나 앞뒤 맥락은 보지 못하고 대안도 제안하지 않습니다.`;
  const squeeze = (s) => s.replace(/\s/g, '');
  function findPhrases(text) {
    const found = (r) => squeeze(r.except ? text.replace(r.except, ' ') : text).includes(squeeze(r.phrase));
    return rules.filter(found).map((r) => ({
      excerpt: r.phrase, severity: 'yellow', basis: r.basis, category: r.category, explanation: r.why,
    }));
  }
  if (!api && rules.length === 0) {
    input.disabled = true;
    btn.disabled = true;
    show('점검 규칙을 불러오지 못해 지금은 점검할 수 없습니다.');
    return;
  }
  if (!api) show(esc(localNote));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = (input.value || '').trim();
    if (!text) { show('카피를 붙여넣어 주세요.'); return; }
    if (text.length > 4000) { show('한 번에 4000자까지 점검할 수 있어요.'); return; }
    if (!api) {
      renderResult({ findings: findPhrases(text), disclaimer: `${localNote} 법률 자문이 아닌 위험 점검 보조 도구입니다.` });
      return;
    }
    btn.disabled = true; btn.textContent = '점검 중…';
    show('<div class="lc-loading">점검 중…</div>');
    try {
      const res = await fetch(`${api}/check`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (res.status === 429) {
        // 하루 횟수는 UTC 날짜 기준이라 한국 시간 오전 9시에 초기화된다
        const body = await res.json().catch(() => ({}));
        show(body.error === 'global_limited'
          ? '오늘 준비된 무료 점검이 모두 소진됐어요. 매일 오전 9시에 다시 열립니다.'
          : '오늘 무료 점검을 다 쓰셨어요. 출시되면 가장 먼저 알려드릴게요. 아래에서 대기자 등록을 해주세요.');
        return;
      }
      if (!res.ok) { show('잠시 후 다시 시도해 주세요.'); return; }
      renderResult(await res.json());
    } catch {
      show('네트워크 오류입니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      btn.disabled = false; btn.textContent = '점검하기';
      // 단추를 막는 동안 사라진 초점을 되돌린다
      if (document.activeElement === document.body) btn.focus();
    }
  });
})();
