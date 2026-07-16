// ============ TELEGRAM INIT ============
const tg = window.Telegram ? window.Telegram.WebApp : null;
if (tg) { tg.ready(); tg.expand(); }

// Telegramdan tashqarida (brauzerda) test qilish uchun zaxira foydalanuvchi
const tgUser = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user)
  ? tg.initDataUnsafe.user
  : { id: 'demo_' + (localStorage.getItem('gm_demo_id') || (() => {
      const id = Math.floor(Math.random() * 1e9);
      localStorage.setItem('gm_demo_id', id);
      return id;
    })()), first_name: 'Mehmon', username: '' };

const TG_ID = String(tgUser.id);

// ============ API HELPER ============
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api/shop' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  let data;
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) throw new Error(data.error || 'Xatolik');
  return data;
}

function money(n) { return Number(n || 0).toLocaleString('uz-UZ') + " so'm"; }

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__t);
  window.__t = setTimeout(() => el.classList.remove('show'), 2200);
}

// ============ STATE ============
let categories = [];
let products = [];
let activeCategory = null;
let cartCount = 0;

// ============ TAB NAVIGATION ============
const views = ['catalog', 'detail', 'cart', 'orders', 'checkout', 'profile'];
function showView(name) {
  views.forEach(v => { document.getElementById('view-' + v).style.display = (v === name) ? 'block' : 'none'; });
  document.getElementById('bottomNav').style.display = ['detail', 'checkout'].includes(name) ? 'none' : 'flex';
  document.querySelectorAll('#bottomNav button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  window.scrollTo(0, 0);
}

document.getElementById('bottomNav').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const tab = btn.dataset.tab;
  showView(tab);
  if (tab === 'cart') renderCart();
  if (tab === 'orders') renderOrders();
  if (tab === 'profile') renderProfile();
});

document.getElementById('searchInput').addEventListener('input', (e) => {
  renderGrid(e.target.value.trim());
});

// ============ CATALOG ============
// Kategoriya/mahsulot ma'lumotlari /api ostida (savat/buyurtma esa /api/shop ostida)
async function apiPublic(path) {
  const res = await fetch('/api' + path);
  return res.json();
}

async function loadCatalog() {
  [categories, products] = await Promise.all([apiPublic('/categories'), apiPublic('/products')]);
  renderChips();
  renderGrid();
}


function renderChips() {
  const el = document.getElementById('catScroll');
  el.innerHTML = `<button class="cat-chip ${!activeCategory ? 'active' : ''}" data-id="">Barchasi</button>` +
    categories.map(c => `<button class="cat-chip ${activeCategory == c.id ? 'active' : ''}" data-id="${c.id}">${c.icon} ${escapeHtml(c.name)}</button>`).join('');
  el.querySelectorAll('.cat-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      activeCategory = chip.dataset.id || null;
      renderChips();
      renderGrid();
    });
  });
}

