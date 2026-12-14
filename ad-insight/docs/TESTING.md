# 테스트

| 종류 | 명령 | 내용 |
| --- | --- | --- |
| 타입 | `npm run typecheck` | |
| 린트 | `npm run lint` | |
| 단위 | `npm test` | 122개: §29 필수 숫자, 0 나누기 · 환불 > 매출 등 경계, Shapley, 기간 · 시간대, 대행사 문장 추출 · 판정 · 메시지, 이벤트 진단, 알림, 업로드 파싱, 검색광고 서명 · 허용 목록, 커머스 토큰 서명 · 401 재시도 · 개인정보 제거, 암호화 · 엑셀 · PII · 브랜드 격리, 재시도 간격 |
| 빌드 | `npm run build` | |
| 브라우저 | `npm run test:e2e` | 8개: 비로그인 차단, 20개 메뉴 열림 · NaN/Infinity 없음, 대행사 샘플 검증, AI 규칙 답변, 업로드(오류 줄 · 합계 줄 · 저장 · 취소), 인증정보 비밀값 미노출, 알림 생성, 상태 확인 |

단위 테스트 중 `doc-client` 는 메모리 저장소로 항상 돌고, `FIRESTORE_EMULATOR_HOST` 가 있으면 Firestore 에뮬레이터로도 한 번 더 돕니다 (색인 없을 때 대체 동작 포함).

e2e 는 빌드된 앱(`next start`)과 시드된 Firestore 에뮬레이터(`npm run emulator` → `npm run db:seed`)가 필요합니다. 미리 설치된 Chromium 을 쓰려면:
```bash
PW_CHROMIUM_PATH=/path/to/chrome npm run test:e2e
```

## §29 필수 검증 값 (귤타민 홀리데이 세일 데모)
`tests/unit/calc-required.test.ts` 에서 일평균 광고비 163,195 → 194,069원, 행사 후 광고비율 약 49.7% · MER 약 2.01배 · 광고비 뺀 매출 196,701원, SA+GFA 전환매출 단순 합 484,270원(실제 총매출보다 63,350원 많음 → 경고), 총매출 증가율 약 32.2% 등 기획서 숫자를 그대로 확인합니다.
