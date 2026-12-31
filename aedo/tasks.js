(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AEDO_TASKS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var always = function () { return true; };
  // 대법원 2013다73520: 상속포기를 신고했어도 수리 심판이 고지되기 전에 상속재산을 처분하면 단순승인으로 본다.
  // 포기한 뒤에 상속재산을 숨기거나 부정하게 써도 마찬가지다(민법 제1026조 제3호).
  function caution(dont) {
    return '상속포기나 한정승인을 할 생각이면 가정법원의 수리 심판을 고지받기 전에는 ' + dont +
      ' 신고만 한 상태에서 처분해도 단순승인한 것으로 보아 빚까지 물려받을 수 있습니다(민법 제1026조, 대법원 2013다73520 판결).' +
      ' 상속을 포기했다면 심판을 받은 뒤에도 손대지 마세요. 판단이 어려우면 가정법원이나 법률 전문가에게 확인하세요.';
  }
  return [
    {
      id: 'report-death', title: '사망신고', severity: 'high',
      deadlineMonths: 1, deadlineStart: 'sameDay', deadlineFromKnowing: true, deadlineLabel: '사망 사실을 안 날부터 1개월 이내 (안 날을 첫날로 셈)',
      what: '고인의 사망을 공식 등록합니다. 이후 거의 모든 절차의 출발점입니다. 신고기간은 신고할 일이 생긴 날부터 세므로(가족관계의 등록 등에 관한 법률 제37조) 안 날이 12월 10일이면 1월 9일까지로 계산합니다. 기한이 가까우면 마지막 날을 시·구청에 확인하세요.',
      where: '시·구청이나 읍·면 사무소, 또는 고인 주민등록지의 동 주민센터에 방문하거나 우편으로 신고. 2026년 12월 30일에 확인한 정부24와 대법원 전자가족관계등록시스템 안내에는 인터넷 사망신고가 없었으니, 바뀐 점이 없는지 두 곳에서 확인하세요.',
      documents: ['사망진단서(또는 시체검안서) 원본', '신고인 신분증(우편이면 사본)', '고인 가족관계 확인 서류'],
      source: { label: '가족관계의 등록 등에 관한 법률 제84조·제37조', url: 'https://www.law.go.kr/법령/가족관계의등록등에관한법률/제84조' },
      appliesIf: always
    },
    {
      id: 'safe-inheritance', title: '안심상속 원스톱 서비스(사망자 재산 통합조회)', severity: 'normal', before: 'renounce',
      // 행정안전부예규 제403호로 2026-12-30부터 1년 → 2년. 부칙에는 시행일만 있고 이미 1년이 지난 경우의 규정은 없다.
      deadlineMonths: 24, deadlineStart: 'monthEnd', deadlineLabel: '사망일이 속한 달의 말일부터 2년 이내 (2026년 12월 30일부터)',
      what: '고인의 금융·부동산·자동차·세금·연금 등 재산과 채무를 한 번에 조회 신청합니다. 빚이 있는지 확인하는 데 필요하니 상속포기 기한(3개월)이 지나기 전에 신청하세요. 2026년 12월 30일에 확인한 정부24 안내에는 기한이 아직 1년으로 적혀 있었습니다. 말일부터 이미 1년이 지났다면 신청할 수 있는지 정부24나 주민센터에 먼저 확인하세요.',
      caution: '신청한 사실이 금융회사에 통보되면 고인 계좌의 입출금과 자동이체가 제한될 수 있습니다(행정안전부예규 제403호 별지 1 유의사항, 2026년 12월 31일 확인). 신청하기 전에 그 계좌에서 자동이체로 나가는 요금을 확인해 납부 방법을 바꾸거나 해지하세요.',
      where: '주민센터 또는 정부24 안심상속 원스톱 서비스',
      documents: ['신청인 신분증', '상속인 자격 확인 서류(가족관계증명서 등)'],
      source: { label: '행정안전부예규 제403호 제6조·별지 1', url: 'https://www.law.go.kr/행정규칙/사망자및피후견인등재산조회통합처리에관한기준' },
      appliesIf: always
    },
    {
      id: 'renounce', title: '상속포기 / 한정승인', severity: 'high',
      deadlineMonths: 3, deadlineStart: 'nextDay', deadlineFromKnowing: true, deadlineLabel: '상속개시 있음을 안 날부터 3개월 이내',
      what: '고인의 빚이 재산보다 많을 수 있으면 상속포기 또는 한정승인을 가정법원에 신고합니다. 빚이 있는지 모르면 안심상속 조회부터 신청하세요. 기한을 넘기면 원칙적으로 단순승인으로 보아 빚까지 물려받을 수 있습니다. 빚이 더 많다는 사실을 중대한 과실 없이 몰랐다면 그 사실을 안 날부터 3개월 안에 한정승인을 할 수 있고, 상속인이 미성년일 때 단순승인한 경우에는 성년이 된 뒤에도 한정승인을 할 수 있는 규정이 따로 있습니다. 내가 상속을 포기하면 빚은 함께 상속받는 사람이나 다음 순위 상속인(고인의 부모, 형제자매, 4촌 이내 친척 등)에게 넘어갈 수 있으니 가족에게 알리고 함께 정하세요.',
      caution: caution('예금·보험·차량·부동산 같은 상속재산을 찾거나 팔지 마세요.'),
      where: '고인 주소지 관할 가정법원',
      documents: ['상속포기/한정승인 심판청구서', '가족관계증명서', '고인 기본증명서', '상속인 인감 등'],
      source: { label: '민법 제1019조', url: 'https://www.law.go.kr/법령/민법/제1019조' },
      appliesIf: always
    },
    {
      id: 'pension-survivor', title: '국민연금 유족급여 청구', severity: 'normal',
      deadlineMonths: null, deadlineLabel: '5년 이내(소멸시효) · 빠를수록 좋음',
      what: '고인이 국민연금 가입자였거나 연금을 받고 있었다면 유족연금 또는 사망일시금을 청구할 수 있는지 확인하세요.',
      where: '국민연금공단 지사 또는 콜센터(1355)',
      documents: ['청구인 신분증', '가족관계증명서', '사망 사실 확인 서류', '예금계좌'],
      source: { label: '국민연금공단', url: 'https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0048M0.do?menuId=MN24001117&tab=tab2' },
      appliesIf: always
    },
    {
      id: 'inheritance-tax', title: '상속세 신고·납부', severity: 'high',
      deadlineMonths: 6, deadlineStart: 'monthEnd', deadlineLabel: '사망일이 속한 달의 말일부터 6개월 이내',
      what: '상속재산이 공제 한도를 넘으면 상속세를 신고·납부해야 합니다. 한도 이하라도 확인이 필요합니다. 고인이나 상속인이 외국에 주소를 두었다면 기한은 말일부터 9개월입니다(상속세 및 증여세법 제67조).',
      where: '국세청 홈택스 또는 고인 주소지 관할 세무서',
      documents: ['상속재산 명세', '가족관계증명서', '재산·부채 증빙'],
      source: { label: '국세청 상속세 신고안내', url: 'https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2325&cntntsId=7719' },
      appliesIf: always
    },
    {
      id: 'income-tax', title: '고인의 종합소득세 신고', severity: 'normal',
      deadlineMonths: 6, deadlineStart: 'monthEnd', deadlineLabel: '사망일이 속한 달의 말일부터 6개월 이내',
      what: '고인에게 신고할 소득이 있었다면 그해 1월 1일부터 사망일까지의 소득을 상속인이 신고합니다. 사업자가 아니어도 신고할 소득이 있었다면 해당합니다. 1월 1일에서 5월 31일 사이에 돌아가셨고 전년도 소득을 아직 신고하지 않았다면 전년도분도 같은 기한까지 신고합니다. 상속인이 그 전에 출국하면 출국일 전날까지입니다. 신고 대상인지는 세무서에 확인하세요.',
      where: '국세청 홈택스 또는 관할 세무서',
      documents: ['고인의 소득 증빙', '가족관계증명서', '신고인 신분증'],
      source: { label: '소득세법 제74조', url: 'https://www.law.go.kr/법령/소득세법/제74조' },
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
      what: '재산조회 결과를 바탕으로 각 금융기관에서 예금 인출·보험금 청구·계좌 정리를 진행합니다. 예금과 해지환급금은 상속재산이니, 빚까지 모두 물려받는 단순승인을 하기로 한 경우에만 찾거나 해지하세요.',
      caution: caution('예금을 찾거나 보험을 해지하지 마세요.'),
      where: '해당 은행·보험사 영업점',
      documents: ['사망 사실 확인 서류', '상속인 전원 동의 서류(또는 협의서)', '신분증'],
      source: { label: '상법 제662조(보험금청구권 소멸시효)', url: 'https://www.law.go.kr/법령/상법/제662조' },
      appliesIf: always
    },
    {
      id: 'cancel-subscriptions', title: '휴대폰·구독 등 정기결제 해지', severity: 'normal', before: 'safe-inheritance',
      deadlineMonths: null, deadlineLabel: '가능한 한 빨리 · 안심상속 신청 전에',
      what: '고인 명의 통신·OTT·멤버십 등 자동결제를 해지해 불필요한 청구를 막습니다. 안심상속을 신청하면 고인 계좌의 자동이체가 제한될 수 있습니다. 안심상속을 신청하기 전에 그 계좌에서 자동이체로 나가는 요금부터 확인해 납부 방법을 바꾸거나 해지하세요.',
      where: '각 통신사·서비스 고객센터',
      documents: ['사망 사실 확인 서류', '가입자 관계 확인 서류'],
      source: { label: '정부24', url: 'https://www.gov.kr/' },
      appliesIf: always
    },
    {
      id: 'car-transfer', title: '자동차 이전·말소 등록', severity: 'high',
      deadlineMonths: 6, deadlineStart: 'monthEnd', deadlineLabel: '사망일이 속한 달의 말일부터 6개월 이내',
      what: '고인 명의 차량을 상속인 명의로 이전하거나 말소 등록합니다. 정당한 사유 없이 이전등록을 신청하지 않으면 처벌받을 수 있습니다(자동차관리법 제80조제1호).',
      caution: caution('차를 팔거나 폐차하거나 명의를 옮기지 마세요.'),
      where: '차량등록사업소 또는 시·군·구청 차량등록 부서',
      documents: ['자동차등록증', '상속 사실 증명 서류', '신분증', '책임보험 가입 증빙'],
      source: { label: '자동차등록령 제26조(이전)·제31조(말소)', url: 'https://www.law.go.kr/법령/자동차등록령' },
      appliesIf: function (s) { return s.hasCar; }
    },
    {
      id: 'business-close', title: '사업자 폐업·승계 신고', severity: 'normal',
      deadlineMonths: null, deadlineLabel: '폐업신고는 지체 없이 · 폐업한 경우 부가가치세 확정신고는 폐업일이 속한 달의 다음 달 25일까지',
      what: '고인이 사업자였다면 폐업신고 또는 승계 절차를 진행합니다. 부가가치세 과세사업자가 폐업하면 확정신고와 납부도 해야 합니다. 고인의 종합소득세는 따로 신고합니다.',
      where: '국세청 홈택스 또는 관할 세무서',
      documents: ['사업자등록증', '폐업신고서', '상속 사실 증명 서류'],
      source: { label: '부가가치세법 제8조·제49조', url: 'https://www.law.go.kr/법령/부가가치세법' },
      appliesIf: function (s) { return s.isBusiness; }
    },
    {
      id: 'property-registration', title: '부동산 상속등기 · 취득세', severity: 'normal',
      deadlineMonths: 6, deadlineStart: 'monthEnd', deadlineLabel: '취득세는 사망일이 속한 달의 말일부터 6개월 이내',
      what: '고인 명의 부동산을 상속인 명의로 등기하고 취득세를 신고·납부합니다. 외국에 주소를 둔 상속인이 있으면 취득세 기한은 말일부터 9개월입니다.',
      // 대법원 82도2421: 공동상속인이 협의해 상속재산을 분할한 것도 처분행위로 보았다
      caution: caution('부동산을 팔거나 상속재산 분할협의를 하지 마세요. 분할협의를 상속재산의 처분으로 본 판결도 있습니다(대법원 82도2421).'),
      where: '관할 등기소(등기) · 시·군·구청 세무부서(취득세)',
      documents: ['상속재산 분할협의서', '가족관계증명서', '부동산 등기부등본', '신분증'],
      source: { label: '지방세법 제20조', url: 'https://www.law.go.kr/법령/지방세법/제20조' },
      appliesIf: function (s) { return s.housing === 'own'; }
    }
  ];
});
