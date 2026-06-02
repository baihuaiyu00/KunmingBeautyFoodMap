#!/bin/bash
# ============================================================
# 昆明漂亮饭地图 — 一键部署脚本
#
# 用法:
#   sudo bash deploy/deploy.sh
#
# 前提条件:
#   - Ubuntu / Debian / CentOS
#   - Node.js >= 16 (npm)
#   - Nginx
# ============================================================
set -euo pipefail

# ---------- 颜色 ----------
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()  { echo -e "${GREEN}[INFO]${NC}  $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
err()   { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# ---------- 配置 ----------
APP_DIR="/opt/kmplf"
APP_USER="www-data"
CONTEXT_PATH="/kmplf"
SERVER_PORT=3000

# ---------- 检查 ----------
info "===== 昆明漂亮饭地图 部署开始 ====="

# 检查 root
if [ "$EUID" -ne 0 ]; then
  err "请使用 sudo 运行: sudo bash deploy/deploy.sh"
fi

# 检查 Node.js
if ! command -v node &>/dev/null; then
  err "未安装 Node.js，请先安装: https://nodejs.org/"
fi
NODE_VER=$(node -v)
info "Node.js 版本: $NODE_VER"

# 检查 npm
if ! command -v npm &>/dev/null; then
  err "未安装 npm"
fi

# 检查 nginx
if ! command -v nginx &>/dev/null; then
  warn "未安装 Nginx，尝试安装..."
  if command -v apt &>/dev/null; then
    apt update && apt install -y nginx
  elif command -v yum &>/dev/null; then
    yum install -y nginx
  else
    err "无法安装 Nginx，请手动安装"
  fi
fi

# ---------- 部署 ----------
# 1. 确定源目录
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
info "源目录: $SCRIPT_DIR"
info "目标目录: $APP_DIR"

# 2. 复制文件
info "复制项目文件..."
mkdir -p "$APP_DIR"
rsync -av --delete \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='deploy' \
  "$SCRIPT_DIR/" "$APP_DIR/" || cp -r "$SCRIPT_DIR"/* "$APP_DIR/"

# 3. 安装依赖
info "安装 npm 依赖..."
cd "$APP_DIR"
npm install --production

# 4. 权限
info "设置权限..."
chown -R "$APP_USER:$APP_USER" "$APP_DIR" 2>/dev/null || warn "用户 $APP_USER 不存在，跳过权限设置"

# 5. Nginx 配置
info "配置 Nginx..."
NGINX_CONF="/etc/nginx/conf.d/kmplf.conf"
if [ -f "$SCRIPT_DIR/deploy/nginx.conf" ]; then
  cp "$SCRIPT_DIR/deploy/nginx.conf" "$NGINX_CONF"
  chmod 644 "$NGINX_CONF"
  info "Nginx 配置已复制到 $NGINX_CONF"
else
  warn "未找到 deploy/nginx.conf，跳过 Nginx 配置"
fi

# 测试 Nginx 配置
if nginx -t 2>/dev/null; then
  systemctl reload nginx || systemctl restart nginx
  info "Nginx 已重载配置"
else
  warn "Nginx 配置测试失败，请手动检查: nginx -t"
fi

# 6. Systemd 服务
info "配置 Systemd 服务..."
SERVICE_FILE="/etc/systemd/system/kmplf.service"
if [ -f "$SCRIPT_DIR/deploy/kmplf.service" ]; then
  cp "$SCRIPT_DIR/deploy/kmplf.service" "$SERVICE_FILE"
  chmod 644 "$SERVICE_FILE"
  systemctl daemon-reload
  systemctl enable kmplf
  systemctl restart kmplf
  info "kmplf 服务已启动"
else
  warn "未找到 deploy/kmplf.service，跳过服务配置"
fi

# ---------- 完成 ----------
echo ""
info "===== 部署完成！====="
echo ""
echo "  📍 项目路径:  $APP_DIR"
echo "  🌐 访问地址:  http://$(hostname -I | awk '{print $1}')$CONTEXT_PATH"
echo "  🩺 健康检查:  http://$(hostname -I | awk '{print $1}')${CONTEXT_PATH}_health"
echo "  📋 查看日志:  journalctl -u kmplf -f"
echo "  🔄 重启服务:  sudo systemctl restart kmplf"
echo ""
echo "  ⚙️ 如需修改 context-path:"
echo "     1. 修改 deploy/nginx.conf 中的 location /kmplf/ → /新路径/"
echo "     2. 修改 js/app.js 中的 BASE_PATH = '/新路径'"
echo "     3. 重新运行本脚本"
echo ""
