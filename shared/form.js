// 공유 대기자 폼 핸들러: Formspree AJAX 제출
// 폼 ID는 shared/config.js 에서 <form data-service="..."> 이름으로 찾는다
document.querySelectorAll('form.cta-form').forEach((form) => {
  const formId = window.SERVICE_CONFIG.formspree[form.dataset.service];
  const success = form.parentElement.querySelector('.success');
  const btn = form.querySelector('button');
  const label = btn.textContent;
  // 폼이 연결되지 않았으면 이메일을 적기 전에 알린다
  if (!formId) {
    form.querySelector('input').disabled = true;
    btn.disabled = true;
    success.textContent = '지금은 대기자 등록을 받지 않습니다.';
    return;
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    btn.disabled = true;
    btn.textContent = '등록 중…';
    try {
      const res = await fetch(`https://formspree.io/f/${formId}`, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        form.style.display = 'none';
        success.textContent = '등록 완료! 출시되면 가장 먼저 알려 드릴게요.';
        success.focus();
      } else {
        throw new Error('fail');
      }
    } catch {
      btn.disabled = false;
      btn.textContent = label;
      success.textContent = '잠시 후 다시 시도해 주세요.';
      // 단추를 막는 동안 사라진 초점을 되돌린다
      if (document.activeElement === document.body) btn.focus();
    }
  });
});
