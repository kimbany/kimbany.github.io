# 네이버 API 연결

모든 연결은 **읽기 전용**입니다. 입찰가 · 예산 · 켜기/끄기 · 소재를 바꾸는 호출은 코드에 없습니다.
아래 내용은 공식 문서에서 확인한 것만 적었습니다. 실제 계정으로 호출해 본 적은 아직 없습니다 (이 개발 환경은 외부 네트워크가 막혀 있음 — 연결 테스트 시 `403 Blocked by egress policy` 확인).

## 1. 네이버 검색광고 API — `src/lib/integrations/naver-searchad`
- 문서: naver.github.io/searchad-apidoc
- 주소: `https://api.searchad.naver.com`
- 인증 헤더: `X-Timestamp`(ms), `X-API-KEY`(액세스 라이선스), `X-Customer`(고객 ID), `X-Signature`
- 서명: `base64(HMAC-SHA256(secretKey, "{timestamp}.{METHOD}.{uri}"))` — uri 는 쿼리 제외 경로
- 쓰는 호출 (허용 목록 `isAllowedCall` 로 강제)

| 호출 | 용도 |
| --- | --- |
| GET /ncc/campaigns | 캠페인 목록 (campaignTp, status, userLock, dailyBudget …) |
| GET /ncc/adgroups?nccCampaignId= | 광고그룹 |
| GET /ncc/keywords?nccAdgroupId= | 키워드 |
| GET /ncc/ads?nccAdgroupId= | 소재 |
| GET /stats | 통계. `id` 또는 `ids`, `fields`(JSON 배열), `timeRange`(JSON {since, until}, KST), `timeIncrement`(1 또는 allDays — ids 여러 개면 allDays 만), `breakdown`(pcMblTp · dayw · hh24 · regnNo) |
| POST /stat-reports, GET /stat-reports/{id} | 대용량 보고서 생성 · 상태 (REGIST · RUNNING · BUILT · NONE · ERROR · WAITING · AGGREGATING). 광고 설정은 바꾸지 않음 |
| GET /report-download | 보고서 TSV 내려받기 (서명 경로는 `/report-download`) |

- 필드: impCnt, clkCnt, **salesAmt(광고비, VAT 포함)**, ctr, cpc, ccnt(전환수), convAmt(전환매출), ror …
- 수집 방식(worker): 캠페인 목록 → 날짜별로 `ids`(50개씩) + `allDays` 로 /stats 호출 → AdDailyStat(source=API). 최근 2일은 전환 지연 때문에 "잠정"
- 속도 제한: 429 만 문서에 있음 → 재시도(1·2·4…분, 최대 60분)

## 2. 네이버 커머스 API (스마트스토어) — `src/lib/integrations/naver-commerce`
- 문서: apicenter.commerce.naver.com
- 주소: `https://api.commerce.naver.com/external`
- 애플리케이션 등록 때 **API 호출 IP(최대 3개)가 필수** (2026-12-14 등록 화면에서 확인). App Hosting 은 Cloud NAT 고정 IP 로 나간다 → DEPLOYMENT.md "고정 IP"
- 토큰: `POST /v1/oauth2/token` (form) — client_id, timestamp(ms), grant_type=client_credentials, `client_secret_sign = base64(bcrypt(client_id + "_" + timestamp, salt=client_secret))`, type SELF|SELLER, (account_id). 유효 3시간, 401 이면 새로 발급 후 1번 재시도
- 쓰는 호출

| 호출 | 용도 |
| --- | --- |
| GET /v1/pay-order/seller/product-orders/last-changed-statuses | 변경된 상품주문 (lastChangedFrom/To, limitCount ≤ 300, more.moreFrom/moreSequence 로 이어받기) |
| POST /v1/pay-order/seller/product-orders/query | 상품주문 상세 (한 번에 ≤ 300건). 주문수는 주문번호 칸을 쓰지 않고(문서 확인 전), 이미 쓰는 `order.orderDate` + 주문자 가명이 같은 상품주문을 한 주문으로 센다 |
| POST /v1/products/search | 상품 목록 (size ≤ 500) |

- 개인정보: 주문 상세에서 `toSafeOrder` 로 상품 · 금액 · 상태 · 날짜만 남기고, 구매자 번호는 HMAC 가명으로 바꿈. 이름 · 전화 · 주소는 저장하지 않음
- 저장: 상품주문을 한 건씩 `CommerceProductOrder` 에 저장 (상품 · 수량 · 금액 · 상태 · 주문일 · 가명 구매자). 바뀐 주문이 들어온 날짜는 **저장된 전체 주문으로** 하루 합계를 다시 계산해 StoreDailyStat(source=API)에 넣음. 최근 7일은 "잠정"
- 처음 연결하면 지난 60일을 15일씩 나눠 한 번 채움 (`BACKFILL_DAYS`). 검색광고도 같음
- 날짜 기준은 주문일(orderDate, KST). 스마트스토어 통계 화면(결제일 기준 등)과 조금 다를 수 있음 → 정확한 일 매출은 통계 파일 업로드와 비교 권장
- (2026-12-14 이전 버전은 '최근 바뀐 주문'만으로 하루 합계를 덮어써서 실제보다 적게 나올 수 있었음 → 지난 기간 채우기로 다시 계산됨)
- 속도 제한: 429 (GW.RATE_LIMIT / GW.QUOTA_LIMIT) → 재시도

## 3. GFA (성과형 디스플레이) API
- 네이버 **공식 파트너 대행사만** 승인받아 쓸 수 있는 베타 API (네이버 로그인 OAuth, `openapi.naver.com/v1/ad-api/1.0`). 광고주가 직접 쓸 수 없어서 **구현하지 않았습니다.**
- 대신 GFA 화면의 캠페인 일별 보고서를 `데이터 관리`에서 업로드합니다.

## 4. 업로드 (CSV · XLSX)
| 종류 | 필수 칸 |
| --- | --- |
| 스마트스토어 일별 매출 | 날짜, 결제금액 (+ 환불 · 결제건수 · 주문수 · 수량 · 유입수 · 판매자 할인) |
| 검색광고 캠페인 일별 | 날짜, 캠페인, 총비용 (+ 노출 · 클릭 · 전환 · 전환매출) |
| GFA 캠페인 일별 | 날짜, 캠페인, 총비용 (+ 노출 · 클릭 · 전환 · 전환매출) |

칸 이름은 자동으로 연결하고(바꿀 수 있음), 합계 줄은 건너뛰고, 잘못된 줄은 이유와 함께 보여 줍니다. 같은 파일(해시)을 두 번 저장하지 않습니다. 취소하면 그 파일로 들어간 줄만 지웁니다.

## 연결 순서
1. 설정 › API 연결에서 인증정보 입력 → 암호화 저장
2. "연결 테스트" (검색광고: 캠페인 목록 / 커머스: 토큰 + 상품 1개 조회)
3. 통과하면 worker 가 1시간마다 자동 수집 (또는 "지금 수집")
