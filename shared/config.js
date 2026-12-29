// 배포 설정. 계정을 만든 뒤 이 파일만 채운다. 둘 다 브라우저에 그대로 드러나는 값이라 비밀키는 넣지 않는다.
window.SERVICE_CONFIG = {
  // Formspree 폼 ID. https://formspree.io/f/abc123 이면 'abc123'. 비어 있으면 대기자 등록을 받지 않는다.
  formspree: {
    lawcheck: '',
    jeongsan: '',
    sangjo: '',
    aedo: '',
    jasan: '',
  },
  // 법규나라 Worker 주소. 예: 'https://lawcheck-api.<계정>.workers.dev'. 비어 있으면 AI 점검 대신 규칙셋 표현만 브라우저에서 찾는다.
  lawcheckApi: '',
};
