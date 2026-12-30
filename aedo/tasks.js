(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AEDO_TASKS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var always = function () { return true; };
  return [
    {
      id: 'report-death', title: '사망신고', severity: 'high',
      deadlineMonths: 1, deadlineLabel: '사망 사실을 안 날부터 1개월 이내',
      what: '고인의 사망을 공식 등록합니다. 이후 거의 모든 절차의 출발점입니다.',
      where: '시·구청이나 읍·면 사무소, 또는 고인 주민등록지의 동 주민센터에 방문하거나 우편으로 신고(인터넷으로는 신고할 수 없습니다)',
      documents: ['사망진단서(또는 시체검안서) 원본', '신고인 신분증(우편이면 사본)', '고인 가족관계 확인 서류'],
      source: { label: '가족관계의 등록 등에 관한 법률 제84조', url: 'https://www.law.go.kr/법령/가족관계의등록등에관한법률/제84조' },
      appliesIf: always
    },
    {
      id: 'safe-inheritance', title: '안심상속 원스톱 서비스(사망자 재산 통합조회)', severity: 'normal',
      // 행정안전부 예규 개정으로 2026-12-30부터 1년 → 2년. 이미 1년이 지난 경우의 경과 규정은 확인하지 못했다.
      deadlineMonths: 24, deadlineFromMonthEnd: true, deadlineLabel: '사망일이 속한 달의 말일부터 2년 이내 (2026년 12월 30일 신청분부터, 그 전에는 1년)',
      what: '고인의 금융·부동산·자동차·세금·연금 등 재산과 채무를 한 번에 조회 신청합니다. 빚이 있는지 확인하는 데 필요하니 상속포기 기한(3개월)이 지나기 전에 신청하세요. 사망일이 속한 달의 말일부터 이미 1년이 지났다면 신청할 수 있는지 주민센터에 먼저 확인하세요.',
      where: '주민센터 또는 정부24 안심상속 원스톱 서비스',
      documents: ['신청인 신분증', '상속인 자격 확인 서류(가족관계증명서 등)'],
      source: { label: '행정안전부 발표(2026. 12. 13.), KDI 경제교육·정보센터', url: 'https://eiec.kdi.re.kr/policy/materialView.do?num=291276&topic=L' },
      appliesIf: always
    },
    {
      id: 'renounce', title: '상속포기 / 한정승인', severity: 'high',
      deadlineMonths: 3, deadlineLabel: '상속개시를 안 날부터 3개월 이내 (놓치면 빚도 상속)',
      what: '고인의 빚이 재산보다 많을 수 있으면 상속포기 또는 한정승인을 가정법원에 신청합니다. 기한을 넘기면 원칙적으로 단순승인으로 보아 빚까지 물려받습니다. 빚이 더 많다는 사실을 중대한 과실 없이 몰랐다면 그 사실을 안 날부터 3개월 안에 한정승인을 할 수 있습니다. 기한이 남았더라도 예금을 찾아 쓰거나 부동산을 파는 등 상속재산을 처분하면 단순승인한 것으로 보아 상속포기를 못 하게 될 수 있으니(민법 제1026조), 처분하기 전에 먼저 정하세요.',
      where: '고인 주소지 관할 가정법원',
      documents: ['상속포기/한정승인 심판청구서', '가족관계증명서', '고인 기본증명서', '상속인 인감 등'],
      source: { label: '민법 제1019조', url: 'https://www.law.go.kr/법령/민법/제1019조' },
      appliesIf: always
    },
    {
      id: 'pension-survivor', title: '국민연금 유족급여 청구', severity: 'normal',
      deadlineMonths: null, deadlineLabel: '5년 이내(소멸시효) · 빠를수록 좋음',
      what: '고인이 국민연금 가입자였다면 유족연금 또는 사망일시금을 청구할 수 있습니다.',
      where: '국민연금공단 지사 또는 콜센터(1355)',
      documents: ['청구인 신분증', '가족관계증명서', '사망 사실 확인 서류', '예금계좌'],
      source: { label: '국민연금공단', url: 'https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0048M0.do?menuId=MN24001117&tab=tab2' },
      appliesIf: always
    },
    {
      id: 'inheritance-tax', title: '상속세 신고·납부', severity: 'high',
      deadlineMonths: 6, deadlineFromMonthEnd: true, deadlineLabel: '사망일이 속한 달의 말일부터 6개월 이내',
      what: '상속재산이 공제 한도를 넘으면 상속세를 신고·납부해야 합니다. 한도 이하라도 확인이 필요합니다.',
      where: '국세청 홈택스 또는 고인 주소지 관할 세무서',
      documents: ['상속재산 명세', '가족관계증명서', '재산·부채 증빙'],
      source: { label: '국세청 상속세 신고안내', url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2325&cntntsId=7719' },
      appliesIf: always
    },
    {
      id: 'health-insurance', title: '건강보험 자격 정리', severity: 'normal',
      deadlineMonths: null, deadlineLabel: '사망신고 후 확인',
      what: '사망신고로 고인 자격은 정리되지만, 피부양자였던 유족의 지역가입 전환 등을 확인해야 합니다.',
      where: '국민건강보험공단(1577-1000)',
      documents: ['신분증', '가족관계 확인 서류'],
      source: { label: '국민건강보험공단', url: 'https://www.nhis.or.kr/' },
      appliesIf: always
    },
    {
      id: 'financial-claim', title: '고인 금융재산(예금·보험금) 청구', severity: 'normal',
      deadlineMonths: null, deadlineLabel: '수시 · 보험금 청구권은 3년 시효',
      what: '빚이 재산보다 많을 수 있으면 예금을 찾거나 보험을 해지하기 전에 상속포기나 한정승인 여부부터 정하세요. 예금과 해지환급금은 상속재산이라, 받아서 쓰면 단순승인한 것으로 보아 상속포기를 못 하게 될 수 있습니다(민법 제1026조). 그다음 재산조회 결과를 바탕으로 각 금융기관에서 예금 인출·보험금 청구·계좌 정리를 진행합니다.',
      where: '해당 은행·보험사 영업점',
      documents: ['사망 사실 확인 서류', '상속인 전원 동의 서류(또는 협의서)', '신분증'],
      source: { label: '상법 제662조(보험금청구권 소멸시효)', url: 'https://www.law.go.kr/법령/상법/제662조' },
      appliesIf: always
    },
    {
      id: 'cancel-subscriptions', title: '휴대폰·구독 등 정기결제 해지', severity: 'normal',
      deadlineMonths: null, deadlineLabel: '가능한 빨리(불필요한 결제 방지)',
      what: '고인 명의 통신·OTT·멤버십 등 자동결제를 해지해 불필요한 청구를 막습니다.',
      where: '각 통신사·서비스 고객센터',
      documents: ['사망 사실 확인 서류', '가입자 관계 확인 서류'],
      source: { label: '정부24', url: 'https://www.gov.kr/' },
      appliesIf: always
    },
    {
      id: 'car-transfer', title: '자동차 이전·말소 등록', severity: 'high',
      deadlineMonths: 6, deadlineFromMonthEnd: true, deadlineLabel: '사망일이 속한 달의 말일부터 6개월 이내',
      what: '고인 명의 차량을 상속인 명의로 이전하거나 말소 등록합니다. 정당한 사유 없이 이전등록을 신청하지 않으면 처벌받을 수 있습니다(자동차관리법 제80조).',
      where: '차량등록사업소 또는 시·군·구청 차량등록 부서',
      documents: ['자동차등록증', '상속 사실 증명 서류', '신분증', '책임보험 가입 증빙'],
      source: { label: '자동차등록령 제26조', url: 'https://www.law.go.kr/법령/자동차등록령/제26조' },
      appliesIf: function (s) { return s.hasCar; }
    },
    {
      id: 'business-close', title: '사업자 폐업·승계 신고', severity: 'normal',
      deadlineMonths: null, deadlineLabel: '지체 없이(부가세 등 후속 신고 포함)',
      what: '고인이 사업자였다면 폐업신고 또는 승계 절차와 관련 세무 신고를 진행합니다.',
      where: '국세청 홈택스 또는 관할 세무서',
      documents: ['사업자등록증', '폐업신고서', '상속 사실 증명 서류'],
      source: { label: '국세청 홈택스', url: 'https://www.hometax.go.kr/' },
      appliesIf: function (s) { return s.isBusiness; }
    },
    {
      id: 'property-registration', title: '부동산 상속등기 · 취득세', severity: 'normal',
      deadlineMonths: 6, deadlineFromMonthEnd: true, deadlineLabel: '취득세는 상속개시일이 속한 달 말일부터 6개월 이내 · 상속등기 권장',
      what: '고인 명의 부동산을 상속인 명의로 등기하고 취득세를 신고·납부합니다.',
      where: '관할 등기소(등기) · 시·군·구청 세무부서(취득세)',
      documents: ['상속재산 분할협의서', '가족관계증명서', '부동산 등기부등본', '신분증'],
      source: { label: '지방세법 제20조', url: 'https://www.law.go.kr/법령/지방세법/제20조' },
      appliesIf: function (s) { return s.housing === 'own'; }
    }
  ];
});
