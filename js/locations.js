// Locations page: country tabs, city filter, group + render cards.
(function () {
  if (!window.CHARGERS) return;

  var state = { country: 'Canada', city: 'All cities' };

  var ctyTabs = document.querySelectorAll('[data-country]');
  var citySel = document.getElementById('city-select');
  var countEl = document.getElementById('loc-count');
  var grid = document.getElementById('loc-sections');

  function countryOfRegion(r) { return r === 'United States' ? 'USA' : 'Canada'; }
  function provinceOfRegion(r) { return r === 'British Columbia' ? 'British Columbia' : (r === 'Toronto' ? 'Ontario' : r); }
  function stateOf(addr) { var m = String(addr || '').match(/,\s*([A-Z]{2})\b/); return m ? m[1] : ''; }
  var provinceOrder = { 'British Columbia': 0, 'Ontario': 1 };

  function render() {
    var inCountry = window.CHARGERS.filter(function (c) { return countryOfRegion(c.region) === state.country; });

    // City options
    var cities = ['All cities'].concat(
      Array.from(new Set(inCountry.map(function (c) { return c.city; }))).sort(function (a, b) { return a.localeCompare(b); })
    );
    if (citySel) {
      citySel.innerHTML = cities.map(function (c) {
        return '<option value="' + c + '"' + (c === state.city ? ' selected' : '') + '>' + c + '</option>';
      }).join('');
      if (!cities.includes(state.city)) state.city = 'All cities';
    }

    var filtered = state.city === 'All cities' ? inCountry : inCountry.filter(function (c) { return c.city === state.city; });

    // Group + sort
    var map = {};
    filtered.forEach(function (c) { (map[c.city] = map[c.city] || []).push(c); });
    var entries = Object.entries(map).sort(function (a, b) {
      var ai = a[1][0], bi = b[1][0];
      if (state.country === 'Canada') {
        var pa = provinceOfRegion(ai.region), pb = provinceOfRegion(bi.region);
        var oa = provinceOrder[pa] == null ? 99 : provinceOrder[pa];
        var ob = provinceOrder[pb] == null ? 99 : provinceOrder[pb];
        if (oa !== ob) return oa - ob;
      } else if (state.country === 'USA') {
        var sa = stateOf(ai.address), sb = stateOf(bi.address);
        if (sa !== sb) return sa.localeCompare(sb);
      }
      return a[0].localeCompare(b[0]);
    });

    if (countEl) countEl.textContent = filtered.length + ' ' + (filtered.length === 1 ? 'location' : 'locations');

    if (!grid) return;
    if (!entries.length) {
      grid.innerHTML = '<section class="section-tight"><div class="container"><div class="empty"><strong>No locations match</strong>Try widening your filters.</div></div></section>';
      return;
    }
    grid.innerHTML = entries.map(function (entry) {
      var city = entry[0], items = entry[1];
      var totalChargers = items.reduce(function (s, c) { return s + c.chargers; }, 0);
      var cards = items.map(function (c) {
        var photo = c.photo ? '<img src="' + c.photo + '" alt="' + c.name + '" loading="lazy" />' : '';
        return ''
          + '<article class="loc-card">'
          + '  <div class="img">' + photo + '<div class="img-tag">' + c.chargers + ' chargers</div></div>'
          + '  <div class="body">'
          + '    <h3>' + c.name + '</h3>'
          + '    <div class="addr">' + c.address + '</div>'
          + '    <div style="margin:14px 0 18px;display:flex;flex-direction:column;gap:6px;font-size:13.5px;color:var(--ink-2)">'
          + '      <div style="display:flex;align-items:center;gap:8px"><span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;color:var(--green-800)">'
          + '        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="9" height="18" rx="2"></rect><path d="M9 7h3"></path><path d="M15 11h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2"></path></svg>'
          + '      </span><span><strong style="color:var(--ink-1)">' + c.chargers + '</strong> ' + (c.chargers === 1 ? 'charger' : 'chargers') + '</span></div>'
          + '      <div style="display:flex;align-items:center;gap:8px"><span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;color:var(--green-800)">'
          + '        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"></path></svg>'
          + '      </span><span>' + (c.chargerType || '') + '</span></div>'
          + '    </div>'
          + '    <div style="display:flex;gap:8px">'
          + '      <a class="btn btn-primary btn-sm" href="https://www.google.com/maps/dir/?api=1&destination=' + c.lat + ',' + c.lng + '" target="_blank" rel="noopener">Directions</a>'
          + '      <a class="btn btn-ghost btn-sm" href="map.html#' + encodeURIComponent(c.id) + '">On map</a>'
          + '    </div>'
          + '  </div>'
          + '</article>';
      }).join('');
      return ''
        + '<section class="section-tight" style="padding-top:48px;padding-bottom:48px"><div class="container">'
        + '  <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:24px">'
        + '    <h2 class="h-1" style="font-size:32px;margin:0;color:var(--green-900);font-family:Montserrat">' + city + '</h2>'
        + '    <span class="mono" style="color:var(--ink-3);font-size:13px">' + items.length + ' ' + (items.length === 1 ? 'location' : 'locations') + ' · ' + totalChargers + ' chargers</span>'
        + '  </div>'
        + '  <div class="loc-grid">' + cards + '</div>'
        + '</div></section>';
    }).join('');
  }

  // Wire up
  ctyTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.country = btn.getAttribute('data-country');
      state.city = 'All cities';
      ctyTabs.forEach(function (b) {
        var active = b === btn;
        b.style.background = active ? 'rgb(0,38,76)' : 'transparent';
        b.style.color = active ? '#fff' : 'var(--ink-1)';
      });
      render();
    });
  });
  if (citySel) {
    citySel.addEventListener('change', function () { state.city = citySel.value; render(); });
  }

  render();

  // Update hero counts
  var hLoc = document.getElementById('hero-loc-count');
  var hCity = document.getElementById('hero-city-count');
  if (hLoc) hLoc.textContent = String(window.CHARGERS.length);
  if (hCity) hCity.textContent = String(new Set(window.CHARGERS.map(function (c) { return c.city; })).size);
})();
