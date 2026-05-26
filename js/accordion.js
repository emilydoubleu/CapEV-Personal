// Benefits accordion — single-open behaviour.
(function () {
  var buttons = document.querySelectorAll('.benefits-accordion [data-acc]');
  if (!buttons.length) return;
  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var item = btn.parentElement;
      var opened = item.classList.contains('open');
      item.parentElement.querySelectorAll('.acc-item').forEach(function (it) {
        it.classList.remove('open');
        it.querySelector('[data-acc]').setAttribute('aria-expanded', 'false');
      });
      if (!opened) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });
})();
