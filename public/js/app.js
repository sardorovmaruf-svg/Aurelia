const ICONS = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM13 3v6h8V3zM3 21h8v-6H3z"/>',
  rooms:     '<path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-3"/><path d="M9 9v.01M9 12v.01M9 15v.01"/>',
  guests:    '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  bookings:  '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01"/>',
  logout:    '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  search:    '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>',
  plus:      '<path d="M12 5v14M5 12h14"/>',
  edit:      '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/>',
  trash:     '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  eye:       '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  close:     '<path d="M18 6 6 18M6 6l12 12"/>',
  check:     '<path d="M20 6 9 17l-5-5"/>',
  alert:     '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  back:      '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  menu:      '<path d="M3 12h18M3 6h18M3 18h18"/>',
  bed:       '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  key:       '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
};

function icon(name, cls = 'ico') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
}

const Auth = {
  TOKEN_KEY: 'aurelia_token',
  USER_KEY: 'aurelia_user',

  get token() { return localStorage.getItem(this.TOKEN_KEY); },
  get user() {
    try { return JSON.parse(localStorage.getItem(this.USER_KEY)); }
    catch { return null; }
  },
  save(token, user) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
  },
  logout() { this.clear(); location.href = 'login.html'; },

  requireAuth() {
    if (!this.token || !this.user) { location.href = 'login.html'; return null; }
    return this.user;
  },
  can(...roles) { return this.user && roles.includes(this.user.role); },
};

const API = {
  async request(method, path, body) {
    const opts = { method, headers: {} };
    if (Auth.token) opts.headers['Authorization'] = `Bearer ${Auth.token}`;
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }

    const res = await fetch(`/api${path}`, opts);

    if (res.status === 401) {
      Auth.clear();
      location.href = 'login.html';
      throw new Error('Session expired.');
    }

    let data = null;
    const text = await res.text();
    if (text) { try { data = JSON.parse(text); } catch { data = text; } }

    if (!res.ok) {
      const message = (data && data.error) ? data.error : `Request failed (${res.status}).`;
      throw new Error(message);
    }
    return data;
  },
  get(p) { return this.request('GET', p); },
  post(p, b) { return this.request('POST', p, b); },
  put(p, b) { return this.request('PUT', p, b); },
  patch(p, b) { return this.request('PATCH', p, b); },
  del(p) { return this.request('DELETE', p); },
};

