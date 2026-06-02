/**
 * 昆明漂亮饭地图 v3.0 — 兼容版
 *
 * 功能：地图标点 / 双Tab（点评排名+小白推荐）/ 动态排名 / 推荐 / 评论
 * 兼容性：无 const/let/箭头函数/模板字符串/async/await/fetch
 */

// ===== 部署路径配置 =====
// 如果通过 Nginx 反向代理设置了 context-path，修改此处
// 例如 /kmplf ，则为 '/kmplf'；根路径则为 ''
// 本地开发测试时，改为 ''（空字符串），直接访问 http://localhost:3000
var BASE_PATH = '/kmplf';

// ===========================
//  AJAX 封装 (兼容 XMLHttpRequest)
// ===========================
function ajax(options) {
  var xhr = new XMLHttpRequest();
  xhr.open(options.method || 'GET', options.url, true);
  xhr.setRequestHeader('Content-Type', 'application/json;charset=UTF-8');
  xhr.onreadystatechange = function() {
    if (xhr.readyState !== 4) return;
    if (xhr.status >= 200 && xhr.status < 300) {
      if (options.success) options.success(JSON.parse(xhr.responseText));
    } else {
      if (options.error) options.error(xhr.status, xhr.responseText);
    }
  };
  xhr.send(options.data ? JSON.stringify(options.data) : null);
}

function ajaxGet(url, callback) {
  ajax({ method: 'GET', url: url, success: callback, error: function() { callback([]); } });
}

function ajaxPost(url, data, callback) {
  ajax({ method: 'POST', url: url, data: data, success: callback, error: function() { callback(null); } });
}

// ===========================
//  工具函数
// ===========================
function $id(id) { return document.getElementById(id); }

function escHtml(s) {
  var d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function hasClass(el, cls) {
  return el.className.indexOf(cls) > -1;
}

function addClass(el, cls) {
  if (!hasClass(el, cls)) el.className += ' ' + cls;
}

function removeClass(el, cls) {
  el.className = el.className.replace(new RegExp('\\b' + cls + '\\b', 'g'), '').trim();
}

function showToast(msg) {
  var el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  addClass(el, 'show');
  clearTimeout(el._timer);
  el._timer = setTimeout(function() { removeClass(el, 'show'); }, 2200);
}

// ===========================
//  状态
// ===========================
var state = {
  dianpingList: [],
  dianpingFiltered: [],
  recommendations: [],
  allPlaces: [],
  map: null,
  markers: [],
  currentPopup: null,
  currentTab: 'dianping',
  sheetOpen: false,
  sheetMode: 'list',
  activeId: null
};

// ===========================
//  DOM 引用
// ===========================
var dom = {};

function initDom() {
  dom.map = $id('map');
  dom.bar = $id('bottomBar');
  dom.barInner = $id('bottomBarInner');
  dom.barCount = $id('barCount');
  dom.toggleBtn = $id('toggleListBtn');
  dom.sheet = $id('bottomSheet');
  dom.sheetOverlay = $id('sheetOverlay');
  dom.sheetTitle = $id('sheetTitle');
  dom.sheetBody = $id('sheetBody');
  dom.sheetClose = $id('sheetClose');
  dom.sheetBack = $id('sheetBack');

  dom.modalOverlay = $id('commentModalOverlay');
  dom.nicknameInput = $id('nicknameInput');
  dom.commentInput = $id('commentInput');
  dom.charCount = $id('charCount');
  dom.submitBtn = $id('submitComment');
  dom.cancelBtn = $id('cancelComment');
  dom.modalClose = $id('modalClose');

  dom.recModalOverlay = $id('recModalOverlay');
  dom.recName = $id('recName');
  dom.recCategory = $id('recCategory');
  dom.recAddress = $id('recAddress');
  dom.recReason = $id('recReason');
  dom.recNickname = $id('recNickname');
  dom.recSubmit = $id('recSubmit');
  dom.recCancel = $id('recCancel');
  dom.recCancelBtn = $id('recCancelBtn');

  dom.btnRandom = $id('btnRandom');
  dom.btnLocate = $id('btnLocate');
  dom.resultCard = $id('resultCard');
  dom.resultIcon = $id('resultIcon');
  dom.resultName = $id('resultName');
  dom.resultMeta = $id('resultMeta');
  dom.resultAddr = $id('resultAddr');
  dom.resultGo = $id('resultGo');
  dom.resultClose = $id('resultClose');
  dom.modeSwitch = $id('modeSwitch');
  dom.modeDianping = $id('modeDianping');
  dom.modeRecommend = $id('modeRecommend');
  dom.diceOverlay = $id('diceOverlay');
  dom.diceAnimation = $id('diceAnimation');
  dom.diceText = $id('diceText');
}

// ===========================
//  地图
// ===========================
function initMap() {
  state.map = L.map('map', {
    center: [25.0389, 102.7183],
    zoom: 13,
    zoomControl: true,
    attributionControl: true
  });
  L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
    subdomains: ['1','2','3','4'],
    attribution: '&copy; 高德地图',
    maxZoom: 18,
    minZoom: 10
  }).addTo(state.map);

  window.addEventListener('resize', function() { state.map.invalidateSize(); });
}

