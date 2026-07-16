// ============ LOGIN ============
const loginScreen = document.getElementById('loginScreen');
const appEl = document.getElementById('app');

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');
  errEl.style.display = 'none';
  try {
    const data = await API.post('/auth/login', { username, password });
    API.setToken(data.token);
    API.setAdmin(data.admin);
    boot();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  }
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  API.clearToken();
  window.location.reload();
});

function boot() {
  const admin = API.currentAdmin();
  if (!API.token() || !admin) {
    loginScreen.classList.remove('hidden');
    appEl.classList.add('hidden');
    return;
  }
  loginScreen.classList.add('hidden');
  appEl.classList.remove('hidden');
  document.getElementById('sidebarUserName').textContent = admin.full_name;
  document.getElementById('sidebarUserRole').textContent =
    admin.role === 'super_admin' ? 'Bosh admin' : admin.role === 'admin' ? 'Admin' : 'Ishchi';
  if (admin.role === 'worker') document.getElementById('navTeam').style.display = 'none';
  router();
}

// ============ ROUTER ============
const routes = { dashboard: renderDashboard, products: renderProducts, orders: renderOrders, team: renderTeam };
const titles = { dashboard: 'Boshqaruv paneli', products: 'Mahsulotlar', orders: 'Buyurtmalar', team: 'Jamoa' };

window.addEventListener('hashchange', router);

function router() {
  if (!API.token()) return;
  let route = (location.hash || '#/dashboard').replace('#/', '');
  if (!routes[route]) route = 'dashboard';
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.route === route));
  document.getElementById('pageTitle').textContent = titles[route];
  document.getElementById('content').innerHTML = '<div class="empty">Yuklanmoqda...</div>';
  routes[route]().catch(err => {
    document.getElementById('content').innerHTML = `<div class="empty">Xatolik: ${err.message}</div>`;
  });
}

// ============ MODAL ============
function openModal(html) {
  document.getElementById('modal').innerHTML = html;
  document.getElementById('modalBg').classList.add('open');
}
function closeModal() { document.getElementById('modalBg').classList.remove('open'); }
document.getElementById('modalBg').addEventListener('click', (e) => { if (e.target.id === 'modalBg') closeModal(); });

