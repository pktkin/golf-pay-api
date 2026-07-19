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

로컬 PC(Docker + Cloudflare Tunnel)에서 상시 운영 중. 자동배포 없음 - `main`에
push한 뒤 `./deploy.sh` 실행 (uncommitted 변경 있으면 중단, `main` 최신화 →
이미지 재빌드/재시작 → 헬스체크 → 원래 브랜치로 복귀).
