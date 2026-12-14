# 데이터베이스

PostgreSQL + Prisma 7 (`prisma/schema.prisma`). 마이그레이션은 `prisma/migrations`, 시드는 `prisma/seed.ts`(upsert 만 사용 · 여러 번 실행해도 안전).

## 주요 표
| 표 | 내용 | 중복 방지 키 |
| --- | --- | --- |
| Organization / OrganizationMember / User | 조직 · 사용자 · 역할 · 볼 수 있는 브랜드 | |
| Brand | 브랜드 (id 는 `monfruit`, `gyultamin` 같은 문자열), 목표 ROAS · 이익률 · 대행 수수료 | |
| ApiCredential | 네이버 인증정보 (공개 ID + 암호화된 비밀값) | |
| AdAccount / Campaign / AdGroup / Keyword | 광고 구조 | platform + externalId |
| AdDailyStat | 광고 일별 통계 (SA · GFA) | platform, 계정, 날짜, level, entityId, breakdown |
| StoreDailyStat | 스토어 일별 매출 · 방문 | brand, 날짜, source |
| PeriodStat | **기간 집계만 있는 보고서** (일별로 쪼개지 않음). scope: STORE/SA/GFA/SA_CAMPAIGN/PRODUCT_SALES, basis: TOTAL/DAILY_AVG | brand, 기간, scope, 대상, basis, source |
| Product / ProductOption / ProductGroup | 상품 · 옵션 · 상품군(키워드로 자동 분류) | brand + name |
| ProductCostHistory | 원가 이력 (validFrom ~ validTo, 실측 여부) | |
| Promotion / CampaignChange | 행사 · 광고 변경 기록 (차트 표시선) | |
| AgencyReport / AgencyReportVerification | 대행사 원문 · 검증 결과 | |
| AlertRule / Alert | 알림 규칙 · 알림 (확인 · 미루기) | brand + dedupeKey |
| AiAnalysis / AiConversation / AiMessage | AI 캐시 · 사용량 · 대화 | cacheKey |
| DataImport | 업로드 기록 (파일 해시 · 칸 연결 · 오류 줄 · 취소) | |
| SyncJob / SyncLog | 수집 작업 대기열 · 로그 | dedupeKey |
| AuditLog | 로그인 · 설정 · 업로드 등 감사 기록 | |
| DataSource | 출처 우선순위 | |

## 개인정보
주문 데이터는 날짜별 합계로만 저장합니다. 구매자 식별자는 되돌릴 수 없는 가명으로만 다룹니다. 이름 · 전화번호 · 주소 칸은 표에 없습니다.

## 출처 표시
모든 통계 행은 `source`(API/UPLOAD/MANUAL/DEMO)와 `freshness`(최신 · 잠정 · 지연 · 오류 …), `collectedAt` 을 가집니다. 업로드 행은 `importId` 를 가져서 업로드 취소 시 그 행만 지웁니다.

## 표만 준비된 것
Store, AdCreative, SearchTerm(DailyStat), CreativeDailyStat, CampaignSnapshot, ProductPriceHistory, InventorySnapshot, Order, OrderItem, Refund, Settlement, TrafficChannelDailyStat, CustomerCohort, PromotionProduct, PromotionDailyStat, Budget, Goal, Competitor*, GeneratedReport 는 기획서 §25 에 맞춰 표만 만들어 두었고 아직 채우는 코드가 없습니다 (`PROGRESS.md` 참고).