function makeMarkerIcon(active, isStar) {
  var isHeart = isStar;
  var cls = isHeart ? 'marker-heart' : 'marker-pin';
  if (active) cls += ' marker-pin-active';
  var inner = isHeart ? '❤' : '';
  return L.divIcon({
    className: 'marker-pin-container',
    html: '<div class="' + cls + '">' + inner + '</div>',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18]
  });
}

function renderMarkers() {
  for (var i = 0; i < state.markers.length; i++) { state.map.removeLayer(state.markers[i]); }
  state.markers = [];

  var places = buildPlaces();
  state.allPlaces = places;

  for (var j = 0; j < places.length; j++) {
    (function(p) {
      var icon = makeMarkerIcon(p.id === state.activeId, state.currentTab === "recommend");
      var m = L.marker([p.lat, p.lng], { icon: icon }).addTo(state.map);
      m._placeId = p.id;
      m.on('click', function() { onPlaceClick(p.id); });
      state.markers.push(m);
    })(places[j]);
  }
}

function buildPlaces() {
  if (state.currentTab === 'dianping') {
    return state.dianpingFiltered.slice(0);
  }
  return state.recommendations.slice(0);
}

function fitMarkers() {
  if (!state.markers.length) return;
  var g = L.featureGroup(state.markers);
  state.map.fitBounds(g.getBounds().pad(0.15), { padding: [50, 50], maxZoom: 15 });
}

// ===========================
//  查找
// ===========================
function findPlaceInLists(id) {
  for (var i = 0; i < DIANPING_LIST.length; i++) {
    if (DIANPING_LIST[i].id === id) {
      var p = DIANPING_LIST[i];
      p.source = 'dianping';
      return p;
    }
  }
  for (var j = 0; j < state.recommendations.length; j++) {
    if (state.recommendations[j].id === id) {
      var r = state.recommendations[j];
      r.source = 'recommend';
      return r;
    }
  }
  return null;
}

// ===========================
//  底部栏
// ===========================
function updateBar() {
  var count = state.currentTab === 'dianping' ? state.dianpingFiltered.length : state.recommendations.length;
  var label = state.currentTab === 'dianping' ? '大众点评精选' : '小白推荐';
  dom.barCount.textContent = count + ' 家 · ' + label;
}

// ===========================
//  抽屉控制
// ===========================
function openSheet(mode) {
  state.sheetMode = mode;
  state.sheetOpen = true;
  addClass(dom.sheet, 'open');
  addClass(dom.sheetOverlay, 'visible');
  addClass(dom.bar, 'hidden');
  addClass(dom.toggleBtn, 'open');
  renderSheet();
}

function closeSheet() {
  state.sheetOpen = false;
  state.activeId = null;
  removeClass(dom.sheet, 'open');
  removeClass(dom.sheetOverlay, 'visible');
  removeClass(dom.bar, 'hidden');
  removeClass(dom.toggleBtn, 'open');
  // 重置标记高亮 + 反向平滑上移还原视口（保持当前缩放级别）
  renderMarkers();
  if (state.markers.length) {
    var offset = state.map.getSize().y * 0.25;
    state.map.panBy([0, -offset], { animate: true, duration: 0.3 });
  }
}

