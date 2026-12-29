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
| GET /ncc/campaigns | 캠페인 목록 (campaignTp, status, userLock, dailyBudget …) → 매 수집 때 `Campaign` 에 이름 · `type`(campaignTp: WEB_SITE=파워링크, SHOPPING=쇼핑검색) 저장. 대행사 글의 "파워링크 지출"을 확인할 때 씀 |
| GET /ncc/adgroups?nccCampaignId= | 광고그룹 → 매 수집 때 광고그룹 id 로 /stats 를 받아 AdDailyStat `level="adgroup"`, `parentId`·`parentName`=캠페인. 대행사 글의 상품별(쇼핑검색 광고그룹) 숫자 확인용. 합계는 campaign 줄만 씀. 지난 120일은 `SA_STATS:<id>:backfill2` (15일씩 8개 작업). 기간 중 빠진 날이 있으면 상품 합계에 쓰지 않음 |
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
- 2026-12-22 실제 광고 계정으로 연결 테스트 통과.

- **구매를 클릭 · 조회로 나눔** (2026-12-22 문서 확인): insights 에 `action_attribution_windows=["7d_click","1d_view"]` 를 넘기면
  `actions` · `action_values` 의 각 항목에 `7d_click` · `1d_view` 값이 붙는다. `value` 는 "Metric value of default attribution window"
  (기본 = 광고 세트 기여 설정, 문서상 default = `["7d_click","1d_view"]`) 그대로라 기존 합계는 바뀌지 않는다.
  출처: developers.facebook.com/docs/marketing-api/reference/ad-account/insights/ · /reference/ads-action-stats/ (v27.0).
  메타는 값이 0 인 기간 칸을 응답에서 뺀다. 그래서 한 칸이라도 있으면 없는 칸은 0, 구매가 없는 날은 둘 다 0,
  구매가 있는데 기간 칸이 하나도 없을 때만 null(모름)로 저장한다.
  저장: AdDailyStat `clickConversions` · `clickRevenue` · `viewConversions` · `viewRevenue`.
  지난 기간은 `META_STATS:<id>:backfill3` 으로 60일을 한 번 더 받는다.

- **광고 단위** (상품별 확인용): 같은 insights 에 `level=ad`, fields 에 `ad_id` · `ad_name` 을 더해 받는다 (같은 허용 경로 GET /act_{id}/insights).
  AdDailyStat `level="ad"`, `entityName`=광고 이름, `parentName`=캠페인 이름. 합계 · 대시보드는 `level="campaign"` 만 쓰므로 겹쳐 세지 않는다.
  실패해도 캠페인 숫자 저장은 성공으로 둔다. 지난 기간은 `backfill4` 로 60일을 한 번 더 받는다.

## 3-2. 카페24 (몽프루이 자사몰) — `src/lib/integrations/cafe24`
공식 문서: developers.cafe24.com (Admin API 인증 OAuth 2.0, getOrders 스펙, Cafe24 Analytics API 베타), 2026-12 확인
- **읽기 전용.** 허용 목록: `POST /api/v2/oauth/token`, `GET /api/v2/admin/orders`, `GET https://ca-api.cafe24data.com/visitors/view`.
- OAuth: 브라우저로 `https://{mall_id}.cafe24api.com/api/v2/oauth/authorize?response_type=code&client_id&state&redirect_uri&scope` → 돌아온 `code`(1분, 1번)를 `POST /api/v2/oauth/token` (Basic client_id:client_secret, form) 으로 토큰으로 바꿈. 돌아올 때 `iss` 가 `https://{mall_id}.cafe24api.com` 인지 확인.
  - access token 2시간, refresh token 2주. **refresh 할 때마다 refresh token 이 새로 나오고 이전 것은 폐기** → 받자마자 암호화해서 저장 (`credentials.ts`).
  - 만료 시각은 시간대 없이 와서 한국 시간으로 해석.
  - Redirect URI = `{APP_URL}/api/oauth/cafe24/callback` (apphosting.yaml 의 APP_URL). 개발자센터 값과 같아야 함.
  - state = 임의값.인증정보id, 쿠키에는 AUTH_SECRET HMAC 서명을 붙여 10분 보관.
