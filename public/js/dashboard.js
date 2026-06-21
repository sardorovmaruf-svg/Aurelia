(function () {
  const user = Auth.requireAuth();
  if (!user) return;

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return t('dash.morning');
    if (h < 18) return t('dash.afternoon');
    return t('dash.evening');
  })();

  const firstName = (user.full_name || user.username).split(' ')[0];

  const page = UI.renderShell({
    active: 'dashboard',
    title: `${greeting}, ${firstName}`,
    eyebrow: 'Aurelia Hotel',
  });

  page.innerHTML = UI.loadingHTML();
  load();

  async function load() {
    let data;
    try {
      data = await API.get('/dashboard/stats');
    } catch (err) {
      page.innerHTML = UI.emptyHTML({ icon: 'alert', title: t('common.loadFail'), message: err.message });
      return;
    }
    const full = data.role === 'admin' || data.role === 'receptionist';
    page.innerHTML = full ? fullDashboard(data) : housekeeperDashboard(data);
  }

  function occupancyPanel(r) {
    const total = r.total || 1;
    const pct = n => ((n / total) * 100).toFixed(1) + '%';
    return `
      <div class="card occ">
        <div class="panel-head">
          <h3>${t('dash.occupancy')}</h3>
          <span class="count">${t('dash.occupiedPct', { n: r.occupancyRate })}</span>
        </div>
        <div class="bar">
          <span class="seg-occupied"    style="width:${pct(r.occupied)}"></span>
          <span class="seg-available"   style="width:${pct(r.available)}"></span>
          <span class="seg-cleaning"    style="width:${pct(r.cleaning)}"></span>
          <span class="seg-maintenance" style="width:${pct(r.maintenance)}"></span>
        </div>
        <div class="legend">
          <div><span class="key seg-occupied"></span>${I18N.val('Occupied')} · ${r.occupied}</div>
          <div><span class="key seg-available"></span>${I18N.val('Available')} · ${r.available}</div>
          <div><span class="key seg-cleaning"></span>${I18N.val('Cleaning')} · ${r.cleaning}</div>
          <div><span class="key seg-maintenance"></span>${I18N.val('Maintenance')} · ${r.maintenance}</div>
        </div>
      </div>`;
  }

  function stat(kind, label, value) {
    return `<div class="stat ${kind}"><div class="label">${label}</div><div class="value">${value}</div></div>`;
  }

  function fullDashboard(d) {
    const r = d.rooms;
    const stats = `
      <div class="stat-grid">
        ${stat('info', t('dash.occupied'), `${r.occupied}<span style="font-size:16px;color:var(--ink-faint);font-weight:500"> / ${r.total}</span>`)}
        ${stat('ok', t('dash.available'), r.available)}
        ${stat('', t('dash.totalGuests'), d.guests)}
        ${stat('warn', t('dash.pending'), `<span class="money">${UI.money(d.pendingPayments)}</span>`)}
      </div>`;

    const arrivals = `
      <div class="card panel">
        <div class="panel-head">
          <h3>${t('dash.arrivals')}</h3>
          <span class="count">${t('dash.expected', { n: d.arrivalsToday.length })}</span>
        </div>
        ${d.arrivalsToday.length ? `
          <div class="table-scroll"><table>
            <thead><tr><th>${t('col.guest')}</th><th>${t('col.room')}</th><th>${t('col.checkin')}</th></tr></thead>
            <tbody>${d.arrivalsToday.map(a => `
              <tr><td>${UI.esc(a.first_name)} ${UI.esc(a.last_name)}</td>
                  <td class="cell-num">${UI.esc(a.room_number)}</td>
                  <td>${UI.date(a.check_in_date)}</td></tr>`).join('')}</tbody>
          </table></div>` :
          `<p class="muted-note" style="padding:8px 2px 4px">${t('dash.noArrivals')}</p>`}
      </div>`;

    const recent = `
      <div class="card panel">
        <div class="panel-head">
          <h3>${t('dash.recent')}</h3>
          <a href="bookings.html" class="count linklike">${t('dash.viewAll')}</a>
        </div>
        ${d.recentBookings.length ? `
          <div class="table-scroll"><table>
            <thead><tr><th>${t('col.guest')}</th><th>${t('col.room')}</th><th>${t('col.dates')}</th><th>${t('col.status')}</th></tr></thead>
            <tbody>${d.recentBookings.map(b => `
              <tr><td>${UI.esc(b.first_name)} ${UI.esc(b.last_name)}</td>
                  <td class="cell-num">${UI.esc(b.room_number)}</td>
                  <td class="muted">${UI.date(b.check_in_date)} – ${UI.date(b.check_out_date)}</td>
                  <td>${UI.pill(b.booking_status)}</td></tr>`).join('')}</tbody>
          </table></div>` :
          `<p class="muted-note" style="padding:8px 2px 4px">${t('dash.noBookings')}</p>`}
      </div>`;

    return `${stats}<div class="section-gap"></div>${occupancyPanel(r)}<div class="section-gap"></div><div class="dash-cols">${arrivals}${recent}</div>`;
  }

  function housekeeperDashboard(d) {
    const r = d.rooms;
    const stats = `
      <div class="stat-grid">
        ${stat('info', I18N.val('Occupied'), r.occupied)}
        ${stat('warn', t('dash.needsCleaning'), r.cleaning)}
        ${stat('ok', t('dash.available'), r.available)}
        ${stat('', t('dash.totalRooms'), r.total)}
      </div>`;
    return `${stats}<div class="section-gap"></div>${occupancyPanel(r)}<div class="section-gap"></div>
      <div class="card" style="padding:18px"><p class="muted-note">${t('dash.housekeeperNote')}</p></div>`;
  }
})();
