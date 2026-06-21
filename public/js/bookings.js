(function () {
  const user = Auth.requireAuth();
  if (!user) return;
  if (!Auth.can('admin', 'receptionist')) { location.replace('index.html'); return; }

  const isAdmin = Auth.can('admin');
  const PAYMENT_STATUSES = ['Pending', 'Paid', 'Refunded'];
  const BOOKING_STATUSES = ['Reserved', 'Checked-In', 'Checked-Out', 'Cancelled'];

  const state = { search: '', payment: '', status: '' };
  let cache = {};

  const page = UI.renderShell({
    active: 'bookings', title: t('nav.bookings'),
    actionsHTML: `<button class="btn btn-primary" id="add-booking">${icon('plus')} ${t('bookings.add')}</button>`,
  });

  const opt = (v, sel) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${I18N.val(v)}</option>`;

  page.innerHTML = `
    <div class="toolbar">
      <div class="search">${icon('search')}
        <input id="search" type="text" placeholder="${t('bookings.searchPh')}" />
      </div>
      <select class="filter" id="filter-status">
        <option value="">${t('bookings.allStatuses')}</option>
        ${BOOKING_STATUSES.map(s => opt(s, '')).join('')}
      </select>
      <select class="filter" id="filter-payment">
        <option value="">${t('bookings.allPayments')}</option>
        ${PAYMENT_STATUSES.map(s => opt(s, '')).join('')}
      </select>
    </div>
    <div id="list">${UI.loadingHTML()}</div>`;

  const listEl = page.querySelector('#list');

  page.querySelector('#search').addEventListener('input', debounce(e => { state.search = e.target.value.trim(); load(); }));
  page.querySelector('#filter-status').addEventListener('change', e => { state.status = e.target.value; load(); });
  page.querySelector('#filter-payment').addEventListener('change', e => { state.payment = e.target.value; load(); });
  const addBtn = document.getElementById('add-booking');
  if (addBtn) addBtn.addEventListener('click', () => openForm(null));

  load();

  async function load() {
    const qs = new URLSearchParams();
    if (state.search) qs.set('search', state.search);
    if (state.status) qs.set('status', state.status);
    if (state.payment) qs.set('payment', state.payment);

    listEl.innerHTML = UI.loadingHTML();
    let bookings;
    try { bookings = await API.get(`/bookings?${qs.toString()}`); }
    catch (err) { listEl.innerHTML = UI.emptyHTML({ icon: 'alert', title: t('common.loadFail'), message: err.message }); return; }

    if (!bookings.length) {
      listEl.innerHTML = UI.emptyHTML({
        icon: 'bookings', title: t('bookings.none'),
        message: (state.search || state.status || state.payment) ? t('bookings.noneFilter') : t('bookings.noneEmpty'),
      });
      return;
    }

    cache = {};
    bookings.forEach(b => { cache[b.id] = b; });

    listEl.innerHTML = `
      <div class="table-wrap"><div class="table-scroll"><table>
        <thead><tr>
          <th>${t('col.guest')}</th><th>${t('col.room')}</th><th>${t('col.checkin')}</th><th>${t('col.checkout')}</th>
          <th>${t('col.amount')}</th><th>${t('col.payment')}</th><th>${t('col.status')}</th><th></th>
        </tr></thead>
        <tbody>${bookings.map(rowHTML).join('')}</tbody>
      </table></div></div>`;

    listEl.querySelectorAll('[data-checkin]').forEach(b => b.addEventListener('click', () => setStatus(Number(b.dataset.checkin), 'Checked-In')));
    listEl.querySelectorAll('[data-checkout]').forEach(b => b.addEventListener('click', () => setStatus(Number(b.dataset.checkout), 'Checked-Out')));
    listEl.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openForm(Number(b.dataset.edit))));
    listEl.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => remove(Number(b.dataset.del))));
  }

  function rowHTML(b) {
    let quick = '';
    if (b.booking_status === 'Reserved') quick = `<button class="btn btn-ghost btn-sm" data-checkin="${b.id}">${t('bookings.checkin')}</button>`;
    else if (b.booking_status === 'Checked-In') quick = `<button class="btn btn-ghost btn-sm" data-checkout="${b.id}">${t('bookings.checkout')}</button>`;
    const del = isAdmin ? `<button class="iconbtn danger" data-del="${b.id}">${icon('trash')}</button>` : '';

    return `
      <tr>
        <td><span class="linklike" onclick="location.href='guest.html?id=${b.guest_id}'">${UI.esc(b.first_name)} ${UI.esc(b.last_name)}</span>
            <div class="muted">${UI.esc(b.passport_number)}</div></td>
        <td class="cell-num"><strong>${UI.esc(b.room_number)}</strong><div class="muted">${I18N.val(b.room_type)}</div></td>
        <td>${UI.date(b.check_in_date)}</td>
        <td>${UI.date(b.check_out_date)}</td>
        <td class="cell-num">${UI.money(b.total_amount)}</td>
        <td>${UI.pill(b.payment_status)}</td>
        <td>${UI.pill(b.booking_status)}</td>
        <td><div class="row-actions">${quick}
          <button class="iconbtn" data-edit="${b.id}">${icon('edit')}</button>${del}</div></td>
      </tr>`;
  }

  async function setStatus(id, status) {
    const b = cache[id];
    try {
      await API.patch(`/bookings/${id}/status`, { booking_status: status });
      const note = status === 'Checked-In'
        ? t('bookings.checkedIn', { name: b.first_name, room: b.room_number })
        : t('bookings.checkedOut', { name: b.first_name, room: b.room_number });
      UI.toast(note);
      load();
    } catch (err) { UI.toast(err.message, 'error'); }
  }

  async function openForm(id) {
    const b = id ? cache[id] : null;
    let guests, rooms;
    try { [guests, rooms] = await Promise.all([API.get('/guests'), API.get('/rooms')]); }
    catch (err) { UI.toast(t('bookings.loadRefs') + ': ' + err.message, 'error'); return; }

    const guestOpts = guests.map(g =>
      `<option value="${g.id}" ${b && b.guest_id === g.id ? 'selected' : ''}>${UI.esc(g.first_name)} ${UI.esc(g.last_name)} · ${UI.esc(g.passport_number)}</option>`).join('');
    const roomOpts = rooms.map(r =>
      `<option value="${r.id}" data-price="${r.price_per_night}" ${b && b.room_id === r.id ? 'selected' : ''}>${UI.esc(r.room_number)} · ${I18N.val(r.room_type)} · ${UI.money(r.price_per_night)}</option>`).join('');

    const body = `
      <div class="field"><label>${t('bookings.fGuest')} <span class="req">*</span></label>
        <select id="f-guest"><option value="">${t('bookings.selGuest')}</option>${guestOpts}</select></div>
      <div class="field"><label>${t('bookings.fRoom')} <span class="req">*</span></label>
        <select id="f-room"><option value="">${t('bookings.selRoom')}</option>${roomOpts}</select></div>
      <div class="field-row">
        <div class="field"><label>${t('bookings.fCheckin')} <span class="req">*</span></label>
          <input id="f-in" type="date" value="${b ? UI.esc(b.check_in_date) : ''}" /></div>
        <div class="field"><label>${t('bookings.fCheckout')} <span class="req">*</span></label>
          <input id="f-out" type="date" value="${b ? UI.esc(b.check_out_date) : ''}" /></div>
      </div>
      <div class="field-row">
        <div class="field"><label>${t('bookings.fPayment')}</label>
          <select id="f-payment">${PAYMENT_STATUSES.map(s => opt(s, b ? b.payment_status : 'Pending')).join('')}</select></div>
        <div class="field"><label>${t('bookings.fStatus')}</label>
          <select id="f-status">${BOOKING_STATUSES.map(s => opt(s, b ? b.booking_status : 'Reserved')).join('')}</select></div>
      </div>
      <p class="muted-note" id="f-estimate">${t('bookings.estimateDefault')}</p>`;

    UI.modal({
      title: id ? t('bookings.editTitle') : t('bookings.addTitle'),
      bodyHTML: body, confirmLabel: id ? t('common.saveChanges') : t('common.save'),
      onConfirm: async ({ close, showError }) => {
        const payload = {
          guest_id: Number(document.getElementById('f-guest').value),
          room_id: Number(document.getElementById('f-room').value),
          check_in_date: document.getElementById('f-in').value,
          check_out_date: document.getElementById('f-out').value,
          payment_status: document.getElementById('f-payment').value,
          booking_status: document.getElementById('f-status').value,
        };
        if (!payload.guest_id) return showError(t('bookings.needGuest'));
        if (!payload.room_id) return showError(t('bookings.needRoom'));
        if (!payload.check_in_date || !payload.check_out_date) return showError(t('bookings.needDates'));
        if (new Date(payload.check_out_date) <= new Date(payload.check_in_date)) return showError(t('bookings.badDates'));
        if (id) { await API.put(`/bookings/${id}`, payload); UI.toast(t('bookings.updated')); }
        else { await API.post('/bookings', payload); UI.toast(t('bookings.created')); }
        close();
        load();
      },
    });

    const estimate = () => {
      const roomSel = document.getElementById('f-room');
      const price = Number(roomSel.selectedOptions[0]?.dataset.price || 0);
      const inD = document.getElementById('f-in').value;
      const outD = document.getElementById('f-out').value;
      const note = document.getElementById('f-estimate');
      if (price && inD && outD && new Date(outD) > new Date(inD)) {
        const nights = Math.max(1, Math.round((new Date(outD) - new Date(inD)) / 86400000));
        note.textContent = t('bookings.estimate', { n: nights, price: UI.money(price), total: UI.money(nights * price) });
      } else {
        note.textContent = t('bookings.estimateDefault');
      }
    };
    ['f-room', 'f-in', 'f-out'].forEach(g => document.getElementById(g).addEventListener('change', estimate));
    estimate();
  }

  function remove(id) {
    const b = cache[id];
    if (!b) return;
    UI.confirm({
      title: t('bookings.deleteTitle'),
      message: t('bookings.deleteMsg', { name: `${b.first_name} ${b.last_name}`, room: b.room_number }),
      confirmLabel: t('common.delete'),
      onConfirm: async ({ close }) => {
        await API.del(`/bookings/${id}`);
        close();
        UI.toast(t('bookings.deleted'));
        load();
      },
    });
  }
})();
