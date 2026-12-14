# 배포

GitHub Pages 같은 정적 호스팅에서는 동작하지 않습니다 (DB · 서버 필요).

## Docker (권장)
```bash
cp .env.example .env      # AUTH_SECRET, CREDENTIAL_ENCRYPTION_KEY, ADMIN_PASSWORD, (POSTGRES_PASSWORD)
docker compose up -d --build
docker compose exec app npx tsx prisma/seed.ts   # 처음 한 번 (다시 해도 안전)
```
- `app`: 시작할 때 `prisma migrate deploy` 후 서버 실행 (3000번 포트)
- `worker`: 네이버 수집 (SYNC_INTERVAL_MINUTES, 기본 60분)
- `db`: PostgreSQL 16, 데이터는 `pgdata` 볼륨

## 직접 Node 서버
```bash
npm ci && npm run db:deploy && npm run db:seed && npm run build
node .next/standalone/server.js    # .next/static 을 .next/standalone/.next/static 으로 복사 필요
npm run worker
```

## 운영 체크
- `APP_MODE=live` 로 바꾸면 데모 숫자가 빠집니다.
- `CREDENTIAL_ENCRYPTION_KEY` 를 잃으면 저장된 네이버 인증정보를 다시 입력해야 합니다. 따로 보관하세요.
- HTTPS 뒤에서 운영하세요 (세션 쿠키는 production 에서 Secure).
- 상태 확인: `GET /api/health`
- 백업: PostgreSQL 덤프 (`pg_dump`) 정기 실행
