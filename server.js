/**
 * 昆明漂亮饭地图 — 后端服务器 v3.0
 * 评论 API + 用户推荐 API + 静态文件服务
 */

const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ===== 配置 =====
app.use(express.json());

// 关键修复：不论 Nginx 是否剥离 /kmplf 前缀，Express 都能正确处理
// 当 Nginx 没有剥离前缀时，手动剥离
app.use(function(req, res, next) {
  if (req.url.indexOf('/kmplf') === 0) {
    req.url = req.url.replace('/kmplf', '');
  }
  next();
});

app.use(express.static(path.join(__dirname)));

// ===== 文件路径 =====
const COMMENTS_FILE = path.join(__dirname, 'data', 'comments.json');
const RECOMMEND_FILE = path.join(__dirname, 'data', 'recommendations.json');

// ===== 工具 =====
const FOOD_EMOJIS = ['😋', '😍', '🤩', '👨‍🍳', '🧑‍🍳', '🍜', '🍄', '🌶️', '🥘', '🍲', '🥟', '🍖', '🥩', '🍗', '🥬', '🧋', '☕', '🍵'];
function getRandomEmoji() {
  return FOOD_EMOJIS[Math.floor(Math.random() * FOOD_EMOJIS.length)];
}

function readJSON(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch { return []; }
}

function writeJSON(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

// ===========================
//  评论 API
// ===========================

app.get('/api/comments/:restaurantId', (req, res) => {
  const id = String(req.params.restaurantId);
  const all = readJSON(COMMENTS_FILE);
  const comments = all.filter(c => String(c.restaurantId) === id);
  comments.sort((a, b) => b.id - a.id);
  res.json(comments);
});

app.post('/api/comments', (req, res) => {
  const { restaurantId, nickname, content } = req.body;
  if (!restaurantId || !nickname || !nickname.trim() || !content || !content.trim()) {
    return res.status(400).json({ error: '请填写昵称和评论内容' });
  }
  const all = readJSON(COMMENTS_FILE);
  const newComment = {
    id: Date.now(),
    restaurantId: String(restaurantId),
    nickname: nickname.trim(),
    content: content.trim(),
    time: new Date().toLocaleString('zh-CN'),
    avatar: getRandomEmoji()
  };
  all.push(newComment);
  writeJSON(COMMENTS_FILE, all);
  res.status(201).json(newComment);
});

// ===========================
//  推荐餐厅 API
// ===========================

// GET /api/recommendations — 获取所有用户推荐
app.get('/api/recommendations', (req, res) => {
  const all = readJSON(RECOMMEND_FILE);
  all.sort((a, b) => b.id - a.id);
  res.json(all);
});

// POST /api/recommendations — 新增推荐
app.post('/api/recommendations', (req, res) => {
  const { name, category, address, lat, lng, reason, recommender, phone } = req.body;

  if (!name || !name.trim()) return res.status(400).json({ error: '请输入餐厅名称' });
  if (!recommender || !recommender.trim()) return res.status(400).json({ error: '请输入推荐人昵称' });
  if (!reason || !reason.trim()) return res.status(400).json({ error: '请填写推荐理由' });
  if (!address || !address.trim()) return res.status(400).json({ error: '请填写地址' });

  const all = readJSON(RECOMMEND_FILE);
  const newRec = {
    id: 'rec_' + Date.now(),
    name: name.trim(),
    category: category || '其他',
    avgPrice: Number(req.body.avgPrice) || 0,
    address: address.trim(),
    lat: Number(lat) || 25.0389,
    lng: Number(lng) || 102.7183,
    phone: phone || '',
    reason: reason.trim(),
    recommender: recommender.trim(),
    tags: ['用户推荐'],
    time: new Date().toLocaleString('zh-CN'),
    likeCount: 0
  };
  all.push(newRec);
  writeJSON(RECOMMEND_FILE, all);
  res.status(201).json(newRec);
});

// ===========================
//  启动
// ===========================
app.listen(PORT, '0.0.0.0', () => {
  console.log('🌸 昆明漂亮饭地图 v3.0 服务已启动！');
  console.log(`📱 访问地址: http://localhost:${PORT}`);
  console.log(`💬 评论API:  http://localhost:${PORT}/api/comments/{餐厅ID}`);
  console.log(`👍 推荐API:  http://localhost:${PORT}/api/recommendations`);
});