function renderSheet() {
  dom.sheetBody.scrollTop = 0;
  if (state.sheetMode === 'list') {
    dom.sheetBack.style.display = 'none';
    dom.sheetTitle.textContent = state.currentTab === 'dianping' ? '大众点评排名' : '小白推荐';
    if (state.currentTab === 'dianping') { renderDianpingList(); }
    else { renderRecommendList(); }
  } else if (state.sheetMode === 'detail') {
    dom.sheetBack.style.display = '';
    var p = findPlaceInLists(state.activeId);
    if (p) { dom.sheetTitle.textContent = p.name; renderDetail(p); }
  }
}

// ===========================
//  Tab 切换
// ===========================
function switchTab(tab) {
  state.currentTab = tab;
  state.activeId = null;
  if (state.currentPopup) { state.map.closePopup(state.currentPopup); state.currentPopup = null; }

  // 同步底部切换按钮高亮
  if (tab === 'dianping') {
    removeClass(dom.modeRecommend, 'active');
    addClass(dom.modeDianping, 'active');
  } else {
    removeClass(dom.modeDianping, 'active');
    addClass(dom.modeRecommend, 'active');
  }

  renderMarkers();
  updateBar();
  if (state.sheetOpen) renderSheet();
  // 切换后自动适配地图视野，避免空白
  if (state.markers.length) fitMarkers();
}

// ===========================
//  大众点评排名列表
// ===========================
function renderDianpingList() {
  var list = state.dianpingFiltered;
  var total = 0;
  for (var i = 0; i < list.length; i++) { total += list[i].avgPrice; }
  var avgP = list.length ? Math.round(total / list.length) : 0;

  var html = '<div class="tabs-bar">';
  html += '<button class="tab-btn" data-tab="recommend">👍 小白推荐</button>';
  html += '<button class="tab-btn active" data-tab="dianping">🍽️ 大众点评排名</button>';
  html += '</div>';

  html += '<div class="search-wrap">';
  html += '<span class="search-icon">🔍</span>';
  html += '<input type="text" id="dpSearch" placeholder="搜餐厅、品类..." autocomplete="off" />';
  html += '</div>';

  html += '<div class="category-scroll">';
  for (var c = 0; c < DIANPING_CATEGORIES.length; c++) {
    var activeCat = DIANPING_CATEGORIES[c] === '全部' ? ' active' : '';
    html += '<button class="category-tab' + activeCat + '" data-cat="' + DIANPING_CATEGORIES[c] + '">' + DIANPING_CATEGORIES[c] + '</button>';
  }
  html += '</div>';

  html += '<div class="list-info">共 ' + list.length + ' 家 · 人均 ¥' + avgP + ' · 排名按评分动态排列</div>';
  html += '<div class="card-list">';

  for (var r = 0; r < list.length; r++) {
    var item = list[r];
    var rankLabel = r < 3 ? ['🥇', '🥈', '🥉'][r] : '#' + (r + 1);
    var rankCls = r < 3 ? ' rank-top' : '';
    var cardActive = item.id === state.activeId ? ' active' : '';
    html += '<div class="rest-card' + cardActive + '" data-id="' + item.id + '">';
    html += '<div class="rest-rank' + rankCls + '">' + rankLabel + '</div>';
    html += '<div class="rest-body">';
    html += '<div class="rest-name">' + item.name + '</div>';
    html += '<div class="rest-meta">';
    html += '<span class="meta-rating">⭐ ' + item.rating + '</span>';
    html += '<span class="meta-cat">' + item.category + '</span>';
    html += '<span class="meta-price">¥' + item.avgPrice + '</span>';
    html += '</div>';
    html += '<div class="rest-addr">📍 ' + item.address + '</div>';
    html += '</div></div>';
  }

  html += '</div>';
  dom.sheetBody.innerHTML = html;
  bindTabEvents();
  bindDianpingEvents();
}

function bindDianpingEvents() {
  var body = dom.sheetBody;

  var search = $id('dpSearch');
  if (search) {
    var t;
    search.oninput = function() {
      clearTimeout(t);
      t = setTimeout(function() { filterDP(search.value); }, 200);
    };
  }

  var catTabs = body.querySelectorAll('.category-tab');
  for (var i = 0; i < catTabs.length; i++) {
    (function(tab) {
      tab.onclick = function() {
        var all = body.querySelectorAll('.category-tab');
        for (var j = 0; j < all.length; j++) { removeClass(all[j], 'active'); }
        addClass(tab, 'active');
        filterDP(search ? search.value : '');
      };
    })(catTabs[i]);
  }

  var cards = body.querySelectorAll('.rest-card');
  for (var k = 0; k < cards.length; k++) {
    (function(card) {
      card.onclick = function() {
        state.activeId = card.getAttribute('data-id');
        var p = findPlaceInLists(card.getAttribute('data-id'));
        if (p) onPlaceClick(p.id);
      };
    })(cards[k]);
  }
}

