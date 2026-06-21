(function () {

  I18N.apply(document);

  const langHost = document.getElementById('lang-host');
  if (langHost) { langHost.innerHTML = I18N.switcherHTML(); I18N.bindSwitcher(langHost); }

  if (Auth.token && Auth.user) { location.replace('index.html'); return; }

  const userInput = document.getElementById('username');
  const passInput = document.getElementById('password');
  const btn = document.getElementById('login-btn');
  const errorBox = document.getElementById('login-error');

  function showError(msg) { errorBox.textContent = msg; errorBox.classList.add('show'); }
  function clearError() { errorBox.classList.remove('show'); }

  document.querySelectorAll('.creds .crow').forEach(row => {
    row.addEventListener('click', () => {
      userInput.value = row.dataset.user;
      passInput.value = row.dataset.pass;
      clearError();
      submit();
    });
  });

  async function submit() {
    clearError();
    const username = userInput.value.trim();
    const password = passInput.value;

    if (!username || !password) { showError(t('login.empty')); return; }

    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = t('login.signingIn');

    try {
      const { token, user } = await API.post('/auth/login', { username, password });
      Auth.save(token, user);
      location.href = 'index.html';
    } catch (err) {
      showError(t('login.failed'));
      btn.disabled = false;
      btn.textContent = label;
      passInput.focus();
      passInput.select();
    }
  }

  btn.addEventListener('click', submit);
  [userInput, passInput].forEach(el =>
    el.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); }));
})();
