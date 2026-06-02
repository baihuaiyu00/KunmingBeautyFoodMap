#!/bin/bash
# ============================================================
# 昆明漂亮饭地图 — 简单启动脚本 (nohup)
# 用法: bash start.sh
#       bash start.sh stop    # 停止服务
#       bash start.sh restart  # 重启服务
# ============================================================

APP_DIR="/opt/kmplf"
LOG_FILE="$APP_DIR/server.log"
PID_FILE="$APP_DIR/server.pid"

case "${1:-start}" in
  start)
    echo "🌸 正在启动昆明漂亮饭地图..."
    cd "$APP_DIR"
    nohup node server.js > "$LOG_FILE" 2>&1 &
    echo $! > "$PID_FILE"
    echo "✅ 服务已启动 (PID: $(cat $PID_FILE))"
    echo "📋 日志: $LOG_FILE"
    ;;
  stop)
    if [ -f "$PID_FILE" ]; then
      PID=$(cat "$PID_FILE")
      kill "$PID" 2>/dev/null && echo "⏹️  服务已停止 (PID: $PID)" || echo "⚠️  进程 $PID 不存在"
      rm -f "$PID_FILE"
    else
      echo "⚠️  未找到运行中的服务"
    fi
    ;;
  restart)
    bash "$0" stop
    sleep 1
    bash "$0" start
    ;;
  *)
    echo "用法: bash start.sh {start|stop|restart}"
    exit 1
    ;;
esac
