#!/usr/bin/env bash
# Runs the stack of prod on this machine with the files of prod (S13.13): the app with the
# rights of docker-compose.yml, the proxy of infra/edge, a MongoDB instead of Atlas.
#   docker build -t ghcr.io/bgrmv/sfl:smoke . && scripts/containers-smoke.sh
# It takes the names of prod, so it refuses to run where prod is.
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE=ghcr.io/bgrmv/sfl:smoke
SITE=http://sfl.smoke
VOLUMES=(sfl-prod_media sfl-prod_backups edge_caddy_data edge_caddy_config)
NETWORKS=(edge sfl-prod-proxy)

for name in "${VOLUMES[@]}"; do
  if docker volume inspect "$name" >/dev/null 2>&1; then
    echo "The volume $name exists: is this the server? Nothing was done." >&2
    exit 1
  fi
done
for name in "${NETWORKS[@]}"; do
  if docker network inspect "$name" >/dev/null 2>&1; then
    echo "The network $name exists: is this the server? Nothing was done." >&2
    exit 1
  fi
done

dir=$(mktemp -d)
app() { (cd "$dir/app" && docker compose -f docker-compose.yml -f smoke.yml "$@"); }
edge() { (cd "$dir/edge" && docker compose -f docker-compose.yml -f smoke.yml "$@"); }
finish() {
  code=$?
  if [ "$code" != 0 ]; then
    app logs --tail=40 || true
    edge logs --tail=20 || true
  fi
  app down -v >/dev/null 2>&1 || true
  edge down -v >/dev/null 2>&1 || true
  docker volume rm "${VOLUMES[@]}" >/dev/null 2>&1 || true
  docker network rm "${NETWORKS[@]}" >/dev/null 2>&1 || true
  rm -rf "$dir"
  exit "$code"
}
trap finish EXIT

mkdir -p "$dir/app" "$dir/edge/sites"
cp docker-compose.yml "$dir/app/"
cp infra/edge/docker-compose.yml infra/edge/Caddyfile "$dir/edge/"
cp deploy/caddy/sfl.caddy "$dir/edge/sites/"
chmod 755 "$dir" "$dir/edge" "$dir/edge/sites"
chmod 644 "$dir/edge/Caddyfile" "$dir/edge/sites/sfl.caddy"

printf 'SFL_DOMAIN=%s\nACME_EMAIL=smoke@example.com\n' "$SITE" >"$dir/edge/.env"
cat >"$dir/edge/smoke.yml" <<'YML'
services:
  caddy:
    ports: !reset []
    networks:
      edge:
        aliases: [sfl.smoke]
YML
cat >"$dir/app/.env" <<ENV
SFL_ENV=prod
SFL_TAG=smoke
STAGE=production
CLIENT_HOSTNAME=$SITE
CLIENT_PORT=443
DATABASE_URL=mongodb://mongo:27017/?replicaSet=rs0
DATABASE_DB=smoke
ACCESS_TOKEN_SECRET=$(head -c 48 /dev/urandom | base64 | tr -d '\n')
REFRESH_TOKEN_SECRET=$(head -c 48 /dev/urandom | base64 | tr -d '\n')
BACKUP_ENABLED=true
ENV
cat >"$dir/app/smoke.yml" <<'YML'
services:
  app:
    depends_on:
      mongo:
        condition: service_healthy
  mongo:
    image: mirror.gcr.io/library/mongo:8.0
    command: [--replSet, rs0, --bind_ip_all]
    healthcheck:
      test:
        - CMD
        - mongosh
        - --quiet
        - --eval
        - "try { rs.status() } catch { rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'mongo:27017' }] }) }; if (!db.hello().isWritablePrimary) quit(1)"
      interval: 2s
      timeout: 10s
      retries: 30
YML

echo '--- start, in the order of the deploy'
for name in "${NETWORKS[@]}"; do docker network create "$name" >/dev/null; done
docker volume create sfl-prod_media >/dev/null
docker volume create sfl-prod_backups >/dev/null
edge run --rm -T --no-deps caddy caddy validate --config /etc/caddy/Caddyfile
edge up -d --wait --wait-timeout 60
app up -d --wait --wait-timeout 120
edge exec -T caddy caddy reload --config /etc/caddy/Caddyfile

echo '--- the app writes where it has to, and nowhere else'
app exec -T app node -e "
const fs = require('node:fs');
const assert = require('node:assert');
const status = fs.readFileSync('/proc/self/status', 'utf8');
assert.match(status, /CapBnd:\s+0+\n/);
assert.match(status, /NoNewPrivs:\s+1\n/);
for (const dir of ['/tmp', '/app/server-nest/logs', '/data/media', '/data/backups']) {
  fs.writeFileSync(dir + '/smoke', 'x');
  fs.unlinkSync(dir + '/smoke');
}
for (const dir of ['/app/server-nest', '/app/server-nest/dist', '/usr/local/bin', '/home/node'])
  assert.throws(() => fs.writeFileSync(dir + '/smoke', 'x'), /EROFS|EACCES/);
const sharp = require('sharp');
sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#a33' } })
  .webp().toFile('/data/media/smoke.webp')
  .then(() => { fs.unlinkSync('/data/media/smoke.webp'); console.log('ok'); });
"

echo '--- the dump at the start is written'
for _ in $(seq 1 20); do
  dumps=$(app exec -T app sh -c 'ls /data/backups | grep -v "\.part" | wc -l' | tr -d '\r ')
  [ "$dumps" -gt 0 ] && break
  sleep 1
done
[ "$dumps" -gt 0 ] && echo ok

echo '--- another project of the server'
address=$(docker inspect -f '{{(index .NetworkSettings.Networks "sfl-prod-proxy").IPAddress}}' sfl-prod-app-1)
docker run --rm --network edge "$IMAGE" node -e "
const assert = require('node:assert');
const get = (url, headers = {}) => fetch(url, {
  headers, redirect: 'manual', signal: AbortSignal.timeout(3000),
});
(async () => {
  for (const host of ['sfl-prod-app', '$address'])
    await assert.rejects(get('http://' + host + ':3001/rest/version'), host);
  assert.equal((await get('$SITE/rest/version')).status, 200);
  const page = await (await get('$SITE/')).text();
  assert.ok(page.includes('content=\"$SITE/rest/previews/default\"'), 'no preview in the page');
  // Without its fonts the picture is drawn too, but empty and under 5 KB (S10.78)
  const picture = await get('$SITE/rest/previews/default');
  assert.equal(picture.headers.get('content-type'), 'image/png');
  assert.ok((await picture.arrayBuffer()).byteLength > 10_000, 'a picture without text');
  console.log('ok');
})();
"
echo 'All good'
