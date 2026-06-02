# 🌸 昆明漂亮饭地图

基于大众点评热门榜单的昆明高颜值餐厅地图。支持评论互动、用户推荐、随机挑选、定位最近餐厅。

**访问地址**: `http://your-server/kmplf/`

---

## 🚀 快速部署（Linux + Nginx）

### 前提条件

- Ubuntu 20.04+ / Debian 11+ / CentOS 7+
- Node.js ≥ 16
- Nginx

### 一键部署

```bash
# 1. 把项目上传到服务器（如 /root/kmplf）
scp -r ./KunmingBeautyFoodMap root@your-server:/root/kmplf

# 2. 登录服务器执行部署脚本
ssh root@your-server
cd /root/kmplf
sudo bash deploy/deploy.sh
```

部署脚本会自动：
1. 复制文件到 `/opt/kmplf`
2. 安装 npm 依赖
3. 配置 Nginx 反向代理 context-path `/kmplf`
4. 注册 Systemd 服务并启动

### 部署后访问

```
http://your-server-ip/kmplf/
http://your-server-ip/kmplf_health   # 健康检查
```

---

## ⚙️ 手动部署（分步说明）

### 1. 上传项目

```bash
# 在你的开发机上打包，然后 scp 到服务器
tar czf kmplf.tar.gz --exclude=node_modules .
scp kmplf.tar.gz root@your-server:/opt/
ssh root@your-server
cd /opt && tar xzf kmplf.tar.gz -C kmplf && rm kmplf.tar.gz
```

### 2. 安装依赖 & 启动

```bash
cd /opt/kmplf
npm install --production

# 测试启动
node server.js
# 访问 http://your-server:3000/ 验证

# Ctrl+C 停掉，改成后台服务
```

### 3. 配置 Nginx

```bash
cp deploy/nginx.conf /etc/nginx/conf.d/kmplf.conf
nginx -t && systemctl reload nginx
```

### 4. 配置 Systemd 服务

```bash
cp deploy/kmplf.service /etc/systemd/system/kmplf.service
systemctl daemon-reload
systemctl enable kmplf
systemctl start kmplf

# 查看状态
systemctl status kmplf
# 查看日志
journalctl -u kmplf -f
```

---

## 🏗️ 架构

```
用户浏览器
    │
    ▼  http://server/kmplf/*
──────────────────────────────────
    Nginx (反向代理)
    │   location /kmplf/  →  http://127.0.0.1:3000/
    │   剥离 /kmplf 前缀
──────────────────────────────────
    ▼  http://127.0.0.1:3000/
    Node.js (Express)
    ├── 静态文件 (HTML/CSS/JS)
    ├── GET  /api/comments/:id
    ├── POST /api/comments
    ├── GET  /api/recommendations
    └── POST /api/recommendations
```

### context-path 说明

所有前端 API 请求都带 `/kmplf` 前缀：
- `/kmplf/api/comments/dp1`
- `/kmplf/api/recommendations`

Nginx 代理配置中会自动剥离这个前缀，转发到后端 Node.js 服务。

如需改为其他路径（如 `/food`），修改两处：
1. `deploy/nginx.conf` 中的 `location /kmplf/` → `location /food/`
2. `js/app.js` 中的 `BASE_PATH = '/kmplf'` → `BASE_PATH = '/food'`

---

## 📁 项目结构

```
/opt/kmplf/
├── index.html              # 入口页面
├── server.js               # Node.js 后端
├── package.json
├── css/
│   └── style.css
├── js/
│   ├── data.js             # 餐厅数据
│   └── app.js              # 前端逻辑 (ES5 兼容)
├── data/
│   ├── comments.json       # 评论数据
│   └── recommendations.json # 推荐数据
└── deploy/
    ├── nginx.conf           # Nginx 配置
    ├── kmplf.service        # Systemd 服务
    └── deploy.sh            # 一键部署脚本
```

---

## 🛠️ 运维命令

```bash
# 服务控制
sudo systemctl start kmplf       # 启动
sudo systemctl stop kmplf        # 停止
sudo systemctl restart kmplf     # 重启
sudo systemctl status kmplf      # 状态

# 日志
journalctl -u kmplf -f           # 实时日志
journalctl -u kmplf --no-pager   # 全部日志

# Nginx
sudo nginx -t                    # 检查配置
sudo systemctl reload nginx      # 重载配置
```

---

## 🌐 中国大陆访问优化

代码已默认使用：
- **高德地图瓦片**（国内可访问，无需 API Key）
- **BootCDN** 加载 Leaflet（国内 CDN 加速）

无需额外配置，开箱即用。

---

## 📄 许可

MIT License
