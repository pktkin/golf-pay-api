# golf-pay-api

스크린골프 모임(홀덤/노래방/당구 등 부대 게임 포함) 내기 정산 API 서버.
골프존 "나의기록실"에서 그룹 멤버들의 라운드 스코어를 자동으로 가져와 코인/금액을 계산하고, 정산 내역을 저장·조회한다.

## 기술 스택

- **Runtime / Language**: Node.js, TypeScript 5
- **Framework**: NestJS 11 (Express 플랫폼)
- **DB**: Supabase (PostgreSQL) — `@supabase/supabase-js`
- **크롤링**: Puppeteer (골프존 로그인 및 라운드 기록 스크래핑)
- **검증/변환**: class-validator, class-transformer
- **미들웨어**: Helmet(보안 헤더), Morgan(로깅), CORS
- **개발 도구**: ts-node-dev (핫 리로드)

## 주요 기능

- 골프존 계정으로 로그인하여 그룹(가족/모임) 멤버들의 라운드 기록 조회 (`GET /rounds`)
- 선택한 라운드 기준으로 골프 코인/정산 금액 미리 계산 (`POST /calculate`)
  - 버디더블: 어떤 홀에서든 누군가 버디 이하를 기록하면 해당 홀은 전원 스코어 2배
  - 더블파 페널티: 기준타수의 2배 이상 스코어를 기록한 홀은 본인 스코어 2배
- 홀덤/노래방/당구/기타 수동 조정값을 합산해 최종 정산 내역 저장 (`POST /history`)
- 정산 내역 목록/상세 조회 및 삭제 (`GET /history`, `GET /history/:id`, `DELETE /history/:id`)
- 참가자별 누적 정산 통계 (`GET /statistics`)
- 다음 게임 참고용 코스별 메모 (정산 저장 시 `courseNotes`로 같이 남기거나 `/course-notes`에서 따로 관리)
- 헬스체크 (`GET /health`)

## 프로젝트 구조

```
src/
  calculate/     정산 미리보기 (저장 없이 계산만)
  course-notes/  코스별 메모 (다음 게임 참고용)
  history/       정산 내역 저장/조회/삭제 (Supabase)
  rounds/        골프존 라운드 기록 크롤링
  settlement/    코인/금액 계산 로직
  statistics/    참가자별 누적 통계
  health/        헬스체크
  supabase/      Supabase 클라이언트 모듈
  common/        전역 필터/인터셉터
  config/        환경 변수 로딩
  types/         공용 타입 정의
supabase/
  schema.sql     DB 스키마
http/
  api.http       API 요청 예시 (REST Client)
```

## 시작하기

### 1. 의존성 설치

```bash
npm install
```

### 2. 환경 변수 설정

`.env.example`을 복사해 `.env` 생성 후 값 채우기.

```bash
cp .env.example .env
```

| 변수 | 설명 |
| --- | --- |
| `NODE_ENV` | `development` / `production` |
| `PORT` | 서버 포트 (기본 4000) |
| `CORS_ORIGIN` | 허용할 프론트엔드 origin |
| `GOLFZONE_LOGIN_URL` | 골프존 로그인 페이지 URL |
| `GOLFZONE_ID_N` / `GOLFZONE_PW_N` | 그룹 멤버 골프존 계정 (1부터 순번대로, 여러 개 등록 가능) |
| `SUPABASE_URL` | Supabase 프로젝트 URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase 서비스 롤 키 (백엔드 전용, 절대 프론트엔드 노출 금지) |

### 3. 개발 서버 실행

```bash
npm run dev
```

### 4. 빌드 및 실행

```bash
npm run build
npm start
```

## API

기본 prefix: `/api/v1`

| Method | Path | 설명 |
| --- | --- | --- |
| GET | `/health` | 헬스체크 |
| GET | `/rounds` | 그룹 멤버 골프존 라운드 기록 조회 |
| POST | `/calculate` | 정산 금액 미리 계산 (저장 안 함) |
| POST | `/history` | 정산 내역 저장 |
| GET | `/history` | 정산 내역 목록 조회 |
| GET | `/history/:id` | 정산 내역 상세 조회 |
| DELETE | `/history/:id` | 정산 내역 삭제 |
| GET | `/statistics` | 참가자별 누적 정산 통계 |
| GET | `/course-notes?courseName=` | 코스 메모 목록 (최신순, courseName 생략 시 전체) |
| POST | `/course-notes` | 코스 메모 추가 |
| PATCH | `/course-notes/:id` | 코스 메모 수정 |
| DELETE | `/course-notes/:id` | 코스 메모 삭제 |

요청 예시는 `http/api.http` 참고.

## 배포 (Google Cloud Run)

`https://api.golfpay.store` — Cloud Run(도쿄, `asia-northeast1`)에 배포되어 있다.

- 최초 1회: GCP 프로젝트 생성/결제 연결, Cloud Run·Artifact Registry·Cloud Build API 활성화, `gcloud beta run domain-mappings create`로 커스텀 도메인 연결 (완료됨).
- 코드 수정 후 반영: `main`에 push 한 뒤 아래 실행.

```bash
./deploy-cloudrun.sh
```

uncommitted 변경 있으면 중단, `main` 최신화 → `.env` 값으로 Cloud Run 환경변수 구성 → `gcloud run deploy --source .`로 Cloud Build가 `Dockerfile` 기준 이미지 빌드/배포 → 헬스체크 → 원래 브랜치로 복귀. `PORT`는 Cloud Run이 자동 주입하므로 `.env`의 `PORT`는 무시된다.

기존에는 로컬 PC(Docker + Cloudflare Tunnel + nginx)에서 상시 운영했으나 Cloud Run으로 이전 완료.