const UI = {
  esc(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  money(n) {
    return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  },

  date(str) {
    if (!str) return '—';
    const d = new Date(str);
    if (isNaN(d)) return str;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  },

  initials(first, last) {
    const a = ((first || '').trim()[0] || '');
    const b = ((last || '').trim()[0] || '');
    return ((a + b) || (first || '?')[0] || '?').toUpperCase();
  },

  pill(value) {
    const cls = 's-' + String(value).toLowerCase().replace(/\s+/g, '-');
    const label = (window.I18N ? I18N.val(value) : value);
    return `<span class="pill ${cls}">${this.esc(label)}</span>`;
  },

  toast(message, type = 'ok') {
    let host = document.querySelector('.toasts');
    if (!host) {
      host = document.createElement('div');
      host.className = 'toasts';
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = icon(type === 'error' ? 'alert' : 'check') + `<span>${this.esc(message)}</span>`;
    host.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, 3200);
  },

    modal({ title, bodyHTML, confirmLabel = t('common.save'), cancelLabel = t('common.cancel'), danger = false, onConfirm }) {
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${this.esc(title)}</h3>
          <button class="iconbtn" data-close aria-label="Close">${icon('close')}</button>
        </div>
        <div class="modal-body">
          <div class="form-error" data-error></div>
          ${bodyHTML}
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" data-close>${this.esc(cancelLabel)}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${this.esc(confirmLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    const close = () => {
      overlay.classList.remove('open');
      setTimeout(() => overlay.remove(), 200);
    };
    const errorBox = overlay.querySelector('[data-error]');
    const showError = (msg) => { errorBox.textContent = msg; errorBox.classList.add('show'); };

    overlay.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });

    const confirmBtn = overlay.querySelector('[data-confirm]');
    confirmBtn.addEventListener('click', async () => {
      errorBox.classList.remove('show');
      if (!onConfirm) return close();
      confirmBtn.disabled = true;
      const original = confirmBtn.textContent;
      confirmBtn.textContent = t('common.working');
      try {
        await onConfirm({ close, root: overlay, showError });
      } catch (err) {
        showError(err.message || 'Something went wrong.');
        confirmBtn.disabled = false;
        confirmBtn.textContent = original;
      }
    });

    return { overlay, close, showError };
  },

    confirm({ title, message, confirmLabel = t('common.save'), danger = true, onConfirm }) {
    return this.modal({
      title,
      bodyHTML: `<p style="color:var(--ink-soft);font-size:14px;line-height:1.55">${this.esc(message)}</p>`,
      confirmLabel, danger, onConfirm,
    });
  },

    renderShell({ active, title, eyebrow = 'Aurelia Hotel', actionsHTML = '' }) {
    const user = Auth.user;
    const role = user.role;

    const items = [
      { id: 'dashboard', label: t('nav.dashboard'), href: 'index.html',    roles: ['admin', 'receptionist', 'housekeeper'] },
      { id: 'rooms',     label: t('nav.rooms'),     href: 'rooms.html',     roles: ['admin', 'receptionist', 'housekeeper'] },
      { id: 'guests',    label: t('nav.guests'),    href: 'guests.html',    roles: ['admin', 'receptionist'] },
      { id: 'bookings',  label: t('nav.bookings'),  href: 'bookings.html',  roles: ['admin', 'receptionist'] },
    ].filter(i => i.roles.includes(role));

    const navHTML = items.map(i =>
      `<a href="${i.href}" class="${i.id === active ? 'active' : ''}">${icon(i.id)}<span>${i.label}</span></a>`
    ).join('');

    document.body.innerHTML = `
      <div class="shell">
        <aside class="sidebar" id="sidebar">
          <div class="brand">
            <div class="mark">Aurelia<span class="dot">.</span></div>
            <div class="sub">${this.esc(t('app.suite'))}</div>
          </div>
          <nav class="nav">
            ${navHTML}
          </nav>
          <div class="sidebar-foot">
            <div class="who">
              <div class="avatar">${this.esc(this.initials(...(user.full_name || user.username).split(' ')))}</div>
              <div class="meta">
                <div class="name">${this.esc(user.full_name || user.username)}</div>
                <div class="role">${this.esc(t('role.' + role))}</div>
              </div>
            </div>
            <button class="btn-logout" id="logout-btn">${icon('logout')} ${this.esc(t('common.signout'))}</button>
          </div>
        </aside>
        <div class="scrim" id="scrim"></div>
        <div class="main">
          <header class="topbar">
            <div style="display:flex;align-items:center;gap:12px">
              <button class="menu-toggle" id="menu-toggle" aria-label="Menu">${icon('menu')}</button>
              <div class="titles">
                <div class="eyebrow">${this.esc(eyebrow)}</div>
                <h1>${this.esc(title)}</h1>
              </div>
            </div>
            <div class="right">${I18N.switcherHTML()}${actionsHTML}</div>
          </header>
          <main class="content" id="page-content"></main>
        </div>
      </div>`;

    document.getElementById('logout-btn').addEventListener('click', () => Auth.logout());
    I18N.bindSwitcher(document);

    const sidebar = document.getElementById('sidebar');
    const scrim = document.getElementById('scrim');
    const toggle = document.getElementById('menu-toggle');
    const openNav = () => { sidebar.classList.add('open'); scrim.classList.add('show'); };
    const closeNav = () => { sidebar.classList.remove('open'); scrim.classList.remove('show'); };
    toggle.addEventListener('click', openNav);
    scrim.addEventListener('click', closeNav);

    return document.getElementById('page-content');
  },

  loadingHTML() {
    return `<div class="loading"><div class="spinner"></div>${this.esc(t('common.loading'))}</div>`;
  },

  emptyHTML({ icon: ic = 'search', title, message }) {
    return `<div class="empty">${icon(ic)}<h3>${this.esc(title)}</h3><p>${this.esc(message)}</p></div>`;
  },
};

function debounce(fn, ms = 280) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

window.API = API;
window.Auth = Auth;
window.UI = UI;
window.icon = icon;
window.debounce = debounce;
