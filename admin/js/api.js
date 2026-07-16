const API = (() => {
  function token() { return localStorage.getItem('gm_token'); }
  function setToken(t) { localStorage.setItem('gm_token', t); }
  function clearToken() { localStorage.removeItem('gm_token'); localStorage.removeItem('gm_admin'); }
  function currentAdmin() {
    try { return JSON.parse(localStorage.getItem('gm_admin')); } catch { return null; }
  }
  function setAdmin(a) { localStorage.setItem('gm_admin', JSON.stringify(a)); }

  async function request(path, { method = 'GET', body, isForm = false } = {}) {
    const headers = {};
    const t = token();
    if (t) headers['Authorization'] = 'Bearer ' + t;
    if (!isForm && body) headers['Content-Type'] = 'application/json';

    const res = await fetch('/api' + path, {
      method,
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined
    });

    if (res.status === 401) {
      clearToken();
      window.location.reload();
      throw new Error('Sessiya tugagan.');
    }
    let data;
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok) throw new Error(data.error || 'Xatolik yuz berdi.');
    return data;
  }

  return {
    token, setToken, clearToken, currentAdmin, setAdmin,
    get: (p) => request(p),
    post: (p, body, isForm) => request(p, { method: 'POST', body, isForm }),
    put: (p, body, isForm) => request(p, { method: 'PUT', body, isForm }),
    del: (p) => request(p, { method: 'DELETE' }),
  };
})();

function toast(msg, type = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function money(n) {
  return Number(n || 0).toLocaleString('uz-UZ') + " so'm";
}

function fmtDate(s) {
  if (!s) return '-';
  const d = new Date(s.replace(' ', 'T') + 'Z');
  return d.toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
