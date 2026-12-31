#!/bin/sh
# 停止本地生产化运行的晚信（api + web 两个进程）
cd "$(dirname "$0")/../.."
for pidfile in .local-run/api.pid .local-run/web.pid; do
  if [ -f "$pidfile" ]; then
    kill "$(cat $pidfile)" 2>/dev/null || true
    rm -f "$pidfile"
  fi
done
echo "wanxin local stopped"