function renderGrid(search = '') {
  const grid = document.getElementById('productGrid');
  let list = products;
  if (activeCategory) list = list.filter(p => String(p.category_id) === String(activeCategory));
  if (search) list = list.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  if (list.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="emoji">🔍</div>Mahsulot topilmadi</div>`;
    return;
  }
  grid.innerHTML = list.map(p => `
    <div class="card" data-id="${p.id}">
      ${p.image ? `<img class="card-img" src="${p.image}">` : `<div class="card-img placeholder">🪑</div>`}
      <div class="card-body">
        <div class="card-name">${escapeHtml(p.name)}</div>
        <div class="card-price">${money(p.price)}${p.old_price ? `<span class="old">${money(p.old_price)}</span>` : ''}</div>
        <div class="card-reactions">👍 ${p.likes} &nbsp; 👎 ${p.dislikes}</div>
        <div class="card-add">Batafsil</div>
      </div>
    </div>
  `).join('');
  grid.querySelectorAll('.card').forEach(card => {
    card.addEventListener('click', () => openProduct(card.dataset.id));
  });
}

// ============ PRODUCT DETAIL ============
async function openProduct(id) {
  const p = await apiPublic(`/products/${id}`);
  const detail = document.getElementById('view-detail');
  const myReaction = await getMyReaction(id);

  detail.innerHTML = `
    <div class="page-wrap">
      <button class="back-btn" id="backBtn">←</button>
      ${p.image ? `<img class="detail-img" src="${p.image}">` : `<div class="detail-img placeholder">🪑</div>`}
    </div>
    <div class="detail-body">
      <div class="detail-name">${escapeHtml(p.name)}</div>
      <div class="detail-price">${money(p.price)}${p.old_price ? `<span class="old">${money(p.old_price)}</span>` : ''}</div>
      <div class="detail-desc">${escapeHtml(p.description || 'Tavsif kiritilmagan.')}</div>
      <div class="reaction-row">
        <button class="reaction-btn ${myReaction === 1 ? 'active-like' : ''}" id="likeBtn">👍 Yoqdi (${p.likes})</button>
        <button class="reaction-btn ${myReaction === -1 ? 'active-dislike' : ''}" id="dislikeBtn">👎 Yoqmadi (${p.dislikes})</button>
      </div>
    </div>
    <div class="sticky-bottom">
      <button class="btn btn-gold" id="addCartBtn">🛒 Savatchaga qo'shish — ${money(p.price)}</button>
    </div>
  `;
  document.getElementById('backBtn').onclick = () => showView('catalog');
  document.getElementById('addCartBtn').onclick = async () => {
    await api('/cart', { method: 'POST', body: { telegram_id: TG_ID, product_id: p.id, qty: 1 } });
    toast('Savatchaga qo\'shildi 🛒');
    refreshCartBadge();
  };
  document.getElementById('likeBtn').onclick = () => react(p.id, 1);
  document.getElementById('dislikeBtn').onclick = () => react(p.id, -1);

  showView('detail');
}

const reactionCache = {};
async function getMyReaction(productId) { return reactionCache[productId] || null; }

async function react(productId, value) {
  const r = await api('/react', { method: 'POST', body: { telegram_id: TG_ID, product_id: productId, value } });
  reactionCache[productId] = (reactionCache[productId] === value) ? null : value;
  document.getElementById('likeBtn').textContent = `👍 Yoqdi (${r.likes})`;
  document.getElementById('dislikeBtn').textContent = `👎 Yoqmadi (${r.dislikes})`;
  document.getElementById('likeBtn').classList.toggle('active-like', reactionCache[productId] === 1);
  document.getElementById('dislikeBtn').classList.toggle('active-dislike', reactionCache[productId] === -1);
  if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
}

// ============ CART ============
async function renderCart() {
  const items = await api(`/cart?telegram_id=${TG_ID}`);
  const view = document.getElementById('view-cart');
  cartCount = items.reduce((s, i) => s + i.qty, 0);
  refreshCartBadge();

  if (items.length === 0) {
    view.innerHTML = `<div class="topbar"><div class="brand">Savatcha</div></div>
      <div class="empty-state"><div class="emoji">🛒</div>Savatchangiz bo'sh<br><br>
      <button class="btn btn-outline" style="width:auto; padding:12px 24px;" onclick="showView('catalog')">Katalogga o'tish</button></div>`;
    return;
  }

  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  view.innerHTML = `
    <div class="topbar"><div class="brand">Savatcha</div></div>
    <div id="cartList"></div>
    <div class="cart-summary">
      <div class="cart-total-row"><span>Jami:</span><span>${money(total)}</span></div>
      <button class="btn btn-gold" id="toCheckoutBtn">Buyurtma berish</button>
    </div>
  `;
  const list = document.getElementById('cartList');
  list.innerHTML = items.map(it => `
    <div class="cart-item" data-id="${it.product_id}">
      ${it.image ? `<img src="${it.image}">` : `<div class="ph">🪑</div>`}
      <div class="info">
        <div class="name">${escapeHtml(it.name)}</div>
        <div class="price">${money(it.price)}</div>
        <div class="cart-del" data-del="${it.product_id}">O'chirish</div>
      </div>
      <div class="qty-ctrl">
        <button data-minus="${it.product_id}">−</button>
        <span>${it.qty}</span>
        <button data-plus="${it.product_id}">+</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('[data-plus]').forEach(b => b.onclick = () => changeQty(b.dataset.plus, items, 1));
  list.querySelectorAll('[data-minus]').forEach(b => b.onclick = () => changeQty(b.dataset.minus, items, -1));
  list.querySelectorAll('[data-del]').forEach(b => b.onclick = () => removeFromCart(b.dataset.del));
  document.getElementById('toCheckoutBtn').onclick = () => renderCheckout(items, total);
}

async function changeQty(productId, items, delta) {
  const it = items.find(i => String(i.product_id) === String(productId));
  const newQty = it.qty + delta;
  if (newQty <= 0) return removeFromCart(productId);
  await api('/cart', { method: 'POST', body: { telegram_id: TG_ID, product_id: productId, qty: newQty } });
  renderCart();
}

async function removeFromCart(productId) {
  await api(`/cart/${productId}?telegram_id=${TG_ID}`, { method: 'DELETE' });
  toast('O\'chirildi');
  renderCart();
}

async function refreshCartBadge() {
  const items = await api(`/cart?telegram_id=${TG_ID}`);
  const count = items.reduce((s, i) => s + i.qty, 0);
  const badge = document.getElementById('cartBadge');
  if (count > 0) { badge.style.display = 'flex'; badge.textContent = count; }
  else badge.style.display = 'none';
}

// ============ CHECKOUT ============
function renderCheckout(items, total) {
  const view = document.getElementById('view-checkout');
  const savedName = localStorage.getItem('gm_name') || (tgUser.first_name || '');
  const savedPhone = localStorage.getItem('gm_phone') || '';
  const savedAddress = localStorage.getItem('gm_address') || '';

  view.innerHTML = `
    <div class="page-wrap">
      <button class="back-btn" id="checkoutBack">←</button>
      <div class="topbar" style="padding-left:56px;"><div class="brand">Buyurtmani rasmiylashtirish</div></div>
    </div>
    <div class="detail-body" style="padding-top:16px;">
      <div class="field"><label>Ismingiz</label><input type="text" id="ck_name" value="${escapeAttr(savedName)}" required></div>
      <div class="field"><label>Telefon raqamingiz</label><input type="tel" id="ck_phone" value="${escapeAttr(savedPhone)}" placeholder="+998 90 000 00 00" required></div>
      <div class="field"><label>Yetkazib berish manzili</label><textarea id="ck_address" rows="2" placeholder="Shahar, tuman, ko'cha, uy">${escapeHtml(savedAddress)}</textarea></div>
      <div class="field"><label>Izoh (ixtiyoriy)</label><textarea id="ck_comment" rows="2" placeholder="Qo'shimcha izoh"></textarea></div>
      <div class="cart-total-row"><span>Jami to'lov:</span><span>${money(total)}</span></div>
    </div>
    <div class="sticky-bottom">
      <button class="btn btn-gold" id="submitOrderBtn">✅ Buyurtmani tasdiqlash</button>
    </div>
  `;
  document.getElementById('checkoutBack').onclick = () => showView('cart');
  document.getElementById('submitOrderBtn').onclick = async () => {
    const name = document.getElementById('ck_name').value.trim();
    const phone = document.getElementById('ck_phone').value.trim();
    const address = document.getElementById('ck_address').value.trim();
    const comment = document.getElementById('ck_comment').value.trim();
    if (!name || !phone) return toast('Ism va telefon raqamni kiriting');
    try {
      const res = await api('/checkout', { method: 'POST', body: { telegram_id: TG_ID, name, phone, address, comment } });
      localStorage.setItem('gm_name', name);
      localStorage.setItem('gm_phone', phone);
      localStorage.setItem('gm_address', address);
      toast(`Buyurtma #${res.order.id} qabul qilindi!`);
      if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
      refreshCartBadge();
      showView('orders');
      renderOrders();
    } catch (err) { toast(err.message); }
  };
  showView('checkout');
}