// ============ DASHBOARD ============
async function renderDashboard() {
  const s = await API.get('/stats/dashboard');
  const content = document.getElementById('content');
  const statusLabels = { yangi: 'Yangi', tasdiqlandi: 'Tasdiqlandi', yetkazilmoqda: 'Yetkazilmoqda', yakunlandi: 'Yakunlandi', bekor_qilindi: 'Bekor qilindi' };

  content.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="label">Jami buyurtmalar</div><div class="value">${s.totalOrders}</div></div>
      <div class="stat-card"><div class="label">Yangi buyurtmalar</div><div class="value">${s.newOrders}</div></div>
      <div class="stat-card"><div class="label">Yakunlangan savdo</div><div class="value">${money(s.totalRevenue)}</div></div>
      <div class="stat-card"><div class="label">Mijozlar</div><div class="value">${s.totalCustomers}</div></div>
      <div class="stat-card"><div class="label">Faol mahsulotlar</div><div class="value">${s.totalProducts}</div></div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>Eng ko'p sotilgan mahsulotlar</h2></div>
      <div class="panel-body">
        ${s.topProducts.length === 0 ? '<div class="empty">Hali ma\'lumot yo\'q</div>' : `
        <table>
          <thead><tr><th>Mahsulot</th><th>Sotilgan (dona)</th><th>👍 Layk</th><th>👎 Dislayk</th></tr></thead>
          <tbody>
            ${s.topProducts.map(p => `
              <tr>
                <td class="flex">${p.image ? `<img class="thumb" src="${p.image}">` : ''}<span>${escapeHtml(p.name)}</span></td>
                <td>${p.sold}</td>
                <td class="like">${p.likes}</td>
                <td class="dislike">${p.dislikes}</td>
              </tr>`).join('')}
          </tbody>
        </table>`}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>Buyurtmalar holati bo'yicha</h2></div>
      <div class="panel-body flex" style="flex-wrap:wrap; gap:12px;">
        ${s.ordersByStatus.length === 0 ? '<div class="empty">Hali ma\'lumot yo\'q</div>' :
          s.ordersByStatus.map(o => `<span class="badge badge-${o.status}">${statusLabels[o.status] || o.status}: ${o.c}</span>`).join('')}
      </div>
    </div>
  `;
}

// ============ MAHSULOTLAR ============
let __categories = [];

async function renderProducts() {
  const admin = API.currentAdmin();
  const canEdit = admin.role === 'super_admin' || admin.role === 'admin';
  const [products, categories] = await Promise.all([API.get('/products?all=1'), API.get('/categories')]);
  __categories = categories;
  const content = document.getElementById('content');

  content.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Kategoriyalar</h2>
        ${canEdit ? `<button class="btn btn-primary btn-sm" onclick="openCategoryModal()">+ Kategoriya</button>` : ''}
      </div>
      <div class="panel-body flex" style="flex-wrap:wrap; gap:10px;">
        ${categories.length === 0 ? '<div class="text-dim">Kategoriya yo\'q</div>' :
          categories.map(c => `
            <span class="badge" style="background:var(--surface-3); color:var(--text); display:flex; align-items:center; gap:8px;">
              ${c.icon} ${escapeHtml(c.name)}
              ${canEdit ? `<button class="modal-close" style="font-size:14px;" onclick="deleteCategory(${c.id})">✕</button>` : ''}
            </span>`).join('')}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h2>Mahsulotlar (${products.length})</h2>
        ${canEdit ? `<button class="btn btn-primary btn-sm" onclick="openProductModal()">+ Mahsulot qo'shish</button>` : ''}
      </div>
      <div class="panel-body" style="padding:0;">
        ${products.length === 0 ? '<div class="empty">Hali mahsulot qo\'shilmagan</div>' : `
        <table>
          <thead><tr><th></th><th>Nomi</th><th>Kategoriya</th><th>Narx</th><th>Ombor</th><th>👍/👎</th><th>Holat</th>${canEdit ? '<th></th>' : ''}</tr></thead>
          <tbody>
            ${products.map(p => `
              <tr>
                <td>${p.image ? `<img class="thumb" src="${p.image}">` : '🪑'}</td>
                <td>${escapeHtml(p.name)}</td>
                <td class="text-dim">${p.category_name || '-'}</td>
                <td>${money(p.price)}</td>
                <td>${p.stock}</td>
                <td class="reaction"><span class="like">👍${p.likes}</span> <span class="dislike">👎${p.dislikes}</span></td>
                <td>${p.is_active ? '<span class="badge badge-yakunlandi">faol</span>' : '<span class="badge badge-bekor_qilindi">o\'chirilgan</span>'}</td>
                ${canEdit ? `<td class="flex">
                  <button class="btn btn-ghost btn-sm" onclick='openProductModal(${JSON.stringify(p).replace(/'/g, "&#39;")})'>Tahrirlash</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id})">O'chirish</button>
                </td>` : ''}
              </tr>`).join('')}
          </tbody>
        </table>`}
      </div>
    </div>
  `;
}

function categoryOptions(selectedId) {
  return __categories.map(c => `<option value="${c.id}" ${selectedId == c.id ? 'selected' : ''}>${c.icon} ${escapeHtml(c.name)}</option>`).join('');
}

function openProductModal(p) {
  const editing = !!p;
  openModal(`
    <div class="modal-head"><h3>${editing ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot'}</h3><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="modal-body">
      <form id="productForm">
        <div class="field"><label>Nomi</label><input type="text" id="p_name" value="${editing ? escapeAttr(p.name) : ''}" required></div>
        <div class="field"><label>Tavsif</label><textarea id="p_description" rows="3">${editing ? escapeHtml(p.description || '') : ''}</textarea></div>
        <div class="row-2">
          <div class="field"><label>Narxi (so'm)</label><input type="number" id="p_price" value="${editing ? p.price : ''}" required></div>
          <div class="field"><label>Chegirmagacha narx</label><input type="number" id="p_old_price" value="${editing && p.old_price ? p.old_price : ''}"></div>
        </div>
        <div class="row-2">
          <div class="field"><label>Kategoriya</label><select id="p_category">${categoryOptions(editing ? p.category_id : null)}</select></div>
          <div class="field"><label>Ombordagi soni</label><input type="number" id="p_stock" value="${editing ? p.stock : 0}"></div>
        </div>
        <div class="field"><label>Rasm</label><input type="file" id="p_image" accept="image/*"></div>
        ${editing ? `<div class="field"><label class="flex"><input type="checkbox" id="p_active" ${p.is_active ? 'checked' : ''} style="width:auto;"> Faol (sotuvda)</label></div>` : ''}
        <button type="submit" class="btn btn-primary btn-block mt-16">${editing ? 'Saqlash' : 'Qo\'shish'}</button>
      </form>
    </div>
  `);

  document.getElementById('productForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('name', document.getElementById('p_name').value);
    fd.append('description', document.getElementById('p_description').value);
    fd.append('price', document.getElementById('p_price').value);
    fd.append('old_price', document.getElementById('p_old_price').value || '');
    fd.append('category_id', document.getElementById('p_category').value || '');
    fd.append('stock', document.getElementById('p_stock').value || 0);
    const file = document.getElementById('p_image').files[0];
    if (file) fd.append('image', file);
    if (editing) fd.append('is_active', document.getElementById('p_active').checked ? '1' : '0');

    try {
      if (editing) await API.put(`/products/${p.id}`, fd, true);
      else await API.post('/products', fd, true);
      closeModal();
      toast(editing ? 'Mahsulot yangilandi' : 'Mahsulot qo\'shildi');
      renderProducts();
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function deleteProduct(id) {
  if (!confirm('Mahsulotni o\'chirmoqchimisiz?')) return;
  try { await API.del(`/products/${id}`); toast('O\'chirildi'); renderProducts(); }
  catch (err) { toast(err.message, 'err'); }
}

function openCategoryModal() {
  openModal(`
    <div class="modal-head"><h3>Yangi kategoriya</h3><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="modal-body">
      <form id="catForm">
        <div class="row-2">
          <div class="field"><label>Emoji</label><input type="text" id="c_icon" value="🪑" required></div>
          <div class="field"><label>Nomi</label><input type="text" id="c_name" required></div>
        </div>
        <button type="submit" class="btn btn-primary btn-block mt-16">Qo'shish</button>
      </form>
    </div>
  `);
  document.getElementById('catForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await API.post('/categories', { name: document.getElementById('c_name').value, icon: document.getElementById('c_icon').value });
      closeModal(); toast('Kategoriya qo\'shildi'); renderProducts();
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function deleteCategory(id) {
  if (!confirm('Kategoriyani o\'chirmoqchimisiz?')) return;
  try { await API.del(`/categories/${id}`); toast('O\'chirildi'); renderProducts(); }
  catch (err) { toast(err.message, 'err'); }
}

// ============ BUYURTMALAR ============
const STATUS_LABELS = { yangi: 'Yangi', tasdiqlandi: 'Tasdiqlandi', yetkazilmoqda: 'Yetkazilmoqda', yakunlandi: 'Yakunlandi', bekor_qilindi: 'Bekor qilindi' };

async function renderOrders() {
  const admin = API.currentAdmin();
  const canAssign = admin.role === 'super_admin' || admin.role === 'admin';
  const [orders, workers] = await Promise.all([
    API.get('/orders'),
    canAssign ? API.get('/team/workers/list') : Promise.resolve([])
  ]);
  const content = document.getElementById('content');

  content.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Buyurtmalar (${orders.length})</h2>
        <select class="select-mini" id="statusFilter" onchange="filterOrders()">
          <option value="">Barchasi</option>
          ${Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
        </select>
      </div>
      <div class="panel-body" style="padding:0;">
        ${orders.length === 0 ? '<div class="empty">Hali buyurtma yo\'q</div>' : `
        <table>
          <thead><tr><th>#</th><th>Mijoz</th><th>Telefon</th><th>Summasi</th><th>Holat</th>${canAssign ? '<th>Ishchi</th>' : ''}<th>Sana</th></tr></thead>
          <tbody id="ordersBody">
            ${orders.map(o => orderRow(o, workers, canAssign)).join('')}
          </tbody>
        </table>`}
      </div>
    </div>
  `;
  window.__allOrders = orders;
  window.__workers = workers;
  window.__canAssign = canAssign;
}

function orderRow(o, workers, canAssign) {
  return `
    <tr data-status="${o.status}">
      <td>#${o.id}</td>
      <td>${escapeHtml(o.customer_name || '-')}<br><span class="text-dim" style="font-size:12px;">${o.items.length} mahsulot</span></td>
      <td>${escapeHtml(o.customer_phone || '-')}</td>
      <td>${money(o.total)}</td>
      <td>
        <select class="select-mini" onchange="updateOrderStatus(${o.id}, this.value)">
          ${Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </td>
      ${canAssign ? `<td>
        <select class="select-mini" onchange="assignWorker(${o.id}, this.value)">
          <option value="">— tayinlanmagan —</option>
          ${workers.map(w => `<option value="${w.id}" ${o.assigned_worker_id === w.id ? 'selected' : ''}>${escapeHtml(w.full_name)}</option>`).join('')}
        </select>
      </td>` : ''}
      <td class="text-dim">${fmtDate(o.created_at)}</td>
    </tr>`;
}

function filterOrders() {
  const val = document.getElementById('statusFilter').value;
  document.querySelectorAll('#ordersBody tr').forEach(tr => {
    tr.style.display = (!val || tr.dataset.status === val) ? '' : 'none';
  });
}

async function updateOrderStatus(id, status) {
  try { await API.put(`/orders/${id}/status`, { status }); toast('Holat yangilandi'); }
  catch (err) { toast(err.message, 'err'); renderOrders(); }
}

async function assignWorker(id, worker_id) {
  try { await API.put(`/orders/${id}/assign`, { worker_id: worker_id || null }); toast('Ishchi tayinlandi'); }
  catch (err) { toast(err.message, 'err'); renderOrders(); }
}

// ============ JAMOA ============
async function renderTeam() {
  const admin = API.currentAdmin();
  if (admin.role === 'worker') { location.hash = '#/dashboard'; return; }
  const team = await API.get('/team');
  const content = document.getElementById('content');
  const roleLabels = { super_admin: 'Bosh admin', admin: 'Admin', worker: 'Ishchi' };

  content.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Jamoa a'zolari (${team.length})</h2>
        ${admin.role === 'super_admin' ? `<button class="btn btn-primary btn-sm" onclick="openTeamModal()">+ A'zo qo'shish</button>` : ''}
      </div>
      <div class="panel-body" style="padding:0;">
        <table>
          <thead><tr><th>F.I.O.</th><th>Login</th><th>Rol</th><th>Telefon</th><th>Holat</th>${admin.role === 'super_admin' ? '<th></th>' : ''}</tr></thead>
          <tbody>
            ${team.map(t => `
              <tr>
                <td>${escapeHtml(t.full_name)}</td>
                <td class="text-dim">${escapeHtml(t.username)}</td>
                <td><span class="badge badge-${t.role}">${roleLabels[t.role]}</span></td>
                <td>${escapeHtml(t.phone || '-')}</td>
                <td>${t.is_active ? '<span class="badge badge-yakunlandi">faol</span>' : '<span class="badge badge-bekor_qilindi">bloklangan</span>'}</td>
                ${admin.role === 'super_admin' ? `<td class="flex">
                  <button class="btn btn-ghost btn-sm" onclick='openTeamModal(${JSON.stringify(t).replace(/'/g, "&#39;")})'>Tahrirlash</button>
                  ${t.id !== admin.id ? `<button class="btn btn-danger btn-sm" onclick="deleteTeamMember(${t.id})">O'chirish</button>` : ''}
                </td>` : ''}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openTeamModal(t) {
  const editing = !!t;
  openModal(`
    <div class="modal-head"><h3>${editing ? 'A\'zoni tahrirlash' : 'Yangi jamoa a\'zosi'}</h3><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="modal-body">
      <form id="teamForm">
        <div class="field"><label>F.I.O.</label><input type="text" id="t_name" value="${editing ? escapeAttr(t.full_name) : ''}" required></div>
        <div class="row-2">
          <div class="field"><label>Login</label><input type="text" id="t_username" value="${editing ? escapeAttr(t.username) : ''}" ${editing ? 'disabled' : ''} required></div>
          <div class="field"><label>Telefon</label><input type="text" id="t_phone" value="${editing ? escapeAttr(t.phone || '') : ''}"></div>
        </div>
        <div class="row-2">
          <div class="field"><label>Rol</label>
            <select id="t_role">
              <option value="worker" ${editing && t.role === 'worker' ? 'selected' : ''}>Ishchi</option>
              <option value="admin" ${editing && t.role === 'admin' ? 'selected' : ''}>Admin</option>
              <option value="super_admin" ${editing && t.role === 'super_admin' ? 'selected' : ''}>Bosh admin</option>
            </select>
          </div>
          <div class="field"><label>Parol ${editing ? '(bo\'sh qoldirsa o\'zgarmaydi)' : ''}</label><input type="password" id="t_password" ${editing ? '' : 'required'}></div>
        </div>
        <button type="submit" class="btn btn-primary btn-block mt-16">${editing ? 'Saqlash' : 'Qo\'shish'}</button>
      </form>
    </div>
  `);

  document.getElementById('teamForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      full_name: document.getElementById('t_name').value,
      phone: document.getElementById('t_phone').value,
      role: document.getElementById('t_role').value,
      password: document.getElementById('t_password').value || undefined,
    };
    try {
      if (editing) {
        await API.put(`/team/${t.id}`, payload);
      } else {
        payload.username = document.getElementById('t_username').value;
        await API.post('/team', payload);
      }
      closeModal(); toast(editing ? 'Yangilandi' : 'Qo\'shildi'); renderTeam();
    } catch (err) { toast(err.message, 'err'); }
  });
}

async function deleteTeamMember(id) {
  if (!confirm('Ushbu a\'zoni o\'chirmoqchimisiz?')) return;
  try { await API.del(`/team/${id}`); toast('O\'chirildi'); renderTeam(); }
  catch (err) { toast(err.message, 'err'); }
}

// ============ UTIL ============
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
function escapeAttr(str) { return escapeHtml(str); }

// ============ START ============
boot();
