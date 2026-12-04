#!/usr/bin/env bash
# MCC Exclusive'i VoidPanel sunucusuna kurar ya da günceller (aynı komut).
#   Kullanım: ./deploy/sunucu-kur.sh [alan-adı]        (varsayılan: mcc.voidsoft.com.tr)
#   SSH hedefi SSH_HOST ile değiştirilebilir (varsayılan: voidsoft, ~/.ssh/config'teki kayıt).
#
# Sunucuda kurulan yapı:
#   mcc-db  : mariadb:11.4, veri Docker volume'ünde (vp-mcc-db) -> panelin gece yedeğine girer
#   mcc     : bu projenin imajı (kaynak kod imajda YOK; pkg ile derlenmiş tek dosya)
#             görseller /srv/mcc/uploads, yerel yedekler /srv/mcc/backups (klasör bağlama:
#             panel yedeği sadece volume aldığı için 150 MB'lık görseller Telegram yedeğini şişirmez;
#             görsellerin yedeğini sitenin kendi Drive yedeği alır)
#   ikisi de voidpanel.managed=1 etiketli -> panelde görünür; port sadece 127.0.0.1'e, dışarıya Caddy açar
#   ayarlar /etc/mcc/mcc.env ve /etc/mcc/db.env (0600; ilk kurulumda rastgele şifrelerle üretilir)
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${1:-mcc.voidsoft.com.tr}"
SSH_HOST="${SSH_HOST:-voidsoft}"
if [[ ! "$HOST" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ ]]; then
  echo "geçersiz alan adı: $HOST" >&2; exit 1
fi

echo "==> paketleniyor"
tmp=$(mktemp)
tar -czf "$tmp" --exclude=public/uploads Dockerfile .dockerignore package.json package-lock.json app.js src views public
scp -q "$tmp" "$SSH_HOST:/tmp/mcc-build.tgz"
rm -f "$tmp"

echo "==> sunucuda derleniyor ve kuruluyor"
ssh "$SSH_HOST" HOST="$HOST" 'bash -s' <<'REMOTE'
set -euo pipefail
b=/tmp/mcc-build
rm -rf "$b"; mkdir -p "$b"
tar -xzf /tmp/mcc-build.tgz -C "$b"; rm -f /tmp/mcc-build.tgz
docker build -q -t mcc-app:latest "$b" >/dev/null
rm -rf "$b"   # kaynak kod sunucuda kalmasın
echo "imaj hazır: mcc-app:latest"

mkdir -p /etc/mcc /srv/mcc/uploads /srv/mcc/backups
chown 10001 /srv/mcc/uploads /srv/mcc/backups
if [ ! -f /etc/mcc/mcc.env ]; then
  (
    umask 077
    dbpass=$(openssl rand -hex 24); rootpass=$(openssl rand -hex 24); secret=$(openssl rand -hex 48)
    printf 'MARIADB_ROOT_PASSWORD=%s\nMARIADB_DATABASE=mobilya_showcase\nMARIADB_USER=mcc\nMARIADB_PASSWORD=%s\n' \
      "$rootpass" "$dbpass" > /etc/mcc/db.env
    printf 'NODE_ENV=production\nPORT=3000\nDB_HOST=mcc-db\nDB_PORT=3306\nDB_NAME=mobilya_showcase\nDB_USER=mcc\nDB_PASSWORD=%s\nSESSION_SECRET=%s\nAPP_URL=https://%s\nCOOKIE_SECURE=true\nTRUST_PROXY=uniquelocal\n' \
      "$dbpass" "$secret" "$HOST" > /etc/mcc/mcc.env
  )
  echo "ayarlar üretildi: /etc/mcc (0600)"
fi

docker network inspect mcc-net >/dev/null 2>&1 || docker network create mcc-net >/dev/null

if ! docker inspect mcc-db >/dev/null 2>&1; then
  docker run -d --name mcc-db --label voidpanel.managed=1 --restart unless-stopped --network mcc-net \
    --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \
    --env-file /etc/mcc/db.env -v vp-mcc-db:/var/lib/mysql \
    --health-cmd "healthcheck.sh --connect --innodb_initialized" --health-interval 10s --health-retries 10 \
    mariadb:11.4 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci --innodb-buffer-pool-size=128M >/dev/null
  echo "veritabanı konteyneri kuruldu: mcc-db"
fi
for i in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' mcc-db)" = healthy ] && break
  sleep 2
done
[ "$(docker inspect -f '{{.State.Health.Status}}' mcc-db)" = healthy ] || { echo "veritabanı hazır olmadı" >&2; docker logs --tail 30 mcc-db >&2; exit 1; }

port=""
if docker inspect mcc >/dev/null 2>&1; then
  port=$(docker port mcc 3000 | head -1 | sed 's/.*://')
  docker rm -f mcc >/dev/null
fi
if [ -z "$port" ]; then
  for p in $(seq 20000 29999); do
    if ! ss -ltn | grep -q ":$p " && ! docker ps -a --format '{{.Ports}}' | grep -q ":$p->"; then port=$p; break; fi
  done
fi
docker run -d --name mcc --label voidpanel.managed=1 --restart unless-stopped --network mcc-net \
  --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \
  --env-file /etc/mcc/mcc.env -p "127.0.0.1:$port:3000" \
  -v /srv/mcc/uploads:/app/public/uploads -v /srv/mcc/backups:/app/backups \
  mcc-app:latest >/dev/null
code=000
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "127.0.0.1:$port/" || true)
  [ "$code" = 200 ] && break
  sleep 2
done
echo "site: 127.0.0.1:$port -> $code"
[ "$code" = 200 ] || { docker logs --tail 40 mcc >&2; exit 1; }

python3 - "$HOST" "$port" <<'PY'
import json, sys, datetime, os
host, port = sys.argv[1], sys.argv[2]
p = "/var/lib/voidpanel/domains.json"
lst = json.load(open(p)) if os.path.exists(p) else []
up = "127.0.0.1:" + port
for d in lst:
    if d["host"] == host:
        if d.get("upstream") == up and d.get("app") == "mcc":
            sys.exit(0)
        d.update({"kind": "app", "app": "mcc", "upstream": up})
        break
else:
    lst.append({"host": host, "kind": "app", "app": "mcc", "upstream": up,
                "created": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")})
tmp = p + ".tmp"
json.dump(lst, open(tmp, "w"), indent=2); os.chmod(tmp, 0o600); os.replace(tmp, p)
print("alan adı kaydedildi:", host)
open("/tmp/vp-restart", "w").write("1")
PY
if [ -f /tmp/vp-restart ]; then
  rm -f /tmp/vp-restart
  systemctl restart voidpanel; sleep 3
  echo "panel yeniden başlatıldı (Caddy ayarı + SSL)"
fi
docker image prune -f >/dev/null
REMOTE
echo "==> bitti: https://$HOST"
