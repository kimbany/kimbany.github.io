# 배포 — Firebase (App Hosting + Firestore)

GitHub Pages 같은 정적 호스팅에서는 동작하지 않습니다. 네이버 비밀키를 숨기고 1시간마다 자동 수집하려면 서버가 필요합니다.
그래서 **Firebase App Hosting(서버) + Firestore(데이터 저장소)** 를 씁니다.

> 2026-12-14 실제 프로젝트에 이 순서대로 배포해 동작을 확인했습니다. 참고한 것:
> - App Hosting 지역 목록에 서울 · 도쿄가 없어 **asia-east1 (대만)** 을 썼습니다. Firestore 는 서울.
> - 비밀값은 Cloud Shell 에서 `gcloud secrets create 이름 --data-file=-` 로 넣어도 됩니다 (무작위 값은 `openssl rand ... | tr -d '\n' |` 로 바로 전달).
> - 비밀번호를 `read -s` 로 넣으면 화면에 안 보여 오타가 나기 쉽습니다. 관리자 비밀번호를 잊으면 `adinsight-admin-password` 에 새 버전을 넣고 다시 배포한 뒤 그 비밀번호로 로그인하면 됩니다.
> - 백엔드 생성 화면에서는 "완료"(배포 없이)를 누르고, `grantaccess` 로 권한을 준 뒤 "출시 만들기"를 하면 첫 배포 실패가 없습니다.
> - 새 버전이 배포되는 사이에 열어 둔 화면에서 버튼을 누르면 "This page couldn't load" 가 날 수 있습니다. 새로고침하면 됩니다.
> - App Hosting 화면의 **지출 한도**(Cloud Run)로 실제 상한을 걸 수 있습니다. 넘으면 그달 말까지 사이트가 멈춥니다 (데이터는 유지).

## 요금제

- App Hosting 은 **Blaze(종량제)** 요금제에서만 켜집니다. 카드 등록이 필요하지만, 사내 몇 명이 쓰는 정도면 대부분 무료 한도 안입니다.
- 반드시 **예산 알림**을 걸어 두세요: Google Cloud 콘솔 → 결제 → 예산 및 알림 → 예: 월 5,000원.
- 자세한 항목은 [COSTS.md](COSTS.md).

## 처음 한 번 하는 일

### 1. Firebase 프로젝트 · Blaze
1. https://console.firebase.google.com 에서 프로젝트를 고르거나 새로 만듭니다.
2. 왼쪽 아래 요금제 → **Blaze** 로 업그레이드, 예산 알림 설정.

### 2. Firestore 만들기
콘솔 → 빌드 → Firestore Database → 데이터베이스 만들기
- 위치: **asia-northeast3 (서울)** — 나중에 바꿀 수 없습니다.
- 모드: 프로덕션 모드 (이 앱은 서버에서만 읽고 쓰므로 브라우저 접근은 모두 막습니다)

### 3. 규칙 · 색인 올리기
```bash
cd ad-insight
npx firebase login
npx firebase use --add          # 프로젝트 고르기 (.firebaserc 가 생깁니다)
npx firebase deploy --only firestore:rules,firestore:indexes
```
- `firestore.rules`: 브라우저 직접 접근 전부 차단
- `firestore.indexes.json`: 날짜 범위 조회용 복합 색인. 색인이 없거나 만드는 중이어도 앱은 동작합니다 (더 많이 읽어서 느려질 뿐, 로그에 안내가 남습니다).

### 4. 비밀값 넣기
각 명령을 실행하면 값을 물어봅니다. 값은 Google Secret Manager 에 저장되고 코드 · 깃허브에는 남지 않습니다.
```bash
npx firebase apphosting:secrets:set adinsight-auth-secret        # openssl rand -base64 48 결과
npx firebase apphosting:secrets:set adinsight-credential-key     # openssl rand -base64 32 결과 — 잃어버리면 네이버 키를 다시 넣어야 함. 따로 보관
npx firebase apphosting:secrets:set adinsight-admin-email        # 처음 관리자 이메일
npx firebase apphosting:secrets:set adinsight-admin-password     # 처음 관리자 비밀번호 (12자 이상 권장)
npx firebase apphosting:secrets:set adinsight-cron-secret        # openssl rand -hex 24 결과 — 6단계에서도 씀
```

### 5. App Hosting 백엔드 만들기 (깃허브 연결)
콘솔 → 빌드 → App Hosting → 시작하기
- 저장소: `kimbany/kimbany.github.io`
- 앱 루트 디렉터리: **`ad-insight`**
- 배포 브랜치: 운영할 브랜치 (예: `main`)
- 지역: `asia-east1` 등 가까운 곳 (App Hosting 지역 목록에서 선택)

같은 일을 명령으로:
```bash
npx firebase apphosting:backends:create --backend ad-insight --root-dir ad-insight
npx firebase apphosting:secrets:grantaccess adinsight-auth-secret,adinsight-credential-key,adinsight-admin-email,adinsight-admin-password,adinsight-cron-secret --backend ad-insight
```
그 뒤로는 그 브랜치에 커밋이 올라가면 자동으로 다시 배포됩니다. 설정은 `apphosting.yaml` (최대 2대 · 안 쓰면 0대).

