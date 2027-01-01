#!/bin/sh
# Creates .env and judge0.conf with random secrets for a new host.
# Usage: infrastructure/init-env.sh https://oj.example.com
set -eu
cd "$(dirname "$0")/.."

site_url=${1:-}
case $site_url in
http://?* | https://?*) ;;
*)
  echo "Usage: $0 <site URL, e.g. https://oj.example.com>" >&2
  exit 1
  ;;
esac
case ${site_url#*://} in
*/*)
  echo "The site URL must not have a path or trailing slash." >&2
  exit 1
  ;;
esac

judge0_conf=infrastructure/judge0/judge0.conf
for file in .env "$judge0_conf"; do
  if [ -e "$file" ]; then
    echo "$file already exists; nothing was changed." >&2
    exit 1
  fi
done

umask 077
secret() { openssl rand -hex 32; }
# fill <file> <key> <value>
fill() {
  grep -q "^$2=" "$1"
  sed "s|^$2=.*|$2=$3|" "$1" >"$1.tmp"
  mv "$1.tmp" "$1"
}

judge0_key=$(secret)
cp .env.example .env
fill .env SITE_URL "$site_url"
fill .env COMPOSE_FILE compose.yaml:compose.judge0.yaml
fill .env JUDGE0_API_KEY "$judge0_key"
for key in MONGO_INITDB_ROOT_PASSWORD MONGO_APP_PASSWORD REDIS_PASSWORD \
  MINIO_ROOT_PASSWORD JWT_ACCESS_SECRET; do
  fill .env "$key" "$(secret)"
done

cp "$judge0_conf.example" "$judge0_conf"
fill "$judge0_conf" AUTHN_TOKEN "$judge0_key"
fill "$judge0_conf" REDIS_PASSWORD "$(secret)"
fill "$judge0_conf" POSTGRES_PASSWORD "$(secret)"
# The Judge0 image reads this file as its own user.
chmod 644 "$judge0_conf"

echo "Created .env and $judge0_conf. Next: docker compose up -d --build"