function filterDP(keyword) {
  var kw = (keyword || '').trim().toLowerCase();
  var activeCat = dom.sheetBody.querySelector('.category-tab.active');
  var cat = activeCat ? activeCat.getAttribute('data-cat') : '全部';

  state.dianpingFiltered = [];
  for (var i = 0; i < DIANPING_LIST.length; i++) {
    var r = DIANPING_LIST[i];
    var mk = true;
    if (kw) {
      mk = r.name.toLowerCase().indexOf(kw) > -1 ||
           r.category.indexOf(kw) > -1 ||
           r.tags.join(',').indexOf(kw) > -1;
    }
    var mc = cat === '全部' || r.category === cat;
    if (mk && mc) { state.dianpingFiltered.push(r); }
  }

  state.activeId = null;
  if (state.currentPopup) { state.map.closePopup(state.currentPopup); state.currentPopup = null; }
  renderMarkers();
  updateBar();
  renderDianpingList();
  if (state.dianpingFiltered.length) fitMarkers();
}

// ===========================
//  小白推荐列表
// ===========================
function renderRecommendList() {
  var list = state.recommendations;

  var html = '<div class="tabs-bar">';
  html += '<button class="tab-btn active" data-tab="recommend">👍 小白推荐</button>';
  html += '<button class="tab-btn" data-tab="dianping">🍽️ 大众点评排名</button>';
  html += '</div>';

  html += '<div class="rec-intro">';
  html += '<span>✨ 大家推荐的宝藏餐厅</span>';
  html += '<button class="add-rec-btn" id="addRecBtn">+ 推荐餐厅</button>';
  html += '</div>';

  html += '<div class="list-info">共 ' + list.length + ' 家 · 由网友推荐</div>';
  html += '<div class="card-list">';

  if (!list.length) {
    html += '<div class="list-empty">';
    html += '<span class="empty-icon">🌸</span>';
    html += '<p>还没有推荐～ 点击上方按钮推荐你喜欢的餐厅吧！</p>';
    html += '</div>';
  } else {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var active = r.id === state.activeId ? ' active' : '';
      html += '<div class="rest-card rec-card' + active + '" data-id="' + r.id + '">';
      html += '<div class="rest-rank rec-rank">👍</div>';
      html += '<div class="rest-body">';
      html += '<div class="rest-name">' + r.name + ' <span class="rec-tag">网友推荐</span></div>';
      html += '<div class="rest-meta">';
      html += '<span class="meta-cat">' + (r.category || '其他') + '</span>';
      if (r.avgPrice) html += '<span class="meta-price">¥' + r.avgPrice + '</span>';
      html += '<span class="meta-rec-by">👤 ' + r.recommender + '</span>';
      html += '</div>';
      html += '<div class="rest-reason">💡 ' + r.reason + '</div>';
      html += '<div class="rest-addr">📍 ' + r.address + '</div>';
      html += '</div></div>';
    }
  }

  html += '</div>';
  dom.sheetBody.innerHTML = html;
  bindTabEvents();

  var addBtn = $id('addRecBtn');
  if (addBtn) addBtn.onclick = openRecModal;

  var cards = dom.sheetBody.querySelectorAll('.rest-card');
  for (var k = 0; k < cards.length; k++) {
    (function(card) {
      card.onclick = function() {
        var p = findPlaceInLists(card.getAttribute('data-id'));
        if (p) onPlaceClick(p.id);
      };
    })(cards[k]);
  }
}

function bindTabEvents() {
  var btns = dom.sheetBody.querySelectorAll('.tab-btn');
  for (var i = 0; i < btns.length; i++) {
    (function(btn) {
      btn.onclick = function() {
        var tab = btn.getAttribute('data-tab');
        if (tab !== state.currentTab) switchTab(tab);
      };
    })(btns[i]);
  }
}

