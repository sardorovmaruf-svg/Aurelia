(function () {
  const user = Auth.requireAuth();
  if (!user) return;
  if (!Auth.can('admin', 'receptionist')) { location.replace('index.html'); return; }

  const isAdmin = Auth.can('admin');
  const state = { search: '' };
  let cache = {};

  const page = UI.renderShell({
    active: 'guests', title: t('nav.guests'),
    actionsHTML: `<button class="btn btn-primary" id="add-guest">${icon('plus')} ${t('guests.add')}</button>`,
  });

  page.innerHTML = `
    <div class="toolbar">
      <div class="search">${icon('search')}
        <input id="search" type="text" placeholder="${t('guests.searchPh')}" />
      </div>
    </div>
    <div id="list">${UI.loadingHTML()}</div>`;

  const listEl = page.querySelector('#list');

  page.querySelector('#search').addEventListener('input', debounce(e => { state.search = e.target.value.trim(); load(); }));
  const addBtn = document.getElementById('add-guest');
  if (addBtn) addBtn.addEventListener('click', () => openForm(null));

  load();

  async function load() {
    const qs = new URLSearchParams();
    if (state.search) qs.set('search', state.search);

    listEl.innerHTML = UI.loadingHTML();
    let guests;
    try { guests = await API.get(`/guests?${qs.toString()}`); }
    catch (err) { listEl.innerHTML = UI.emptyHTML({ icon: 'alert', title: t('common.loadFail'), message: err.message }); return; }

    if (!guests.length) {
      listEl.innerHTML = UI.emptyHTML({
        icon: 'guests', title: t('guests.none'),
        message: state.search ? t('guests.noneFilter') : t('guests.noneEmpty'),
      });
      return;
    }

    cache = {};
    guests.forEach(g => { cache[g.id] = g; });

    listEl.innerHTML = `
      <div class="table-wrap"><div class="table-scroll"><table>
        <thead><tr>
          <th>${t('col.guest')}</th><th>${t('col.passport')}</th><th>${t('col.phone')}</th>
          <th>${t('col.email')}</th><th>${t('col.bookings')}</th><th></th>
        </tr></thead>
        <tbody>${guests.map(rowHTML).join('')}</tbody>
      </table></div></div>`;

    listEl.querySelectorAll('[data-view]').forEach(el => el.addEventListener('click', () => { location.href = `guest.html?id=${el.dataset.view}`; }));
    listEl.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openForm(Number(b.dataset.edit)); }));
    listEl.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); remove(Number(b.dataset.del)); }));
  }

  function rowHTML(g) {
    const del = isAdmin ? `<button class="iconbtn danger" data-del="${g.id}">${icon('trash')}</button>` : '';
    return `
      <tr>
        <td><span class="linklike" data-view="${g.id}">${UI.esc(g.first_name)} ${UI.esc(g.last_name)}</span></td>
        <td class="cell-num">${UI.esc(g.passport_number)}</td>
        <td>${UI.esc(g.phone)}</td>
        <td class="muted">${g.email ? UI.esc(g.email) : '—'}</td>
        <td class="cell-num">${g.booking_count}</td>
        <td><div class="row-actions">
          <button class="iconbtn" data-view="${g.id}">${icon('eye')}</button>
          <button class="iconbtn" data-edit="${g.id}">${icon('edit')}</button>
          ${del}
        </div></td>
      </tr>`;
  }

  function openForm(id) {
    const g = id ? cache[id] : null;
    const body = `
      <div class="field-row">
        <div class="field"><label>${t('guests.fFirst')} <span class="req">*</span></label>
          <input id="f-first" type="text" value="${g ? UI.esc(g.first_name) : ''}" /></div>
        <div class="field"><label>${t('guests.fLast')} <span class="req">*</span></label>
          <input id="f-last" type="text" value="${g ? UI.esc(g.last_name) : ''}" /></div>
      </div>
      <div class="field-row">
        <div class="field"><label>${t('guests.fPassport')} <span class="req">*</span></label>
          <input id="f-passport" type="text" value="${g ? UI.esc(g.passport_number) : ''}" /></div>
        <div class="field"><label>${t('guests.fPhone')} <span class="req">*</span></label>
          <input id="f-phone" type="text" value="${g ? UI.esc(g.phone) : ''}" /></div>
      </div>
      <div class="field"><label>${t('guests.fEmail')}</label>
        <input id="f-email" type="email" value="${g && g.email ? UI.esc(g.email) : ''}" placeholder="${t('common.optional')}" /></div>
      <div class="field"><label>${t('guests.fAddress')}</label>
        <textarea id="f-address" placeholder="${t('common.optional')}">${g && g.address ? UI.esc(g.address) : ''}</textarea></div>`;

    UI.modal({
      title: id ? t('guests.editTitle') : t('guests.addTitle'),
      bodyHTML: body, confirmLabel: id ? t('common.saveChanges') : t('common.save'),
      onConfirm: async ({ close, showError }) => {
        const payload = {
          first_name: document.getElementById('f-first').value.trim(),
          last_name: document.getElementById('f-last').value.trim(),
          passport_number: document.getElementById('f-passport').value.trim(),
          phone: document.getElementById('f-phone').value.trim(),
          email: document.getElementById('f-email').value.trim(),
          address: document.getElementById('f-address').value.trim(),
        };
        if (!payload.first_name || !payload.last_name) return showError(t('guests.needName'));
        if (!payload.passport_number) return showError(t('guests.needPassport'));
        if (!payload.phone) return showError(t('guests.needPhone'));
        if (id) { await API.put(`/guests/${id}`, payload); UI.toast(t('guests.updated')); }
        else { await API.post('/guests', payload); UI.toast(t('guests.created')); }
        close();
        load();
      },
    });
  }

  function remove(id) {
    const g = cache[id];
    if (!g) return;
    UI.confirm({
      title: t('guests.deleteTitle', { name: `${g.first_name} ${g.last_name}` }),
      message: t('guests.deleteMsg'),
      confirmLabel: t('common.delete'),
      onConfirm: async ({ close }) => {
        await API.del(`/guests/${id}`);
        close();
        UI.toast(t('guests.deleted'));
        load();
      },
    });
  }
})();
