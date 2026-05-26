// Home page: compute totals, animate tickers, render featured locations.
(function () {
  if (!window.CHARGERS) return;

  // Totals
  var totalChargers = window.CHARGERS.reduce(function (s, c) { return s + c.chargers; }, 0);
  var totalLocations = window.CHARGERS.length;
  var totalCities = (function () {
    var s = new Set();
    window.CHARGERS.forEach(function (c) { s.add(c.city); });
    return s.size;
  })();

  // Animated counter
  function animate(el, target) {
    if (!el) return;
    var t0 = null;
    var duration = 1400;
    var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
    var start = function (now) {
      if (!t0) t0 = now;
      var t = Math.min(1, (now - t0) / duration);
      el.textContent = String(Math.round(target * ease(t)));
      if (t < 1) requestAnimationFrame(start);
    };
    var run = function () { requestAnimationFrame(start); };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { run(); io.disconnect(); } });
      }, { threshold: 0.4 });
      io.observe(el);
    } else { run(); }
  }
  animate(document.querySelector('[data-stat="chargers"]'), totalChargers);
  animate(document.querySelector('[data-stat="locations"]'), totalLocations);
  animate(document.querySelector('[data-stat="cities"]'), totalCities);

  // Featured locations
  // Country override: 'CA' | 'US' | 'AUTO'. Uses timezone for AUTO.
  function detectCountry() {
    var override = (window.FEATURED_COUNTRY_OVERRIDE || 'AUTO').toUpperCase();
    if (override === 'CA' || override === 'US') return override;
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      var us = /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Adak|Boise|Detroit|Indiana|Kentucky|Menominee|Juneau|Honolulu|Sitka|Yakutat|Nome|Metlakatla|Indianapolis|North_Dakota)|Pacific\/(Honolulu|Pago_Pago|Guam|Saipan))/;
      var ca = /^America\/(Vancouver|Toronto|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Whitehorse|Yellowknife|Iqaluit|Dawson|Inuvik|Rankin_Inlet|Cambridge_Bay|Resolute|Atikokan|Blanc-Sablon|Creston|Fort_Nelson|Goose_Bay|Moncton|Nipigon|Pangnirtung|Rainy_River|Swift_Current|Thunder_Bay|Glace_Bay|Coral_Harbour|Montreal|Ottawa)/;
      if (ca.test(tz)) return 'CA';
      if (us.test(tz)) return 'US';
      return 'CA';
    } catch (e) { return 'CA'; }
  }
  var country = detectCountry();
  var ids = country === 'US' ? (window.FEATURED_US || []) : (window.FEATURED_CA || []);
  var byId = {};
  window.CHARGERS.forEach(function (c) { byId[c.id] = c; });
  var featured = ids.map(function (id) { return byId[id]; }).filter(Boolean);

  var grid = document.getElementById('featured-grid');
  if (grid && featured.length) {
    grid.innerHTML = featured.map(function (c) {
      var photo = c.photo ? '<img src="' + c.photo + '" alt="' + c.name + '" loading="lazy" />' : '';
      return ''
        + '<a class="loc-card" href="map.html#' + encodeURIComponent(c.id) + '">'
        + '  <div class="img">' + photo + '<div class="img-tag">' + c.region + '</div></div>'
        + '  <div class="body">'
        + '    <h3 style="color:rgb(0,38,76)">' + c.name + '</h3>'
        + '    <div class="addr">' + c.address + '</div>'
        + '    <div class="stats"><div><strong>' + c.chargers + '</strong> chargers</div></div>'
        + '  </div>'
        + '</a>';
    }).join('');
  }
})();