// ===========================
//  详情视图
// ===========================
function renderDetail(p) {
  var isDianping = p.source === 'dianping';
  var html = '';

  if (isDianping) {
    var tagsStr = '';
    if (p.tags && p.tags.length) {
      for (var t = 0; t < p.tags.length; t++) {
        tagsStr += '<span class="tag">' + p.tags[t] + '</span>';
      }
    }
    html += '<div class="detail-header">';
    html += '<div class="detail-name">' + p.name + ' <span class="rank-badge">🍽️ 大众点评</span></div>';
    html += '<div class="detail-info-row">';
    html += '<span class="detail-info-item">⭐ <span class="val star">' + p.rating + '</span></span>';
    html += '<span class="detail-info-item">💰 <span class="val price">¥' + p.avgPrice + '/人</span></span>';
    html += '<span class="detail-info-item">📋 <span class="val">' + p.category + '</span></span>';
    html += '<span class="detail-info-item">💬 <span class="val">' + (p.reviewCount / 1000).toFixed(1) + 'k评价</span></span>';
    html += '</div>';
    if (tagsStr) html += '<div class="detail-tags">' + tagsStr + '</div>';
    html += '<div class="detail-address">📍 ' + p.address;
    if (p.phone) html += ' · 📞 ' + p.phone;
    html += '</div>';
    html += '<div class="detail-section"><div class="detail-section-title">📝 推荐理由</div>';
    html += '<div class="detail-desc">' + (p.desc || '暂无介绍') + '</div></div>';
    html += '<div class="detail-section"><div class="detail-section-title">🍽️ 推荐菜</div>';
    html += '<div class="detail-recommend">' + (p.recommendation || '—') + '</div></div>';
    html += '</div>';
  } else {
    html += '<div class="detail-header">';
    html += '<div class="detail-name">' + p.name + ' <span class="rank-badge" style="background:#5A4AE8;">👍 网友推荐</span></div>';
    html += '<div class="detail-info-row">';
    html += '<span class="detail-info-item">📋 <span class="val">' + (p.category || '其他') + '</span></span>';
    html += '<span class="detail-info-item">👤 <span class="val">' + p.recommender + '</span></span>';
    if (p.avgPrice) html += '<span class="detail-info-item">💰 <span class="val price">¥' + p.avgPrice + '</span></span>';
    html += '</div>';
    html += '<div class="detail-address">📍 ' + p.address + '</div>';
    html += '<div class="detail-section"><div class="detail-section-title">💡 推荐理由</div>';
    html += '<div class="detail-recommend">' + p.reason + '</div></div>';
    if (p.time) html += '<div class="detail-time">🕐 推荐于 ' + p.time + '</div>';
    html += '</div>';
  }

  // 地图导航按钮（兼容微信：微信屏蔽 window.open，改用 location.href 跳转）
  var encodedName = encodeURIComponent(p.name);
  var navLat = p.lat;
  var navLng = p.lng;
  var navHtml = '<div class="nav-buttons">';
  navHtml += '<button class="nav-btn nav-btn-gaode" onclick="window.location.href=\'https://uri.amap.com/marker?position=' + navLng + ',' + navLat + '&name=' + encodedName + '&src=kmplf\'">🗺️ 高德地图</button>';
  navHtml += '<button class="nav-btn nav-btn-baidu" onclick="window.location.href=\'https://api.map.baidu.com/place/search?query=' + encodedName + '&location=' + navLat + ',' + navLng + '&output=html\'">🗺️ 百度地图</button>';
  navHtml += '<button class="nav-btn nav-btn-tencent" onclick="window.location.href=\'https://apis.map.qq.com/uri/v1/marker?marker=coord:' + navLat + ',' + navLng + '&name=' + encodedName + '\'">🗺️ 腾讯地图</button>';
  navHtml += '</div>';

  html += navHtml;

  html += '<div class="detail-comments">';
  html += '<div class="comments-header"><span class="title">💬 食客点评</span><span class="count" id="commentsCount">加载中...</span></div>';
  html += '<div id="commentsContainer"><div class="comments-loading"><span class="loading-spinner"></span> 加载评论...</div></div>';
  html += '<button class="write-comment-btn" id="writeCommentBtn">✏️ 写评论</button>';
  html += '</div>';

  dom.sheetBody.innerHTML = html;
  loadComments(p.id);
  var wBtn = $id('writeCommentBtn');
  if (wBtn) wBtn.onclick = function() { openCommentModal(p.id); };
}

