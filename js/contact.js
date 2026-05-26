// Contact form: client-side validation + Netlify Forms submission via AJAX.
// On Netlify production: submissions go to your Netlify Forms dashboard
// and trigger an email notification (configured in Netlify Site settings → Forms).
// Locally (file:// or non-Netlify host): we detect that and simulate success
// so the form is testable before deploy.
(function () {
  var form = document.getElementById('contact-form');
  if (!form) return;
  var success = document.getElementById('contact-success');
  var successName = document.getElementById('contact-success-name');
  var errorBox = document.getElementById('contact-error');
  var submitBtn = form.querySelector('button[type="submit"]');

  function showError(field, msg) {
    var wrap = form.querySelector('[data-field="' + field + '"]');
    if (!wrap) return;
    var input = wrap.querySelector('.input, .consent');
    if (input) input.classList.add('err');
    var msgEl = wrap.querySelector('.err-msg');
    if (msgEl) msgEl.textContent = msg;
  }
  function clearError(field) {
    var wrap = form.querySelector('[data-field="' + field + '"]');
    if (!wrap) return;
    wrap.querySelectorAll('.err').forEach(function (n) { n.classList.remove('err'); });
    var msgEl = wrap.querySelector('.err-msg');
    if (msgEl) msgEl.textContent = '';
  }

  form.addEventListener('input', function (e) {
    var name = e.target.name;
    if (name) clearError(name);
  });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var data = new FormData(form);

    // Honeypot — if a bot filled it, silently pretend success.
    if ((data.get('bot-field') || '').toString().trim()) {
      if (successName) successName.textContent = (data.get('firstName') || '').toString().trim();
      form.style.display = 'none';
      if (success) success.style.display = 'block';
      return;
    }

    var firstName = (data.get('firstName') || '').toString().trim();
    var lastName = (data.get('lastName') || '').toString().trim();
    var email = (data.get('email') || '').toString().trim();
    var phone = (data.get('phone') || '').toString().trim();
    var consent = !!data.get('consent');

    var ok = true;
    if (!firstName) { showError('firstName', 'Required'); ok = false; }
    if (!lastName) { showError('lastName', 'Required'); ok = false; }
    if (!email) { showError('email', 'Required'); ok = false; }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError('email', 'Enter a valid email'); ok = false; }
    if (!phone) { showError('phone', 'Required'); ok = false; }
    else if (phone.replace(/\D/g, '').length < 7) { showError('phone', 'Enter a valid phone'); ok = false; }
    if (!consent) { showError('consent', 'You must consent to be contacted'); ok = false; }
    if (!ok) return;

    function showSuccess() {
      if (successName) successName.textContent = firstName;
      form.style.display = 'none';
      if (success) success.style.display = 'block';
    }
    function showFail() {
      if (errorBox) errorBox.style.display = 'block';
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit';
    }

    // Local/dev: skip the real POST so the form is testable without Netlify.
    var isLocal = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (isLocal) {
      console.warn('[CapEV Contact] Local mode — submission not sent. Payload:', Object.fromEntries(data.entries()));
      showSuccess();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';
    if (errorBox) errorBox.style.display = 'none';

    // Netlify Forms accepts a standard form-encoded POST to any path on your site,
    // as long as the form-name hidden field matches a declared form.
    fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(data).toString()
    }).then(function (res) {
      if (res.ok) showSuccess();
      else showFail();
    }).catch(function (err) {
      console.error('[CapEV Contact] Submit error:', err);
      showFail();
    });
  });
})();
