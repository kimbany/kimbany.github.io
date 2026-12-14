# 구조

```
브라우저 ── Next.js on Firebase App Hosting (서버 컴포넌트 · 서버 액션 · API 라우트) ── Firestore (서울)
                                                         │
          Cloud Scheduler → POST /api/cron/sync ─────────┤── 네이버 검색광고 API (읽기)
                                                         └── 네이버 커머스 API (읽기)
                                  OpenAI (선택, 서버에서만)
```

## 폴더
| 위치 | 역할 |
| --- | --- |
| `src/lib/calc` | Decimal 계산 (지표 · 이벤트 비교 · 손익 · 시뮬레이션 · Shapley). 순수 함수, 단위 테스트 대상 |
| `src/lib/data` | DB → 기간 요약 (`getPeriodSummary`), 출처 우선순위, 기간 계산 |
| `src/lib/agency` | 대행사 문장 추출(`extract`) · 검증(`verify`) · AI 보강(`ai`) |
| `src/lib/analysis` | 이벤트 진단, 캠페인 조언 |
| `src/lib/alerts` | 알림 규칙 평가(순수) · 실행(DB) |
| `src/lib/imports` | 업로드 칸 연결 · 검증 · 저장 · 취소 |
| `src/lib/integrations` | 네이버 검색광고 · 커머스 읽기 전용 클라이언트, 인증정보 복호화 |
| `src/lib/sync` | 수집 작업 실행 (잠금 · 재시도 · 집계) |
| `src/lib/ai` | OpenAI 구조화 출력 + 캐시 + 사용량, 규칙 기반 대체 답변 |
| `src/lib/security` | 암호화 · 가명 · 민감정보 제거 · 엑셀 수식 방지 |
| `src/app/(app)` | 화면 20개 |
| `src/lib/db` | Firestore 저장소 (Prisma 호환 `doc-client`, 읽기 캐시, 처음 데이터 `bootstrap`) |
| `src/app/api/cron/sync` | 1시간마다 불리는 자동 수집 · 알림 점검 (헤더 `x-cron-secret` 필요) |
| `worker/index.ts` | (선택) 내 컴퓨터에서 계속 켜 두는 수집 worker |

## 데이터 흐름
1. 데이터는 **API · 업로드 · 직접 입력 · 데모** 네 출처로 들어옵니다. 같은 날짜 값이 여러 출처에 있으면 우선순위(API 30 > 업로드 20 > 직접 입력 10 > 데모 0)로 하나만 씁니다. 스토어 숫자는 **숫자마다** 따로 고릅니다 — 매출 · 결제건수는 API, API 에 없는 방문수 · 주문수는 올린 파일에서 가져옵니다. `APP_MODE=live` 면 데모는 빠집니다.
2. 일별 값이 기간 전체에 있을 때만 일별로 합칩니다. 없으면 보고서 기간 집계(PeriodStat)가 요청 기간과 **정확히** 맞을 때만 씁니다. 기간 합계를 일별로 쪼개지 않습니다.
3. 화면은 계산 결과(`Calc`)를 그대로 받아 실패 사유를 "계산 불가 · 데이터 없음"으로 보여 줍니다.

## 보안
- 로그인: bcrypt 비밀번호, HS256 서명 쿠키(12시간, httpOnly), 5번 실패 시 10분 잠금, 감사 로그
- `src/proxy.ts`: 로그인 안 한 요청을 막음 (API 는 401). 서버 액션 · API 는 각자 역할(`requireRole`)과 브랜드 권한(`assertBrandAccess`)을 다시 확인
- 네이버 인증정보: AES-256-GCM 암호화 저장, 화면엔 공개 ID 만 가려서 표시, 비밀값은 다시 보여 주지 않음
- 검색광고 클라이언트는 허용 목록에 없는 (메서드, 경로)를 거부 — 광고 변경 API 원천 차단
- 업로드: 10MB 제한, 수식은 값으로만 읽음, HTML 은 script 등 제거 후 텍스트만, 엑셀 내보내기는 `=,+,-,@` 로 시작하면 앞에 `'` 를 붙임
- AI: 계산된 사실만 전달, 개인정보 제거, 업로드 문서는 `<untrusted>` 로 감싸고 그 안의 지시는 무시하도록 지시
