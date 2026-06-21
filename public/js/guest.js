(function () {
  const user = Auth.requireAuth();
  if (!user) return;
  if (!Auth.can('admin', 'receptionist')) { location.replace('index.html'); return; }

  const id = new URLSearchParams(location.search).get('id');

  const page = UI.renderShell({ active: 'guests', title: t('guest.title') });
  page.innerHTML = `
    <a href="guests.html" class="back-link">${icon('back')} ${t('guest.back')}</a>
    <div id="profile">${UI.loadingHTML()}</div>`;

  const host = page.querySelector('#profile');

  if (!id) {
    host.innerHTML = UI.emptyHTML({ icon: 'alert', title: t('guest.noSelected'), message: t('guest.noSelectedMsg') });
    return;
  }

  load();

  async function load() {
    let g;
    try { g = await API.get(`/guests/${id}`); }
    catch (err) { host.innerHTML = UI.emptyHTML({ icon: 'alert', title: t('guest.loadFail'), message: err.message }); return; }
    render(g);
  }

  function render(g) {
    const bookings = g.bookings || [];
    const totalSpend = bookings.filter(b => b.payment_status === 'Paid')
      .reduce((s, b) => s + Number(b.total_amount || 0), 0);

    const rows = bookings.map(b => `
      <tr>
        <td class="cell-num"><strong>${UI.esc(b.room_number)}</strong><div class="muted">${I18N.val(b.room_type)}</div></td>
        <td>${UI.date(b.check_in_date)}</td>
        <td>${UI.date(b.check_out_date)}</td>
        <td class="cell-num">${UI.money(b.total_amount)}</td>
        <td>${UI.pill(b.payment_status)}</td>
        <td>${UI.pill(b.booking_status)}</td>
      </tr>`).join('');

    host.innerHTML = `
      <div class="profile-grid">
        <div class="card profile-card">
          <div class="big-avatar">${UI.esc(UI.initials(g.first_name, g.last_name))}</div>
          <h2>${UI.esc(g.first_name)} ${UI.esc(g.last_name)}</h2>
          <div class="profile-meta">
            <div class="item"><span class="k">${t('col.passport')}</span><span class="v">${UI.esc(g.passport_number)}</span></div>
            <div class="item"><span class="k">${t('col.phone')}</span><span class="v">${UI.esc(g.phone)}</span></div>
            <div class="item"><span class="k">${t('col.email')}</span><span class="v">${g.email ? UI.esc(g.email) : '—'}</span></div>
            <div class="item"><span class="k">${t('guest.address')}</span><span class="v">${g.address ? UI.esc(g.address) : '—'}</span></div>
            <div class="item"><span class="k">${t('col.bookings')}</span><span class="v">${bookings.length}</span></div>
            <div class="item"><span class="k">${t('guest.totalPaid')}</span><span class="v">${UI.money(totalSpend)}</span></div>
          </div>
        </div>
        <div class="card panel">
          <div class="panel-head">
            <h3>${t('guest.bookingsTitle')}</h3>
            <span class="count">${t('guest.count', { n: bookings.length })}</span>
          </div>
          ${bookings.length ? `
            <div class="table-scroll"><table>
              <thead><tr>
                <th>${t('col.room')}</th><th>${t('col.checkin')}</th><th>${t('col.checkout')}</th>
                <th>${t('col.amount')}</th><th>${t('col.payment')}</th><th>${t('col.status')}</th>
              </tr></thead>
              <tbody>${rows}</tbody>
            </table></div>` :
            `<p class="muted-note" style="padding:10px 2px">${t('guest.noBookings')}</p>`}
        </div>
      </div>`;
  }
})();
