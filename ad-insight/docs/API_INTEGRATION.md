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

## 3-1. 메타 (페이스북 · 인스타그램) Marketing API — `src/lib/integrations/meta-ads`
공식 문서: developers.facebook.com/docs/marketing-api/insights , .../reference/ad-account/insights , .../overview/authorization , .../business-asset-management/guides/business-manager-api (2026-12 확인)
- **읽기 전용.** 허용 목록은 `GET /v27.0/act_{id}/insights` 하나뿐 (`isAllowedCall`). 캠페인 · 예산 · 소재를 바꾸는 호출은 없음.
- 요청: `level=campaign`, `time_range={"since","until"}` (until 포함), `time_increment=1`, `limit=500`, 다음 쪽은 `paging.cursors.after`.
- 필드: `campaign_id, campaign_name, spend, impressions, clicks, inline_link_clicks, actions, action_values, account_currency, date_start, date_stop`.
- 구매: `actions` / `action_values` 에서 `omni_purchase` → `offsite_conversion.fb_pixel_purchase` → `purchase` 순으로 처음 있는 것 (메타가 하나를 권하지 않음). 쓴 종류는 attributionNote 에 남김.
- 클릭은 `inline_link_clicks`(링크 클릭)를 저장 (가게로 넘어간 클릭에 가까움).
- 날짜는 **광고 계정 시간대** 기준. 숫자는 28일까지 바뀔 수 있어 매시간 최근 7일 + 하루 한 번 최근 28일을 다시 받음. 원화(KRW) 계정만 받음.
- 인증: 시스템 사용자 토큰 (`ads_read`). 앱 시크릿을 넣으면 `appsecret_proof = HMAC-SHA256(token, app_secret)` 을 붙임. IP 허용 목록 없음.
- 대행사 계정: 대행사가 광고 계정을 우리 비즈니스에 `ANALYZE`(성과 보기) 권한으로 공유 → 우리 시스템 사용자에게 그 계정을 ANALYZE 로 연결 → 토큰 생성.
- 접근 등급: ads_read 는 앱 검수 없이 Limited(예전 standard) 접근으로 쓸 수 있으나, 문서상 호출 한도가 낮고 '개발용'으로 설명됨. Full 접근은 15일 동안 500번 호출 · 오류율 15% 미만 등 조건 (앱 대시보드에서 신청).
- 오류: 190 = 토큰 문제(다시 안 함), 10 · 200번대 = 권한, 4 · 17 · 613 · 80000번대 · 429 = 한도 → 나중에 다시. 응답 · 오류 문구에서 토큰은 가림.
- **실제 계정으로는 아직 확인 안 함** (가짜 응답 테스트만).

## 3-2. 카페24 (몽프루이 자사몰) — 아직 만들지 않음
공식 문서: developers.cafe24.com (Admin API · 인증 · 앱 등록 안내, Cafe24 Analytics API 베타), 2026-12 확인
- OAuth 2.0 (code 1분, access token 2시간, refresh token 14일 · 쓸 때마다 바뀜, redirect 는 HTTPS). 범위: `mall.read_order`, `mall.read_salesreport`, `mall.read_analytics` 만 (개인정보 `mall.read_privacy` 안 씀).
- 쓸 수 있는 숫자: `GET /api/v2/admin/financials/dailysales` (날짜 · 결제금액 · 환불 · 판매건수), `GET /api/v2/admin/orders` (주문 목록 — 기본 응답에 구매자 정보가 섞여 있어 저장 전 걸러야 함), Analytics API(`ca-api.cafe24data.com`: 방문 · 유입 도메인 · 광고(UTM)별 주문).
- **막힌 점:** 문서에 '우리 가게만 쓰는 비공개 앱' 방식이 없음. 검수 전 앱은 테스트로 최대 5개 몰에 설치할 수 있지만 문서에 테스트 몰은 '실제 운영하지 않는 쇼핑몰이어야 한다'고 되어 있음. 운영 중인 몽프루이 몰에 쓰려면 카페24에 문의하거나 앱 검수를 받아야 함. Analytics API 는 베타이고 비용 · 조건이 문서에 없음.

## 4. 업로드 (CSV · XLSX)
| 종류 | 필수 칸 |
| --- | --- |
| 스마트스토어 일별 매출 | 날짜, 결제금액 (+ 환불 · 결제건수 · 주문수 · 수량 · 유입수 · 판매자 할인) |
| 검색광고 캠페인 일별 | 날짜, 캠페인, 총비용 (+ 노출 · 클릭 · 전환 · 전환매출) |
| GFA 캠페인 일별 | 날짜, 캠페인, 총비용 (+ 노출 · 클릭 · 전환 · 전환매출) |

칸 이름은 자동으로 연결하고(바꿀 수 있음), 합계 줄은 건너뛰고, 잘못된 줄은 이유와 함께 보여 줍니다. 같은 파일(해시)을 두 번 저장하지 않습니다. 취소하면 그 파일로 들어간 줄만 지웁니다.

## 연결 순서
1. 설정 › API 연결에서 인증정보 입력 → 암호화 저장
2. "연결 테스트" (검색광고: 캠페인 목록 / 커머스: 토큰 + 상품 1개 조회 / 메타: 최근 7일 계정 광고비 1번 조회)
3. 통과하면 worker 가 1시간마다 자동 수집 (또는 "지금 수집")
