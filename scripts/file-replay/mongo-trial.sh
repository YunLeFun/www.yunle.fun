#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
python3 -B "$here/check-reopen.py"
work=$(mktemp -d)
name="ylf-file-bson-$(openssl rand -hex 8)"
image=mongo:8.0@sha256:9441accde1ef1963cd2c03f8b375d0e68fd0eec1ee087fb5735a4a688023e4f4
cleanup() {
  docker rm -fv "$name" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
docker run -d --pull=missing --name "$name" --memory=780m --memory-swap=780m --pids-limit=160 \
  --tmpfs /data/db:rw,size=320m -p 127.0.0.1::27017 "$image" mongod --replSet fileReplay --bind_ip_all --oplogSize 32 --wiredTigerCacheSizeGB 0.25 --wiredTigerEngineConfigString 'log=(file_max=16MB)' >/dev/null
for ((i=0; i<50; i++)); do
  if docker exec "$name" mongosh --quiet --eval 'db.adminCommand({ping:1}).ok' >/dev/null 2>&1; then break; fi
  sleep .3
done
docker exec "$name" mongosh --quiet --eval 'rs.initiate({_id:"fileReplay",members:[{_id:0,host:"localhost:27017"}]})' >/dev/null
for ((i=0; i<50; i++)); do
  if docker exec "$name" mongosh --quiet --eval 'quit(db.hello().isWritablePrimary ? 0 : 1)' >/dev/null 2>&1; then break; fi
  sleep .3
done
if ! node -e 'require("mongodb")' >/dev/null 2>&1; then
  npm install --prefix "$work" --no-audit --no-fund --ignore-scripts mongodb@6.21.0 >/dev/null
  export NODE_PATH="$work/node_modules${NODE_PATH:+:$NODE_PATH}"
fi
export FILE_REPLAY_TRIAL_PORT
FILE_REPLAY_TRIAL_PORT=$(docker port "$name" 27017/tcp | cut -d: -f2)
node "$here/mongo-trial.mjs"
