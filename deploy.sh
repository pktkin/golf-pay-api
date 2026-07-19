#!/usr/bin/env bash
# main 브랜치 최신 코드로 로컬 Docker 컨테이너를 재빌드/재시작한다.
set -e

PREV_BRANCH=$(git rev-parse --abbrev-ref HEAD)

if [ -n "$(git status --porcelain)" ]; then
  echo "커밋 안 된 변경사항이 있습니다. 먼저 커밋하거나 정리한 뒤 다시 실행해주세요."
  exit 1
fi

echo "== main으로 전환 및 최신화 =="
git checkout main
git pull origin main

echo "== 이미지 재빌드 + 컨테이너 재시작 =="
docker compose up -d --build golf-pay-api

echo "== 헬스체크 =="
sleep 2
if curl -sf https://api.golfpay.store/api/v1/health > /dev/null; then
  echo "배포 성공"
else
  echo "헬스체크 실패 - docker logs golf-pay-api 로 확인해주세요"
fi

if [ "$PREV_BRANCH" != "main" ]; then
  echo "== $PREV_BRANCH 브랜치로 복귀 =="
  git checkout "$PREV_BRANCH"
fi