// ===========================
//  地图点击
// ===========================
function onPlaceClick(id) {
  state.activeId = id;
  var p = findPlaceInLists(id);
  if (!p) return;

  for (var i = 0; i < state.markers.length; i++) {
    state.markers[i].setIcon(makeMarkerIcon(state.markers[i]._placeId === id, state.currentTab === 'recommend'));
  }

  openSheet('detail');
  // 先无动画定位到标记，再平滑下移避免被底部抽屉遮挡
  state.map.setView([p.lat, p.lng], Math.max(state.map.getZoom(), 14), { animate: false });
  var offset = state.map.getSize().y * 0.25;
  state.map.panBy([0, offset], { animate: true, duration: 0.4 });
}

// ===========================
//  推荐弹窗
// ===========================
function openRecModal() {
  addClass(dom.recModalOverlay, 'visible');
  if (dom.recForm) dom.recForm.reset();
  dom.recNickname.value = localStorage.getItem('km_food_nickname') || '';
  dom.recSubmit.disabled = false;
  dom.recSubmit.textContent = '提交推荐';
}

function closeRecModal() {
  removeClass(dom.recModalOverlay, 'visible');
}

function submitRecommendation() {
  var name = dom.recName.value.trim();
  var category = dom.recCategory.value.trim() || '其他';
  var address = dom.recAddress.value.trim();
  var reason = dom.recReason.value.trim();
  var recommender = dom.recNickname.value.trim();
  var priceEl = $id('recPrice');
  var avgPrice = parseInt(priceEl ? priceEl.value : 0) || 0;

  if (!name) { showToast('请输入餐厅名称'); return; }
  if (!address) { showToast('请填写地址'); return; }
  if (!reason) { showToast('请填写推荐理由'); return; }
  if (!recommender) { showToast('请输入你的昵称'); return; }

  dom.recSubmit.disabled = true;
  dom.recSubmit.textContent = '提交中...';

  var lat = 25.030 + (Math.random() - 0.5) * 0.04;
  var lng = 102.710 + (Math.random() - 0.5) * 0.04;

  ajaxPost(BASE_PATH + '/api/recommendations', {
    name: name, category: category, address: address,
    lat: lat, lng: lng, reason: reason, recommender: recommender, avgPrice: avgPrice
  }, function(result) {
    dom.recSubmit.disabled = false;
    dom.recSubmit.textContent = '提交推荐';
    if (result) {
      localStorage.setItem('km_food_nickname', recommender);
      closeRecModal();
      showToast('✅ 推荐成功！感谢分享 🎉');
      loadRecommendations(function() {
        if (state.currentTab === 'recommend') {
          renderMarkers();
          updateBar();
          if (state.sheetOpen) renderSheet();
        }
      });
    } else {
      showToast('❌ 提交失败，请重试');
    }
  });
}

// ===========================
//  评论
// ===========================
function loadComments(restaurantId) {
  var container = $id('commentsContainer');
  var countEl = $id('commentsCount');
  if (!container) return;

  ajaxGet(BASE_PATH + '/api/comments/' + restaurantId, function(comments) {
    if (!countEl) return;
    countEl.textContent = comments.length + ' 条';
    if (!comments.length) {
      container.innerHTML = '<div class="comment-empty">还没有评论，快来写第一条吧 ✍️</div>';
      return;
    }
    var h = '';
    for (var i = 0; i < comments.length; i++) {
      var c = comments[i];
      h += '<div class="comment-item">';
      h += '<div class="comment-avatar">' + (c.avatar || '😋') + '</div>';
      h += '<div class="comment-body">';
      h += '<div class="comment-nickname">' + escHtml(c.nickname) + '</div>';
      h += '<span class="comment-time">' + (c.time || '') + '</span>';
      h += '<div class="comment-content">' + escHtml(c.content) + '</div>';
      h += '</div></div>';
    }
    container.innerHTML = h;
  });
}

// ===========================
//  评论弹窗
// ===========================
var commentPlaceId = null;

function openCommentModal(id) {
  commentPlaceId = id;
  addClass(dom.modalOverlay, 'visible');
  dom.nicknameInput.value = localStorage.getItem('km_food_nickname') || '';
  dom.commentInput.value = '';
  dom.charCount.textContent = '0/500';
  dom.submitBtn.disabled = true;
  dom.commentInput.focus();
}

