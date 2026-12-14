# AD INSIGHT

네이버 검색광고 · GFA · 스마트스토어 숫자를 한곳에 모아 **광고를 몰라도 이해할 수 있는 말로** 보여 주는 사내 분석 도구입니다.
가장 중요한 기능은 **광고대행사 보고서 검증**: 대행사 보고서나 설명 글을 붙여넣으면 맞는 말 · 과장된 말 · 빠진 나쁜 소식 · 대행사에 물어볼 질문을 정리해 줍니다.

- 브랜드: 몽프루이(#E87530), 귤타민(#F59E0B) — 더 늘릴 수 있음
- 기술: Next.js 16 · React 19 · TypeScript · Tailwind 4 · Prisma 7 + PostgreSQL · Recharts · TanStack Table · OpenAI(선택)

> GitHub Pages(정적 호스팅)로는 실행되지 않습니다. DB 와 서버가 필요해서 Docker 나 Node 서버에 올려야 합니다.

## 빠르게 실행 (로컬)

```bash
cp .env.example .env          # AUTH_SECRET, CREDENTIAL_ENCRYPTION_KEY, ADMIN_PASSWORD 채우기
npm install                   # prisma generate 자동 실행
npm run db:deploy             # 표 만들기
npm run db:seed               # 관리자 · 브랜드 · 데모 데이터 (여러 번 실행해도 안전)
npm run dev                   # http://localhost:3000
npm run worker                # (선택) 네이버 자동 수집 worker
```

## Docker

```bash
cp .env.example .env   # 값 채우기
docker compose up -d --build
docker compose exec app npx tsx prisma/seed.ts
```

## 확인

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run test:e2e        # 시드된 DB 필요. 미리 설치된 Chromium 은 PW_CHROMIUM_PATH 로 지정
```

## 문서

| 문서 | 내용 |
| --- | --- |
| [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) | 무엇을 하는 앱인지, 메뉴별 기능 |
| [docs/PROGRESS.md](docs/PROGRESS.md) | 기능별 진행 상태 (솔직하게) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 구조 · 데이터 흐름 · 보안 |
| [docs/DATABASE.md](docs/DATABASE.md) | 표 설명 · 출처 우선순위 |
| [docs/API_INTEGRATION.md](docs/API_INTEGRATION.md) | 네이버 API 확인 내용 · 연결 방법 |
| [docs/METRICS.md](docs/METRICS.md) | 지표 공식 |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | 배포 |
| [docs/TESTING.md](docs/TESTING.md) | 테스트 |
| [docs/COSTS.md](docs/COSTS.md) | 운영 비용 항목 |