### 6. 1시간마다 자동 수집 (Cloud Scheduler)
App Hosting 은 계속 켜져 있는 서버가 아니라서, 1시간마다 `/api/cron/sync` 를 불러 깨웁니다.
Google Cloud 콘솔 → Cloud Scheduler → 작업 만들기, 또는 Cloud Shell 에서:
```bash
gcloud scheduler jobs create http adinsight-sync \
  --location=asia-northeast3 \
  --schedule="7 * * * *" --time-zone="Asia/Seoul" \
  --uri="https://<App Hosting 주소>/api/cron/sync" \
  --http-method=POST \
  --headers="x-cron-secret=<4단계 adinsight-cron-secret 값>" \
  --attempt-deadline=320s
```
- 헤더 값이 틀리면 401 로 거절합니다.
- 한 번 부르면 대기 중인 수집을 최대 4분 실행하고, 끝나면 최근 7일 알림 점검까지 합니다. 결과: `{"ok":true,"scheduled":n,"ran":n}`
- 네이버 API 키를 아직 안 넣었다면 할 일이 없어서 `scheduled:0` 입니다 (정상).

### 6-1. 고정 IP (스마트스토어 API 를 쓸 때만)
네이버 커머스API센터는 애플리케이션 등록 때 **API 호출 IP** 를 필수로 받습니다. App Hosting 서버는 나가는 주소가 바뀌므로,
나가는 요청을 VPC → Cloud NAT(고정 IP)로 보냅니다 (`apphosting.yaml` 의 `vpcAccess`). 비용은 [COSTS.md](COSTS.md).
**아래를 먼저 실행한 뒤** `vpcAccess` 가 든 버전을 배포해야 합니다 (네트워크가 없으면 배포 실패).
```bash
gcloud services enable compute.googleapis.com
gcloud compute networks describe default >/dev/null 2>&1 || gcloud compute networks create default --subnet-mode=auto
gcloud compute networks subnets update default --region=asia-east1 --enable-private-ip-google-access
gcloud compute addresses create adinsight-ip --region=asia-east1
gcloud compute routers create adinsight-router --network=default --region=asia-east1
gcloud compute routers nats create adinsight-nat --router=adinsight-router --region=asia-east1 --nat-all-subnet-ip-ranges --nat-external-ip-pool=adinsight-ip
gcloud compute addresses describe adinsight-ip --region=asia-east1 --format="value(address)"   # 이 주소를 커머스API센터에 등록
```
- 구글 서비스(Firestore 등)는 비공개 구글 액세스로 NAT 를 거치지 않습니다.
- 확인: 설정 → API 연결에서 커머스 "연결 테스트"가 통과하면 고정 IP 로 나가고 있는 것입니다.

### 7. 첫 로그인
App Hosting 주소로 들어가 4단계의 관리자 이메일 · 비밀번호로 로그인합니다.
Firestore 가 비어 있으면 **첫 로그인 때 자동으로** 회사 · 브랜드 2개 · 관리자 · 기본 알림 규칙을 만듭니다 (`APP_MODE=demo` 이면 데모 숫자도).
실제 데이터만 보려면 `apphosting.yaml` 의 `APP_MODE` 를 `live` 로 바꿔 커밋하세요 (2026-12-14 live 로 전환).
`live` 로 바뀐 뒤 처음 `/api/cron/sync` 가 불릴 때 데모 데이터(source=DEMO · 샘플 대행사 보고서 · 그때까지의 알림 · AI 분석 캐시)를 **한 번만** 지웁니다 (`src/lib/db/purge-demo.ts`, 감사 기록 `DEMO_PURGED`). API · 업로드 · 직접 입력 데이터와 계정 · 브랜드 · 설정은 그대로입니다.

## 안 될 때

| 증상 | 확인할 것 |
| --- | --- |
| 로그에 `PERMISSION_DENIED` (Firestore) | App Hosting 서비스 계정(`firebase-app-hosting-compute@프로젝트.iam.gserviceaccount.com`)에 IAM 역할 **Cloud Datastore 사용자** 추가 |
| 로그에 "Firestore 색인이 없어요" | 3단계 `firestore:indexes` 배포. 색인 만들기는 몇 분 걸립니다 |
| 로그인 화면에서 계속 실패 | 4단계 비밀값 이름 · `grantaccess` 실행 여부 |
| 자동 수집이 안 돎 | Cloud Scheduler 실행 기록, 헤더 값, 주소 끝 `/api/cron/sync` |

## 내 컴퓨터에서

```bash
npm run emulator     # Firestore 에뮬레이터 (Java 필요, 127.0.0.1:8085)
npm run db:seed      # 다른 창에서. 데모 데이터 넣기 (여러 번 해도 안전)
npm run dev
```

## 운영 체크
- `CREDENTIAL_ENCRYPTION_KEY`(adinsight-credential-key)를 잃으면 저장된 네이버 인증정보를 다시 입력해야 합니다.
- 상태 확인: `GET /api/health`
- 백업: Firestore 콘솔 → 백업(예약 백업) 또는 `gcloud firestore export gs://버킷` (저장 비용이 조금 듭니다)
- 저장 묶음(`$transaction`)은 Firestore 에서 한 번에 처리되지 않고 순서대로 저장됩니다. 중간에 실패하면 앞부분만 저장될 수 있습니다 (업로드는 다시 올리면 덮어씀).