- 범위(scope): `mall.read_order`, `mall.read_analytics` 만. 개인정보(`mall.read_privacy`) · 쓰기 권한 안 씀.
- 매출: `GET /api/v2/admin/orders?shop_no=1&date_type=pay_date&start_date&end_date&limit=1000&offset` (한 번에 3개월 미만, limit ≤ 1000, offset ≤ 15000, 40회/초).
  - 응답에는 구매자 이름 · 이메일 · 회원 ID 가 섞여 오지만 **저장하지 않고** 날짜별 합계만 저장(StoreDailyStat, source API).
  - 결제금액(총) = `initial_order_amount.payment_amount`, 환불 = 최초 − `actual_order_amount.payment_amount`, 주문수 = `paid` 가 T · M 인 주문. 날짜는 `payment_date`(한국 시간).
  - 적립금 · 예치금 사용액은 결제금액에 안 들어감.
- `GET /api/v2/admin/financials/dailysales` · `reports/hourlysales` · `orders/inflowgroups` 등은 문서에 "특정 클라이언트만 사용가능, 개발센터 문의"라고 되어 있어 **쓰지 않음**.
- 방문: Analytics `GET /visitors/view?mall_id&shop_no=1&start_date&end_date&device_type=total&format_type=day` → `date`, `visit_count`(60분 기준 방문).
  - 문서 예시 인증 헤더가 `Basic {access_token}` 로 적혀 있어, `Bearer` 가 401 이면 한 번 그 방식으로 다시 시도.
  - 응답을 감싸는 이름이 문서에 없어 `date` · `visit_count` 가 있는 줄을 찾아 씀. 방문을 못 받아도 매출은 저장.
- 수집: 연결 테스트 통과 후 매시 최근 3일, 처음 한 번 60일(15일씩).
- 2026-12-22 실제 몰에서 로그인 연결 · 주문 조회 · 방문 조회 성공 (Analytics 인증 방식과 응답 모양이 위 처리로 읽힘). 날짜별 숫자의 관리자 통계 대조는 아직.
- **주의:** 문서상 검수 전 앱의 테스트 설치는 '실제 운영하지 않는 쇼핑몰'이어야 한다고 되어 있음. 운영 몰에 쓰는 것은 카페24 문의 · 검수 필요 여부를 확인할 것. Analytics API(베타)의 비용 · 조건은 문서에 없음.

## 4. 업로드 (CSV · XLSX)
| 종류 | 필수 칸 |
| --- | --- |
| 스마트스토어 일별 매출 | 날짜, 결제금액 (+ 환불 · 결제건수 · 주문수 · 수량 · 유입수 · 판매자 할인) |
| 검색광고 캠페인 일별 | 날짜, 캠페인, 총비용 (+ 노출 · 클릭 · 전환 · 전환매출) |
| GFA 캠페인 일별 | 날짜, 캠페인, 총비용 (+ 노출 · 클릭 · 전환 · 전환매출) |

칸 이름은 자동으로 연결하고(바꿀 수 있음), 합계 줄은 건너뛰고, 잘못된 줄은 이유와 함께 보여 줍니다. 같은 파일(해시)을 두 번 저장하지 않습니다. 취소하면 그 파일로 들어간 줄만 지웁니다.

## 연결 순서
1. 설정 › API 연결에서 인증정보 입력 → 암호화 저장
2. "연결 테스트" (검색광고: 캠페인 목록 / 커머스: 토큰 + 상품 1개 조회 / 메타: 최근 7일 계정 광고비 1번 조회 / 카페24: '카페24 로그인으로 연결' → 최근 7일 주문 · 방문 조회)
3. 통과하면 worker 가 1시간마다 자동 수집 (또는 "지금 수집")