// ============ ORDERS ============
const STATUS_LABELS = { yangi: 'Yangi', tasdiqlandi: 'Tasdiqlandi', yetkazilmoqda: 'Yetkazilmoqda', yakunlandi: 'Yakunlandi', bekor_qilindi: 'Bekor qilindi' };

async function renderOrders() {
  const orders = await api(`/orders?telegram_id=${TG_ID}`);
  const view = document.getElementById('view-orders');
  if (orders.length === 0) {
    view.innerHTML = `<div class="topbar"><div class="brand">Buyurtmalarim</div></div>
      <div class="empty-state"><div class="emoji">📦</div>Hali buyurtmalar yo'q</div>`;
    return;
  }
  view.innerHTML = `<div class="topbar"><div class="brand">Buyurtmalarim</div></div><div style="padding-top:8px;">` +
    orders.map(o => `
      <div class="order-card">
        <div class="order-top">
          <span class="order-id">#${o.id}</span>
          <span class="status-pill status-${o.status}">${STATUS_LABELS[o.status] || o.status}</span>
        </div>
        <div class="order-items">${o.items.map(i => `${escapeHtml(i.product_name)} × ${i.qty}`).join('<br>')}</div>
        <div style="margin-top:8px; font-weight:700;">${money(o.total)}</div>
      </div>
    `).join('') + `</div>`;
}

// ============ PROFILE ============
async function renderProfile() {
  const view = document.getElementById('view-profile');
  view.innerHTML = `
    <div class="topbar"><div class="brand">Men</div></div>
    <div class="detail-body">
      <div class="field"><label>Ism</label><input type="text" value="${escapeAttr(tgUser.first_name || '')}" disabled></div>
      <div class="field"><label>Telegram username</label><input type="text" value="${escapeAttr(tgUser.username ? '@' + tgUser.username : '—')}" disabled></div>
      <div class="field"><label>Saqlangan telefon</label><input type="text" value="${escapeAttr(localStorage.getItem('gm_phone') || '—')}" disabled></div>
      <div class="field"><label>Saqlangan manzil</label><input type="text" value="${escapeAttr(localStorage.getItem('gm_address') || '—')}" disabled></div>
      <div style="margin-top:20px; color:var(--text-dim); font-size:13px; line-height:1.7;">
        🏬 <b>Gold Mebel</b><br>
        📍 Toshkent shahri<br>
        📞 +998 90 000 00 00<br>
        🕐 Har kuni 9:00 – 20:00
      </div>
    </div>
  `;
}

// ============ HELPERS ============
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
function escapeAttr(str) { return escapeHtml(str); }

// ============ START ============
(async function init() {
  try {
    await api('/register', { method: 'POST', body: { telegram_id: TG_ID, first_name: tgUser.first_name, last_name: tgUser.last_name, username: tgUser.username } });
    await loadCatalog();
    refreshCartBadge();
    if (tg && tg.setHeaderColor) { try { tg.setHeaderColor('#ffffff'); } catch (e) {} }
  } catch (err) {
    document.body.innerHTML = `<div class="empty-state"><div class="emoji">⚠️</div>${err.message}</div>`;
  }
})();
