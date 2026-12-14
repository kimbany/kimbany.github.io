@AGENTS.md

# AD INSIGHT 작업 규칙

네이버 광고(검색광고 · GFA) + 스마트스토어 통합 분석 사내 웹앱. 기획은 `docs/PRODUCT_SPEC.md`, 진행 상황은 `docs/PROGRESS.md`.

## 꼭 지킬 것

- **광고를 바꾸는 API 를 만들지 않는다.** 입찰가 · 예산 · ON/OFF · 소재 변경 금지. 검색광고 클라이언트는 허용 목록(`isAllowedCall`)으로 막혀 있고, 쓰기는 보고서 생성 요청(POST /stat-reports)뿐이다.
- **공식 문서에 없는 엔드포인트 · 필드를 만들지 않는다.** 확인한 내용은 `docs/API_INTEGRATION.md`.
- 인증정보는 하드코딩하지 않는다. DB 에는 AES-256-GCM 으로 암호화해 저장하고 브라우저로 보내지 않는다.
- 고객 이름 · 연락처 · 주소는 저장하지 않는다. 구매자 식별자는 HMAC 가명(`pseudonymize`).
- AI 에는 계산된 숫자만 넘기고, 업로드 문서는 `<untrusted>` 로 감싼다. 숫자를 AI 가 만들게 하지 않는다.
- 금액 · 비율 계산은 `src/lib/calc` 의 Decimal 함수만 쓴다. 0 으로 나누면 `Calc.ok=false` → 화면에 "계산 불가" (NaN · Infinity 금지).
- 기간 합계를 일별로 나눠 가짜 일별 값을 만들지 않는다. SA + GFA 전환매출을 더해 "실제 광고 매출"이라고 부르지 않는다.
- 대행사 부정을 단정하지 않는다. "확인 필요" · "과장 가능"으로 쓴다.
- 외부(카톡 · 문자 · 메일)로 자동 발송하지 않는다.
- 저장소는 Firestore 다 (`src/lib/db`). Prisma 는 타입만. 스키마를 바꾸면 `npm run db:meta`. `doc-client` 가 지원하지 않는 Prisma 기능은 오류를 내게 두고, 조용히 다르게 동작하게 만들지 않는다.
- Firestore 읽기 · 쓰기가 크게 늘어나는 변경(전체 표 훑기, 잦은 수집)은 `docs/COSTS.md` 에 적는다.
- 실제로 동작 확인하지 않은 기능을 PROGRESS 에서 "완료"로 쓰지 않는다.
- 화면 문구는 광고를 모르는 사람도 이해할 수 있는 쉬운 존댓말로.

## 확인 명령

```
npm run typecheck && npm run lint && npm test && npm run build
PW_CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome npm run test:e2e   # Firestore 에뮬레이터(npm run emulator) · 시드 필요
```