function closeCommentModal() {
  removeClass(dom.modalOverlay, 'visible');
  commentPlaceId = null;
}

function submitComment() {
  var nickname = dom.nicknameInput.value.trim();
  var content = dom.commentInput.value.trim();
  if (!nickname) { showToast('请填写昵称'); dom.nicknameInput.focus(); return; }
  if (!content) { showToast('请填写评论内容'); dom.commentInput.focus(); return; }
  dom.submitBtn.disabled = true;
  dom.submitBtn.textContent = '发布中...';

  ajaxPost(BASE_PATH + '/api/comments', {
    restaurantId: commentPlaceId, nickname: nickname, content: content
  }, function(result) {
    dom.submitBtn.disabled = false;
    dom.submitBtn.textContent = '发布评论';
    if (result) {
      localStorage.setItem('km_food_nickname', nickname);
      closeCommentModal();
      showToast('✅ 评论发布成功！');
      if (state.activeId === commentPlaceId) loadComments(commentPlaceId);
    } else {
      showToast('❌ 发布失败');
    }
  });
}

// ===========================
//  加载推荐
// ===========================
function loadRecommendations(callback) {
  ajaxGet(BASE_PATH + '/api/recommendations', function(data) {
    state.recommendations = data || [];
    if (callback) callback();
  });
}

// ===========================
//  随机选餐厅
// ===========================
function pickRandomRestaurant() {
  var places = buildPlaces();
  if (!places.length) { showToast('当前没有可选的餐厅'); return; }

  // 掷骰子动画（~1秒动漫风格）
  var diceFaces = ['🍜', '🍖', '🥟', '🌮', '🍣', '🍕', '🥗', '🍝', '🍛', '🥩', '🍗', '🥘', '🧋', '🍰'];
  var frame = 0;
  addClass(dom.diceOverlay, 'show');
  removeClass(dom.diceOverlay, 'done');
  dom.diceAnimation.textContent = '🍜';
  dom.diceText.textContent = '正在为你挑选...';

  var interval = setInterval(function() {
    dom.diceAnimation.textContent = diceFaces[frame % diceFaces.length];
    frame++;
  }, 80);

  setTimeout(function() {
    clearInterval(interval);
    var pick = places[Math.floor(Math.random() * places.length)];
    dom.diceAnimation.textContent = '✨';
    addClass(dom.diceOverlay, 'done');
    dom.diceText.textContent = '✨ 选到啦！';

    setTimeout(function() {
      removeClass(dom.diceOverlay, 'show');
      removeClass(dom.diceOverlay, 'done');
      showResultCard('🎲', '随机推荐', pick);
      // 地图定位到该餐厅
      if (pick.lat && pick.lng) {
        state.map.setView([pick.lat, pick.lng], 14, { animate: true });
      }
    }, 600);
  }, 1000);
}

