(function () {
  const user = Auth.requireAuth();
  if (!user) return;

  const ROOM_TYPES = ['Standard', 'Deluxe', 'Suite', 'Family'];
  const ROOM_STATUSES = ['Available', 'Occupied', 'Cleaning', 'Maintenance'];

  const isAdmin = Auth.can('admin');
  const canSetStatus = Auth.can('admin', 'housekeeper');

  const state = { search: '', status: '', type: '' };
  let cache = {};

  const actionsHTML = isAdmin
    ? `<button class="btn btn-primary" id="add-room">${icon('plus')} ${t('rooms.add')}</button>` : '';

  const page = UI.renderShell({ active: 'rooms', title: t('nav.rooms'), actionsHTML });

  const opt = (v, sel) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${I18N.val(v)}</option>`;

  page.innerHTML = `
    <div class="toolbar">
      <div class="search">${icon('search')}
        <input id="search" type="text" placeholder="${t('rooms.searchPh')}" />
      </div>
      <select class="filter" id="filter-status">
        <option value="">${t('rooms.allStatuses')}</option>
        ${ROOM_STATUSES.map(s => opt(s, '')).join('')}
      </select>
      <select class="filter" id="filter-type">
        <option value="">${t('rooms.allTypes')}</option>
        ${ROOM_TYPES.map(s => opt(s, '')).join('')}
      </select>
    </div>
    <div id="list">${UI.loadingHTML()}</div>`;

  const listEl = page.querySelector('#list');

  page.querySelector('#search').addEventListener('input', debounce(e => { state.search = e.target.value.trim(); load(); }));
  page.querySelector('#filter-status').addEventListener('change', e => { state.status = e.target.value; load(); });
  page.querySelector('#filter-type').addEventListener('change', e => { state.type = e.target.value; load(); });
  const addBtn = document.getElementById('add-room');
  if (addBtn) addBtn.addEventListener('click', () => openForm(null));

  load();

  async function load() {
    const qs = new URLSearchParams();
    if (state.search) qs.set('search', state.search);
    if (state.status) qs.set('status', state.status);
    if (state.type) qs.set('type', state.type);

    listEl.innerHTML = UI.loadingHTML();
    let rooms;
    try { rooms = await API.get(`/rooms?${qs.toString()}`); }
    catch (err) { listEl.innerHTML = UI.emptyHTML({ icon: 'alert', title: t('common.loadFail'), message: err.message }); return; }

    if (!rooms.length) {
      listEl.innerHTML = UI.emptyHTML({
        icon: 'rooms', title: t('rooms.none'),
        message: (state.search || state.status || state.type) ? t('rooms.noneFilter') : t('rooms.noneEmpty'),
      });
      return;
    }

    cache = {};
    rooms.forEach(r => { cache[r.id] = r; });

    listEl.innerHTML = `
      <div class="table-wrap"><div class="table-scroll"><table>
        <thead><tr>
          <th>${t('col.room')}</th><th>${t('col.type')}</th><th>${t('col.price')}</th>
          <th>${t('col.capacity')}</th><th>${t('col.status')}</th><th></th>
        </tr></thead>
        <tbody>${rooms.map(rowHTML).join('')}</tbody>
      </table></div></div>`;

    listEl.querySelectorAll('[data-status]').forEach(b => b.addEventListener('click', () => openStatus(Number(b.dataset.status))));
    listEl.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openForm(Number(b.dataset.edit))));
    listEl.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => remove(Number(b.dataset.del))));
  }

  function rowHTML(r) {
    let actions = '';
    if (isAdmin) {
      actions = `<button class="iconbtn" data-edit="${r.id}" title="${t('common.saveChanges')}">${icon('edit')}</button>
                 <button class="iconbtn danger" data-del="${r.id}">${icon('trash')}</button>`;
    } else if (canSetStatus) {
      actions = `<button class="btn btn-ghost btn-sm" data-status="${r.id}">${t('rooms.changeStatus')}</button>`;
    }
    const adminStatus = isAdmin
      ? `<button class="btn btn-ghost btn-sm" data-status="${r.id}" style="margin-right:4px">${t('rooms.statusShort')}</button>` : '';

    return `
      <tr>
        <td class="cell-num"><strong>${UI.esc(r.room_number)}</strong></td>
        <td>${I18N.val(r.room_type)}</td>
        <td class="cell-num">${UI.money(r.price_per_night)}</td>
        <td class="cell-num">${r.capacity} ${t('common.guests')}</td>
        <td>${UI.pill(r.status)}</td>
        <td><div class="row-actions">${adminStatus}${actions}</div></td>
      </tr>`;
  }

  function openStatus(id) {
    const r = cache[id];
    if (!r) return;
    const body = `
      <p class="muted-note" style="margin-bottom:14px"><strong>${UI.esc(r.room_number)}</strong> — ${I18N.val(r.room_type)}</p>
      <div class="field"><label>${t('rooms.fStatus')}</label>
        <select id="f-status">${ROOM_STATUSES.map(s => opt(s, r.status)).join('')}</select>
      </div>`;
    UI.modal({
      title: t('rooms.statusTitle'), bodyHTML: body, confirmLabel: t('common.save'),
      onConfirm: async ({ close }) => {
        const status = document.getElementById('f-status').value;
        await API.patch(`/rooms/${id}/status`, { status });
        close();
        UI.toast(t('rooms.statusSet', { n: r.room_number, s: I18N.val(status) }));
        load();
      },
    });
  }

  function openForm(id) {
    const r = id ? cache[id] : null;
    const body = `
      <div class="field-row">
        <div class="field"><label>${t('rooms.fNumber')} <span class="req">*</span></label>
          <input id="f-number" type="text" value="${r ? UI.esc(r.room_number) : ''}" /></div>
        <div class="field"><label>${t('rooms.fType')} <span class="req">*</span></label>
          <select id="f-type">${ROOM_TYPES.map(s => opt(s, r ? r.room_type : 'Standard')).join('')}</select></div>
      </div>
      <div class="field-row">
        <div class="field"><label>${t('rooms.fPrice')} <span class="req">*</span></label>
          <input id="f-price" type="number" min="0" step="1" value="${r ? r.price_per_night : ''}" /></div>
        <div class="field"><label>${t('rooms.fCapacity')} <span class="req">*</span></label>
          <input id="f-capacity" type="number" min="1" step="1" value="${r ? r.capacity : ''}" /></div>
      </div>
      <div class="field"><label>${t('rooms.fStatus')}</label>
        <select id="f-status">${ROOM_STATUSES.map(s => opt(s, r ? r.status : 'Available')).join('')}</select></div>`;

    UI.modal({
      title: id ? t('rooms.editTitle', { n: r.room_number }) : t('rooms.addTitle'),
      bodyHTML: body, confirmLabel: id ? t('common.saveChanges') : t('common.save'),
      onConfirm: async ({ close, showError }) => {
        const payload = {
          room_number: document.getElementById('f-number').value.trim(),
          room_type: document.getElementById('f-type').value,
          price_per_night: document.getElementById('f-price').value,
          capacity: document.getElementById('f-capacity').value,
          status: document.getElementById('f-status').value,
        };
        if (!payload.room_number) return showError(t('rooms.needNumber'));
        if (id) { await API.put(`/rooms/${id}`, payload); UI.toast(t('rooms.updated', { n: payload.room_number })); }
        else { await API.post('/rooms', payload); UI.toast(t('rooms.created', { n: payload.room_number })); }
        close();
        load();
      },
    });
  }

  function remove(id) {
    const r = cache[id];
    if (!r) return;
    UI.confirm({
      title: t('rooms.deleteTitle', { n: r.room_number }),
      message: t('rooms.deleteMsg', { n: r.room_number }),
      confirmLabel: t('common.delete'),
      onConfirm: async ({ close }) => {
        await API.del(`/rooms/${id}`);
        close();
        UI.toast(t('rooms.deleted', { n: r.room_number }));
        load();
      },
    });
  }
})();
