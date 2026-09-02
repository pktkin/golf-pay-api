# golf-pay-api

## 커밋 메시지 규칙

형식: `type: subject` + 빈 줄 + 설명(간단히)

```
fix: 골프존 라운드 목록 API 경로 수정

골프존이 API를 /v1/dotcom/ 하위로 옮겨서 기존 경로가 404 남. API_BASE만 변경.
```

- `type`: `feat`(기능 추가), `fix`(버그 수정), `refactor`(동작 변화 없는 구조 개선), `docs`(문서), `chore`(설정/잡일), `style`(포맷팅), `test`(테스트), `perf`(성능) 중 선택
- `subject`, 설명: 한글로 작성
- 설명은 "무엇을 바꿨는지"보다 "왜 바꿨는지" 위주로 1~3줄

## 브랜치 전략

- `main`: 배포용
- `dev`: 개발용, 이 브랜치에서 작업 후 `main`으로 merge

## 배포

Google Cloud Run(`asia-northeast1`)에서 운영 중, `https://api.golfpay.store`로 커스텀 도메인 연결됨.
자동배포 없음 - `main`에 push한 뒤 `./deploy-cloudrun.sh` 실행 (uncommitted 변경 있으면 중단,
`main` 최신화 → `.env` 기반 환경변수 파일 생성 → `gcloud run deploy --source .`로 Cloud Build가
이미지 빌드/배포 → 헬스체크 → 원래 브랜치로 복귀).

기존 로컬 PC(Docker + Cloudflare Tunnel) 운영 방식은 Cloud Run으로 완전히 이전 완료 -
`deploy.sh`, `docker-compose.yml`, `nginx.conf`는 삭제됨. `Dockerfile`은 Cloud Run
빌드(`gcloud run deploy --source .`)에 계속 사용되므로 유지.
