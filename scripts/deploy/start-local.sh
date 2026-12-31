#!/bin/sh
# 晚信 · 本地生产化运行（服务器到期后的临时方案，2026-12-31 起）
# 前端：生产构建 dist 经 vite preview 服务（含 /api 代理 → 127.0.0.1:3001）
# 后端：受控邀请模式 API（.env 提供配置，邀请名单 private-local/invites.json）
# 地址：http://localhost:8199/   停止：scripts/deploy/stop-local.sh
set -e
cd "$(dirname "$0")/../.."
if [ ! -f .env ]; then echo "missing .env"; exit 1; fi
if [ ! -f private-local/invites.json ]; then echo "missing private-local/invites.json"; exit 1; fi
mkdir -p .local-run data
node --env-file=.env scripts/deploy/healthcheck.mjs >/dev/null || true
nohup node --env-file=.env server/index.mjs > .local-run/api.log 2>&1 &
echo $! > .local-run/api.pid
nohup npx vite preview --port 8199 --strictPort > .local-run/web.log 2>&1 &
echo $! > .local-run/web.pid
sleep 2
echo "wanxin local: http://localhost:8199/  (api pid $(cat .local-run/api.pid), web pid $(cat .local-run/web.pid))"
