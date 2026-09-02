#!/usr/bin/env bash
# main 브랜치 최신 코드로 Cloud Run 서비스(golf-pay-api)를 재배포한다.
set -e

SERVICE="golf-pay-api"
REGION="asia-northeast1"
ENVFILE="$(mktemp)"

PREV_BRANCH=$(git rev-parse --abbrev-ref HEAD)

if [ -n "$(git status --porcelain)" ]; then
  echo "커밋 안 된 변경사항이 있습니다. 먼저 커밋하거나 정리한 뒤 다시 실행해주세요."
  exit 1
fi

echo "== main으로 전환 및 최신화 =="
git checkout main
git pull origin main

echo "== .env -> Cloud Run 환경변수 파일 생성 =="
{
  echo "NODE_ENV: production"
  grep -E '^(CORS_ORIGIN|GOLFZONE_LOGIN_URL|GOLFZONE_ID_[0-9]+|GOLFZONE_PW_[0-9]+|SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY)=' .env |
    while IFS='=' read -r key value; do
      printf '%s: %s\n' "$key" "$(printf '%s' "$value" | sed "s/'/''/g;s/^/'/;s/$/'/")"
    done
} > "$ENVFILE"

echo "== Cloud Run 배포 (Cloud Build로 소스에서 이미지 빌드) =="
gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --port 4000 \
  --memory 1Gi \
  --cpu 1 \
  --env-vars-file "$ENVFILE"

rm -f "$ENVFILE"

echo "== 헬스체크 =="
sleep 2
if curl -sf https://api.golfpay.store/api/v1/health > /dev/null; then
  echo "배포 성공"
else
  echo "헬스체크 실패 - gcloud run services logs read $SERVICE --region $REGION 로 확인해주세요"
fi

if [ "$PREV_BRANCH" != "main" ]; then
  echo "== $PREV_BRANCH 브랜치로 복귀 =="
  git checkout "$PREV_BRANCH"
fi
