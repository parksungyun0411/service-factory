# 서비스 공장 (Service Factory)

**데모: <https://parksungyun0411.github.io/service-factory/>**

도구 바로 가기: [이후에](https://parksungyun0411.github.io/service-factory/aedo/app.html) · [환급지킴이](https://parksungyun0411.github.io/service-factory/sangjo/calc.html) · [유언이후](https://parksungyun0411.github.io/service-factory/jasan/app/) · [정산말끔](https://parksungyun0411.github.io/service-factory/jeongsan/app/) · [법규나라](https://parksungyun0411.github.io/service-factory/lawcheck/)

아이디어별 검증용 랜딩 페이지와, 그중 일부를 바로 써 볼 수 있게 만든 MVP 도구 모음. **만들기 전에 수요부터 잰다.** 대기자 가입 수로 계속 만들지(keep) 접을지(kill)를 판단한다.

빌드 단계 없는 정적 HTML·JS이고, 서버 코드는 법규나라 백엔드인 Cloudflare Worker(`worker/`) 하나다.

> 2026년 12월 29일 현재 정적 페이지는 GitHub Pages에 배포했고, 법규나라 Worker와 대기자 폼은 연결하지 않았다. 그래서 **법규나라의 AI 점검과, 목적이던 수요 측정은 아직 하지 않았다.** keep·kill을 판단한 서비스도 없다. 도구 다섯 개는 데모에서 바로 쓸 수 있고, 법규나라는 규칙셋 표현만 찾는다. 어떤 도구도 법률·세무 검토를 받지 않았다. 자세한 범위는 [확인한 것과 확인하지 못한 것](#확인한-것과-확인하지-못한-것)에 적었다.

## 구조

```
service-factory/
├─ index.html          # 5개 서비스 허브
├─ shared/
│  ├─ config.js        # 배포 설정: Formspree 폼 ID, 법규나라 Worker 주소
│  ├─ style.css        # 공유 디자인 (페이지별 --accent만 오버라이드)
│  ├─ form.js          # 대기자 폼 핸들러 (Formspree AJAX)
│  ├─ favicon.svg      # 모든 페이지가 쓰는 파비콘
│  └─ lawcheck-tool.js # 법규나라 점검 폼 (Worker 호출, 없으면 규칙셋 표현 찾기)
├─ lawcheck/           # 법규나라: 랜딩 + AI 광고 문안 법규 점검 폼
├─ worker/             # 법규나라 규칙셋과 백엔드: Cloudflare Worker가 규칙셋을 붙여 Claude API 호출
├─ jeongsan/           # 정산말끔: 랜딩 + app/ 배달앱 정산서 점검 도구
├─ sangjo/             # 환급지킴이: 랜딩 + calc.html 해약환급금 계산기·내용증명 초안
├─ aedo/               # 이후에: 랜딩 + app.html 사별 행정 타임라인
├─ jasan/              # 유언이후: 랜딩 + app/ 고인 자산 정리 체크리스트
├─ tests/              # aedo 기한 계산·할 일 데이터, 배포 설정·폼·고지 테스트
└─ .github/workflows/  # push·PR 때 테스트 실행 (비밀값 없음)
```

> 참고: aedo·jasan·sangjo는 모두 **죽음·상속 클러스터**(타깃=유족)라 나중에 통합하거나 서로 수요를 잠식할 수 있다. 검증 단계에서는 어느 앵글이 먹히는지 비교하는 용도다.

## 도구별 계산 범위

- **이후에(aedo)**: 입력한 사망일을 기준으로 기한까지 남은 날을 센다. 'N개월 이내'는 민법 기간 계산(초일 불산입, N개월 뒤 같은 날 만료, 그 날이 없거나 사망일이 그 달 말일이면 N개월 뒤 달의 말일)을 따르고, '사망일이 속한 달의 말일부터 N개월'은 N개월 뒤 달의 말일로 계산한다. 말일이 토요일·공휴일이면 다음 날로 늘어나는 규정(민법 제161조)은 반영하지 않아 실제 기한보다 이르게 나올 수 있다. 임시공휴일처럼 미리 알 수 없는 날이 있어, 기한을 늦게 알려 주는 쪽보다 이르게 알려 주는 쪽을 택했다. '안 날부터' 기한도 사망일을 안 날로 보고 계산한다. 기한의 근거는 [법·제도 정보 출처](#법제도-정보-출처)에 있다.
- **유언이후(jasan)**: 고른 자산(보험·은행·카드·구독과 통신)마다 처리법, 서류, 연락할 곳을 미리 써 둔 글로 보여 주는 체크리스트다. 기관마다 필요한 서류가 다를 수 있고, 화면에 항목별 출처는 달아 두지 않았다. 보험과 은행 항목에는 돈을 받기 전에 상속포기나 한정승인 여부부터 정하라는 주의를 넣었다(근거는 [법·제도 정보 출처](#법제도-정보-출처)).
- **환급지킴이(sangjo)**: 공정위 「선불식 할부계약의 해제에 따른 해약환급금 산정기준 고시」([제2023-14호](https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000223608)) 제4조제1항의 정기형·부정기형 산식을 그대로 계산한다. 관리비는 납입금 누계의 5%, 모집수당은 총계약대금의 10%(각 50만원 한도)이고, 모집수당은 75%를 먼저 떼고 나머지 25%를 납입 비율만큼 뗀다. 정기형은 고시 별표 1의 120개 회차 예시(`sangjo/official-example.json`)와 공제액·환급금·환급률이 모두 일치하는지 테스트한다. 부정기형은 고시에 예시표가 없어 손으로 계산한 값으로 확인했다. 이미 받은 물품·서비스 값, 행사 날짜가 정해진 뒤 생긴 손실(제4조제4항), 회사 사정으로 해제한 경우는 계산에 넣지 않고 화면에 안내만 한다. 통보받은 금액이 계산값보다 적으면 내용증명 초안을 만들어 준다.
- **법규나라(lawcheck)**: Worker를 연결하면 Worker가 규칙셋(`worker/src/rules.js`)을 시스템 프롬프트로 붙여 Claude를 호출하고, 응답이 정해진 형식인지 확인한 뒤 돌려준다. 연결하지 않으면 같은 규칙셋의 표현이 글자 그대로 들어 있는지만 브라우저에서 찾고(띄어쓰기는 무시), 화면에 그 한계를 알린다. 결과는 참고용이다. 규칙셋은 직접 고른 15개 표현이고 법률 검토를 받지 않아 배포 전에 변호사 검토가 필요하며, 점검 화면에도 이 사실과 법률 자문이 아니라는 고지를 표시한다. 실제 Claude API 키로 점검한 결과는 아직 확인하지 않았다. AI 점검 횟수는 IP당 하루 3회, 전체 하루 100회로 제한한다(`worker/src/index.js`).
- **정산말끔(jeongsan)**: 주문마다 약정 수수료율로 계산한 수수료·입금액을 정산서 값과 비교해 과다 수수료, 정산액 불일치, 미정산, 중복 차감을 찾는다. 할인 전·후 금액 열을 함께 고르면, 과다 수수료로 잡힌 건이 어느 금액에 수수료를 매긴 값과 맞는지도 알려 준다. 숫자로 읽지 못한 행은 대조하지 않고 '확인 필요'로 따로 표시한다. 주문액이 양수인 행의 수수료가 절반 넘게 음수면 차감액을 음수로 적은 정산서로 보고 부호를 바꿔 계산하며, 바꾼 행 수를 결과에 적는다. 중복으로 잡힌 행에 과다 수수료도 있으면 총 의심 금액에는 한 번만 더한다. 첫 번째 시트에서 첫 줄이 열 이름인 표만 읽으므로 제목 줄과 합계 행은 지우고 올려야 한다. 올린 정산서는 브라우저 안에서만 처리한다. 엑셀 파싱에 SheetJS 0.20.3(cdn.sheetjs.com)을 쓴다.

## 확인한 것과 확인하지 못한 것

2026년 12월 29일 기준이다.

확인한 것

- 배포된 주소에서 다섯 도구에 값을 넣어 결과가 나오는지 브라우저로 확인했다. 페이지 10개와 페이지가 불러오는 js·css, 페이지 사이 링크도 모두 열린다.
- 2026년 12월 30일에 고친 내용(사망신고·상속 안내, 음수 수수료, 랜딩 문구, 파비콘)은 로컬 정적 서버에서 페이지 10개와 도구 다섯 개를 헤드리스 Chromium으로 눌러 확인했다.
- 환급지킴이 정기형 계산은 고시 별표 1의 120개 회차 예시와 모두 일치한다.
- 이후에의 날짜 기한 여섯 개는 법령 원문이나 정부 안내와 대조했다(아래 표).
- 정산말끔은 직접 만든 가짜 정산서를 브라우저에서 올려 확인했다. 배포된 주소에서는 xlsx와 UTF-8 CSV, 로컬에서는 CP949 CSV를 썼다.
- 법규나라 Worker는 가짜 Claude 응답을 쓰는 테스트로만 확인했다.

확인하지 못한 것

- 배달의민족·쿠팡이츠의 실제 정산서로는 돌려 보지 않았다. 열 이름이 다르면 화면에서 직접 골라야 한다. 수수료를 음수로 적은 정산서도 직접 만든 값으로만 확인했다.
- 법규나라는 실제 Claude API 키로 점검한 적이 없고, 점검 정확도도 재지 않았다.
- 규칙셋, 환급금 계산, 상속 절차 안내, 내용증명 초안은 변호사나 세무사의 검토를 받지 않았다.
- 유언이후의 기관별 서류와 절차는 기관마다 대조하지 않았다.

2026년 6월에 쓴 설계와 다른 점

- 도구 사용과 대기자 등록을 재려던 계획은 아직 실행하지 않았다. 페이지는 배포했지만 방문자 측정과 대기자 폼을 붙이지 않았다.
- 법규나라 규칙은 30~50개를 계획했지만 지금은 15개다. 규칙셋은 서버에만 두려 했으나, Worker 없이도 표현을 찾을 수 있게 브라우저에서도 읽도록 바꿨다.
- 환급지킴이는 첫 버전에서 빼기로 했던 부정기형 계산과 내용증명 초안까지 넣었다.

## 법·제도 정보 출처

2026년 12월 29일에 확인했다(대법원 판결 두 건은 12월 30일). 그 뒤에 바뀐 내용은 반영돼 있지 않다.

| 내용 | 도구에 쓴 기준 | 출처 |
|---|---|---|
| 사망신고 | 안 날부터 1개월 | [가족관계의 등록 등에 관한 법률 제84조](https://www.law.go.kr/법령/가족관계의등록등에관한법률/제84조) |
| 사망신고 방법 | 방문·우편. 인터넷으로 할 수 있는 신고에 들어 있지 않음 | [정부24 사망신고 안내](https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=12700000059), [가족관계의 등록 등에 관한 규칙 제36조의2](https://www.law.go.kr/법령/가족관계의등록등에관한규칙/제36조의2) |
| 동 주민센터 사망신고 | 고인 주민등록지의 동을 거쳐 신고 | [가족관계의 등록 등에 관한 법률 제21조](https://www.law.go.kr/법령/가족관계의등록등에관한법률/제21조) |
| 상속포기·한정승인 | 안 날부터 3개월 | [민법 제1019조](https://www.law.go.kr/법령/민법/제1019조) |
| 상속재산 처분 | 처분하면 단순승인한 것으로 봄 | [민법 제1026조](https://www.law.go.kr/법령/민법/제1026조), [법제처 생활법령정보](https://www.easylaw.go.kr/CSA/template/hwp/csm/255/4-2-1-7/parsed/content.view.html) |
| 보험 해지환급금 | 고인이 계약자이면 상속재산 | [대법원 2003다30968 판결](https://www.law.go.kr/LSW/precInfoP.do?precSeq=82909) |
| 사망보험금 | 상속인이 수익자이면 상속인의 고유재산 | [대법원 2019다300934 판결](https://www.law.go.kr/판례/%282019다300934%29) |
| 안심상속 원스톱 서비스 | 사망일이 속한 달의 말일부터 2년 | [행정안전부 발표(2026. 12. 13.)](https://eiec.kdi.re.kr/policy/materialView.do?num=291276&topic=L) |
| 상속세 | 사망일이 속한 달의 말일부터 6개월 | [국세청 상속세 신고안내](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2325&cntntsId=7719) |
| 자동차 상속 이전등록 | 사망일이 속한 달의 말일부터 6개월 | [자동차등록령 제26조](https://www.law.go.kr/법령/자동차등록령/제26조) |
| 부동산 상속 취득세 | 사망일이 속한 달의 말일부터 6개월 | [지방세법 제20조](https://www.law.go.kr/법령/지방세법/제20조) |
| 보험금 청구권 | 소멸시효 3년 | [상법 제662조](https://www.law.go.kr/법령/상법/제662조) |
| 국민연금 급여 청구권 | 소멸시효 5년 | [국민연금공단](https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0048M0.do?menuId=MN24001117&tab=tab2) |
| 상조 해약환급금 | 고시 제4조 산식 | [공정위 고시 제2023-14호](https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000223608) |

- 안심상속 신청 기한은 2026년 12월 30일에 1년에서 2년으로 늘어난다. 확인한 날에는 시행 전이라 정부24 안내와 공개된 예규 본문이 아직 1년이었고, 이미 1년이 지난 사망에도 새 기한이 적용되는지는 확인하지 못했다.
- 어떤 행동이 상속재산의 '처분'인지는 사정에 따라 다르다. 위 2003다30968 판결은 해약환급금을 장례비로 쓴 경우를 상속비용으로 인정했다. 도구는 이 구분을 하지 않고, 상속포기 여부를 정하기 전에는 돈을 받지 말라고만 안내한다.
- 취득세는 상속인 가운데 외국에 주소를 둔 사람이 있으면 기한이 9개월인데, 도구는 이 경우를 계산하지 않는다.
- 법규나라 규칙의 근거 조항은 `worker/src/rules.js`에 규칙마다 적었지만, 이번에 법령 원문과 다시 대조하지는 않았다.

## 로컬 미리보기

`sangjo/calc.html`, `jeongsan/app/`, `lawcheck/`는 ES 모듈을 쓰므로 파일을 직접 열지 말고 정적 서버로 띄운다.

```bash
# 저장소 루트에서
python3 -m http.server 8080
# http://localhost:8080 접속
```

정산말끔은 결함을 심어 둔 가짜 정산서로 시험해 볼 수 있다. 약정 수수료율에 10을 넣으면 네 가지 의심 유형이 한 건씩 나온다.

```bash
node jeongsan/app/tests/fixtures/make-sample.js > sample.csv
```

법규나라 AI 점검까지 로컬에서 보려면 Worker를 함께 띄운다. Worker는 `ALLOWED_ORIGIN` 출처에서 온 요청만 받으므로 로컬 주소를 넘겨야 한다. Node 22.19 이상이 필요하다.

```bash
cd worker
npm install
echo 'ANTHROPIC_API_KEY=발급받은_키' > .dev.vars   # .gitignore 에 있어 커밋되지 않는다
npx wrangler dev --var ALLOWED_ORIGIN:http://localhost:8080
```

그다음 `shared/config.js`의 `lawcheckApi`를 `http://localhost:8787`로 바꾼다.

## 테스트

저장소 루트에서 `npm test`를 실행하면 아래 네 묶음이 함께 돈다. Node 내장 테스트 러너를 쓰므로 설치할 것은 없다(Node 20과 24에서 확인).

- `tests/`: 이후에 기한 계산·할 일 데이터, 배포 설정·폼·고지, 법규나라 점검 폼
- `sangjo/`: 환급지킴이 환급금 계산(고시 별표 1 대조)·내용증명 초안
- `jasan/app/`: 유언이후 할 일 목록 로직·데이터
- `jeongsan/app/tests/`: 정산말끔 CSV 인코딩·컬럼 매핑·검증 규칙·리포트

Worker 테스트(vitest)는 의존성 설치가 필요해 따로 돌린다.

```bash
cd worker
npm install
npm test   # vitest
```

2026년 12월 30일에 실행했을 때 루트 104개, Worker 38개가 모두 통과했다.

GitHub Actions(`.github/workflows/ci.yml`)도 `main` push와 PR마다 두 테스트를 실행한다. 비밀값은 쓰지 않는다.

## 필요한 설정

계정이 있어야 채울 수 있는 값은 `shared/config.js`와 `worker/wrangler.toml`에 모아 두었다. 폼 ID가 비어 있으면 대기자 폼은 입력을 막고 "지금은 대기자 등록을 받지 않습니다."라고 안내한다. Worker 주소가 비어 있으면 법규나라는 규칙셋 표현만 찾는다. 나머지 네 도구는 설정과 상관없이 동작한다.

### 1. Formspree 연결 (대기자 이메일 수집)
1. [formspree.io](https://formspree.io) 계정 가입 (무료 플랜 있음)
2. **폼 5개 생성** (서비스별로 따로 만들어 어디서 가입했는지 구분)
3. 각 폼 주소(`https://formspree.io/f/abc123`)의 마지막 부분(`abc123`)을 `shared/config.js`의 `formspree`에 서비스별로 넣는다.

### 2. 방문자 측정 (선택, 권장)
[GoatCounter](https://www.goatcounter.com)나 [Plausible](https://plausible.io) 스니펫을 각 페이지 `</head>` 앞에 넣으면 페이지별 방문 수를 잴 수 있다. **전환율 = 가입 수 / 방문 수**가 판단 신호다.

### 3. 법규나라 Worker 배포 (Cloudflare)

Node 22.19 이상이 필요하다.

```bash
cd worker
npm install
npx wrangler login                          # 처음 1회
npx wrangler deploy                         # KV 네임스페이스도 이때 만들어진다. 출력된 workers.dev 주소 확인
npx wrangler secret put ANTHROPIC_API_KEY   # Claude API 키를 Cloudflare Secrets에 저장
```

배포된 주소를 `shared/config.js`의 `lawcheckApi`에 넣는다. 첫 배포 뒤 wrangler가 `wrangler.toml`에 KV 네임스페이스 id를 적어 넣으면 함께 커밋한다(비밀값이 아니다). 페이지를 다른 주소에 올리면 `worker/wrangler.toml`의 `ALLOWED_ORIGIN`도 그 주소로 바꾼다. Anthropic 콘솔에서 월 지출 한도도 걸어 둔다.

모델은 `worker/src/claude.js`의 `claude-sonnet-4-6`이다. 2027년 2월 17일 이후 종료될 수 있다고 [공지](https://platform.claude.com/docs/en/models/sonnet-4-6/overview)돼 있으니 배포할 때 지원 상태를 확인한다.

### 4. GitHub Pages
이 저장소는 Settings → Pages에서 `main` 브랜치, `/ (root)`를 골라 <https://parksungyun0411.github.io/service-factory/>에 배포했다. `main`에 push하면 다시 배포된다. 포크해서 올릴 때도 같은 설정을 쓰면 되고, 비공개 저장소는 GitHub 플랜에 따라 Pages를 쓰지 못할 수 있다.

## kill / keep 기준 (미리 정해둘 것)

| 신호 | 판단 |
|---|---|
| 가입률 **5% 이상** | KEEP: 진짜로 만들기 시작 |
| 가입률 **1~5%** | 카피·타깃 바꿔 재시도 |
| 2주 동안 방문 100명 이상인데 가입률 **1% 미만** | KILL: 다음 아이디어로 |

> 핵심: **여러 랜딩을 같은 채널(커뮤니티·SEO·광고 등)에 뿌려 어디서 반응이 오는지** 비교한다. 트래픽 없이는 측정할 수 없으니 유통이 진짜 일이다.

## 새 서비스 추가

기존 서비스 폴더에는 도구(`app/`, `calc.html` 등)가 함께 있으므로 폴더째 복사하지 말고 랜딩 파일 하나만 복사한다. `lawcheck/index.html`은 점검 폼이 들어 있어 템플릿으로 맞지 않는다.

1. `mkdir newservice && cp jasan/index.html newservice/`
2. `newservice/index.html`의 카피와 `--accent` 색을 바꾸고, 원래 도구로 가는 링크(`app/`)를 지운다.
3. 폼 2곳의 `data-service`를 새 이름으로 바꾸고, `shared/config.js`의 `formspree`에 같은 이름으로 폼 ID를 넣는다.
4. 루트 `index.html` 허브에 카드 1개를 추가한다.

## AI 도구 사용

이 저장소의 코드와 문서를 작성하고 고치는 데 AI 코딩 도구(Claude Code)를 썼다.

## 라이선스

[MIT](LICENSE)
