#!/usr/bin/env bash
# Starts a built image as the server does and asks it (S7.1): with the variables of
# server-nest/.env.example it comes up, and /rest/health follows the database.
# Usage: bash scripts/image-smoke.sh <image>. Needs Docker; everything it starts is removed.
set -euo pipefail

IMAGE=${1:?usage: image-smoke.sh <image>}
# Docker Hub refuses the runners of GitHub at times, this is its mirror
MONGO_IMAGE=${MONGO_IMAGE:-mirror.gcr.io/library/mongo:7.0}
RUN=sfl-smoke-$$
ENV_EXAMPLE=$(dirname "$0")/../server-nest/.env.example

cleanup() {
  docker rm -f "$RUN-app" "$RUN-db" >/dev/null 2>&1 || true
  docker network rm "$RUN" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "FAIL: $1" >&2
  docker logs --tail=50 "$RUN-app" >&2 || true
  exit 1
}

docker network create "$RUN" >/dev/null
docker run -d --name "$RUN-db" --network "$RUN" "$MONGO_IMAGE" >/dev/null

# The example leaves the required values empty; the ones below win over the file
docker run -d --name "$RUN-app" --network "$RUN" -p 127.0.0.1::3001 \
  --env-file "$ENV_EXAMPLE" \
  -e STAGE=production -e PORT=3001 \
  -e DATABASE_URL="mongodb://$RUN-db:27017" -e DATABASE_DB=sfl \
  -e CLIENT_HOSTNAME=https://sfl.example -e CLIENT_PORT=443 \
  -e ACCESS_TOKEN_SECRET="$(openssl rand -hex 32)" \
  -e REFRESH_TOKEN_SECRET="$(openssl rand -hex 32)" \
  -e MEDIA_DIR=/data/media \
  "$IMAGE" >/dev/null
URL=http://$(docker port "$RUN-app" 3001/tcp)

# Prints the status of an answer and keeps its body; 000: no answer
BODY=$(mktemp)
ask() { curl -s -m 10 -o "$BODY" -w '%{http_code}' "$URL$1" || true; }

wait_healthy() {
  local state
  for _ in $(seq 60); do
    state=$(docker inspect -f '{{.State.Status}} {{.State.Health.Status}}' "$RUN-app")
    [ "$state" = 'running healthy' ] && return
    [ "${state%% *}" = running ] || fail "the container stopped: $state"
    sleep 1
  done
  fail "not healthy in 60 s: $state"
}

wait_healthy
[ "$(docker exec "$RUN-app" id -u)" != 0 ] || fail 'the app runs as root'

[ "$(ask /rest/health)" = 200 ] || fail "/rest/health: $(cat "$BODY")"
[ "$(cat "$BODY")" = '{"ok":true,"data":{"status":"ok"}}' ] || fail "/rest/health: $(cat "$BODY")"
[ "$(ask /)" = 200 ] && grep -q '<sfl-root' "$BODY" || fail 'the page of the site is not in the image'
[ "$(ask /manifest.webmanifest)" = 200 ] && grep -q '"short_name"' "$BODY" || fail 'the manifest is not in the image'

docker stop -t 5 "$RUN-db" >/dev/null
[ "$(ask /rest/health)" = 503 ] || fail "/rest/health without the database: $(cat "$BODY")"
[ "$(ask /rest/version)" = 200 ] || fail 'the app does not live without the database'

echo 'OK: the image starts, /rest/health follows the database'