// ===========================
//  定位最近餐厅
// ===========================
function locateNearestRestaurant() {
  if (!navigator.geolocation) { showToast('当前设备不支持定位'); return; }

  showToast('📍 正在定位...');

  navigator.geolocation.getCurrentPosition(
    function(pos) {
      var userLat = pos.coords.latitude;
      var userLng = pos.coords.longitude;
      var places = buildPlaces();
      if (!places.length) { showToast('当前没有可选的餐厅'); return; }

      var nearest = null;
      var minDist = Infinity;

      for (var i = 0; i < places.length; i++) {
        var p = places[i];
        var d = haversine(userLat, userLng, p.lat, p.lng);
        if (d < minDist) { minDist = d; nearest = p; }
      }

      if (nearest) {
        var distStr = minDist < 1 ? Math.round(minDist * 1000) + 'm' : minDist.toFixed(1) + 'km';
        showResultCard('📍', '距离你仅 ' + distStr, nearest);
      }
    },
    function() { showToast('❌ 定位失败，请检查位置权限'); },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

// ===== 计算两点距离（Haversine 公式） =====
function haversine(lat1, lng1, lat2, lng2) {
  var R = 6371;
  var dLat = (lat2 - lat1) * Math.PI / 180;
  var dLng = (lng2 - lng1) * Math.PI / 180;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
          Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ===========================
//  展示结果卡片
// ===========================
function showResultCard(icon, label, place) {
  dom.resultIcon.textContent = icon;
  dom.resultName.textContent = place.name;
  var meta = '';
  if (place.rating) meta += '⭐ ' + place.rating + '  ';
  if (place.avgPrice) meta += '💰 ¥' + place.avgPrice + '  ';
  if (place.category) meta += '📋 ' + place.category + '  ';
  if (place.recommender) meta += '👤 ' + place.recommender;
  dom.resultMeta.textContent = meta;
  dom.resultAddr.textContent = '📍 ' + place.address;
  dom.resultCard._placeId = place.id;
  addClass(dom.resultCard, 'show');
  dom.resultCard.scrollIntoView();
}

function hideResultCard() {
  removeClass(dom.resultCard, 'show');
}

// ===========================
//  事件绑定
// ===========================
function bindEvents() {
  dom.barInner.onclick = function() {
    if (state.sheetOpen) closeSheet(); else openSheet('list');
  };
  dom.toggleBtn.onclick = function(e) {
    e.stopPropagation();
    if (state.sheetOpen) closeSheet(); else openSheet('list');
  };
  dom.sheetOverlay.onclick = function() { hideResultCard(); closeSheet(); };
  dom.sheetClose.onclick = function() { hideResultCard(); closeSheet(); };
  dom.sheetBack.onclick = function() { openSheet('list'); };

  // 评论弹窗
  dom.modalClose.onclick = closeCommentModal;
  dom.cancelBtn.onclick = closeCommentModal;
  dom.modalOverlay.onclick = function(e) {
    if (e.target === dom.modalOverlay) closeCommentModal();
  };
  dom.submitBtn.onclick = submitComment;

  dom.commentInput.oninput = function() {
    dom.charCount.textContent = dom.commentInput.value.length + '/500';
    dom.submitBtn.disabled = !dom.nicknameInput.value.trim() || !dom.commentInput.value.trim();
  };
  dom.nicknameInput.oninput = function() {
    dom.submitBtn.disabled = !dom.nicknameInput.value.trim() || !dom.commentInput.value.trim();
  };

  // 推荐弹窗
  dom.recCancel.onclick = closeRecModal;
  dom.recCancelBtn.onclick = closeRecModal;
  dom.recModalOverlay.onclick = function(e) {
    if (e.target === dom.recModalOverlay) closeRecModal();
  };
  dom.recSubmit.onclick = submitRecommendation;

  // 底部模式切换（大众点评 / 小白推荐）
  dom.modeDianping.onclick = function() {
    if (state.currentTab === 'dianping') return;
    switchTab('dianping');
  };
  dom.modeRecommend.onclick = function() {
    if (state.currentTab === 'recommend') return;
    switchTab('recommend');
  };

  // 随机 + 定位按钮
  dom.btnRandom.onclick = function() { hideResultCard(); pickRandomRestaurant(); };
  dom.btnLocate.onclick = function() { hideResultCard(); locateNearestRestaurant(); };

  // 结果卡片
  dom.resultClose.onclick = hideResultCard;
  dom.resultGo.onclick = function() {
    var id = dom.resultCard._placeId;
    if (id) {
      hideResultCard();
      onPlaceClick(id);
    }
  };

  // 地图空白
  state.map.on('click', function() {
    if (!state.sheetOpen && state.currentPopup) {
      state.map.closePopup(state.currentPopup);
      state.currentPopup = null;
    }
  });
}

// ===========================
//  入口
// ===========================
function initApp() {
  try {
    initDom();

    // 初始化数据
    state.dianpingList = DIANPING_LIST.slice(0);
    state.dianpingFiltered = DIANPING_LIST.slice(0);

    initMap();

    loadRecommendations(function() {
      state.currentTab = 'recommend';
      removeClass(dom.modeDianping, 'active');
      addClass(dom.modeRecommend, 'active');
      updateBar();
      renderMarkers();
      setTimeout(fitMarkers, 300);
    });

    bindEvents();
    console.log('🌸 昆明漂亮饭地图已加载！');
    console.log('📍 大众点评 ' + DIANPING_LIST.length + ' 家');
  } catch (e) {
    console.error('❌ 加载失败:', e);
    showToast('页面加载失败，请刷新重试');
  }
}

// DOM Ready
if (document.addEventListener) {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  window.onload = initApp;
}
