// Map page — interactive charger map with geolocation, filters, Google Maps deep-links.
// Uses Leaflet + OpenStreetMap (no API key required).
(function () {
  if (!window.CHARGERS) return;

  // ─── Helpers ────────────────────────────────────────────────────────────
  function toRad(d) { return d * Math.PI / 180; }
  function distKm(a, b) {
    if (!a || !b) return null;
    var R = 6371;
    var dLat = toRad(b.lat - a.lat);
    var dLng = toRad(b.lng - a.lng);
    var lat1 = toRad(a.lat), lat2 = toRad(b.lat);
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2)
          + Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function fmtDistance(km) {
    if (km == null) return null;
    if (km < 1) return Math.round(km * 1000) + ' m';
    if (km < 10) return km.toFixed(1) + ' km';
    return Math.round(km) + ' km';
  }
  function parseLevels(c) {
    var t = c.chargerType || '';
    var l2 = 0, l3 = 0, hasParen = false;
    var re = /\((\d+)\)\s*Level\s*(2|3)/gi, m;
    while ((m = re.exec(t)) !== null) {
      hasParen = true;
      var n = parseInt(m[1], 10);
      if (m[2] === '2') l2 += n; else l3 += n;
    }
    if (!hasParen) {
      if (/level\s*3/i.test(t)) l3 = c.chargers || 0;
      else if (/level\s*2/i.test(t)) l2 = c.chargers || 0;
    }
    return { l2: l2, l3: l3 };
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }
  function gmapsSearch(c) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.name + ', ' + c.address);
  }
  function gmapsDirections(c) {
    return 'https://www.google.com/maps/dir/?api=1&destination=' + c.lat + ',' + c.lng + '&travelmode=driving';
  }
  function makePin(c, opts) {
    opts = opts || {};
    var cls = ['cap-pin'];
    if (opts.active) cls.push('active');
    if (opts.user) cls.push('user');
    var label = opts.user ? '●' : (c.chargers != null ? c.chargers : '');
    var html = '<div class="' + cls.join(' ') + '"><div class="cap-pin-body"><span>' + label + '</span></div></div>';
    return L.divIcon({ html: html, className: '', iconSize: [36, 44], iconAnchor: [18, 40], popupAnchor: [0, -36] });
  }
  function buildPopupHTML(c, userLoc) {
    var dKm = userLoc ? distKm(userLoc, c) : null;
    var distRow = dKm != null ? '<div class="row"><span class="k">From you</span><span class="v">' + fmtDistance(dKm) + '</span></div>' : '';
    var photo = c.photo
      ? '<div class="popup-thumb"><img src="' + c.photo + '" alt="' + escapeHtml(c.name) + '" loading="lazy" /></div>'
      : '<div class="popup-thumb popup-thumb--placeholder"><span>' + escapeHtml(c.name) + '</span></div>';
    var lv = parseLevels(c);
    var parts = [];
    if (lv.l3 > 0) parts.push('<span class="popup-charger"><span class="popup-charger-badge l3">L3</span><span>' + lv.l3 + ' <em>DC fast</em></span></span>');
    if (lv.l2 > 0) parts.push('<span class="popup-charger"><span class="popup-charger-badge l2">L2</span><span>' + lv.l2 + ' <em>Level 2</em></span></span>');
    var breakdown = parts.length ? '<div class="popup-chargers">' + parts.join('') + '</div>' : '';
    return ''
      + '<div class="popup">'
      + photo
      + '<h3>' + escapeHtml(c.name) + '</h3>'
      + '<div class="addr">' + escapeHtml(c.address) + '</div>'
      + '<div class="row"><span class="k">Chargers</span><span class="v">' + c.chargers + ' total</span></div>'
      + breakdown
      + distRow
      + '<div class="popup-note">See charger on site for pricing details — <a href="https://swtchenergy.com" target="_blank" rel="noopener">swtchenergy.com</a></div>'
      + '<div class="actions">'
      + '  <a class="btn btn-primary" href="' + gmapsDirections(c) + '" target="_blank" rel="noopener">Directions →</a>'
      + '  <a class="btn btn-ghost" href="' + gmapsSearch(c) + '" target="_blank" rel="noopener">Map</a>'
      + '</div>'
      + '</div>';
  }
  function tileUrl(style) {
    if (style === 'dark') return 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
    if (style === 'satellite') return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    return 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
  }
  function tileAttr(style) {
    if (style === 'satellite') return '&copy; Esri, Maxar, Earthstar Geographics';
    return '&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO';
  }

  // ─── State ──────────────────────────────────────────────────────────────
  var state = {
    query: '',
    region: 'All Regions',
    minChargers: 0,
    level: 'all', // all | level2 | level3
    userLoc: null,
    geoState: 'idle', // idle | loading | granted | denied
    addrQuery: '',
    addrLabel: '',
    addrState: 'idle', // idle | loading | error
    activeId: null,
    sort: 'default' // default | distance
  };

  var markers = {};
  var userMarker = null;
  var map = null;
  var tileLayer = null;

  // ─── DOM refs ───────────────────────────────────────────────────────────
  var $ = function (sel) { return document.querySelector(sel); };
  var listEl = $('#map-list');
  var countEl = $('#map-count');
  var searchEl = $('#map-search');
  var addrInput = $('#map-addr-input');
  var addrForm = $('#map-addr-form');
  var addrErr = $('#map-addr-error');
  var locateBtn = $('#map-locate-btn');
  var clearLocBtn = $('#map-clear-loc');
  var locateIdle = $('#map-locate-idle');
  var locateActive = $('#map-locate-active');
  var locateActiveLabel = $('#map-locate-active-label');
  var fab = $('#map-fab');
  var geoLoading = $('#map-geo-loading');
  var resetBtn = $('#filter-reset');

  // ─── Init map ───────────────────────────────────────────────────────────
  map = L.map('map', { center: [49.25, -123.10], zoom: 9, zoomControl: true, scrollWheelZoom: true });
  tileLayer = L.tileLayer(tileUrl('light'), { maxZoom: 19, attribution: tileAttr('light') }).addTo(map);
  var group = L.featureGroup(window.CHARGERS.map(function (c) { return L.marker([c.lat, c.lng]); }));
  map.fitBounds(group.getBounds().pad(0.1));

  // ─── Filtering ──────────────────────────────────────────────────────────
  function getFiltered() {
    var q = state.query.trim().toLowerCase();
    var list = window.CHARGERS.filter(function (c) {
      if (state.region !== 'All Regions' && c.region !== state.region) return false;
      if (state.minChargers && c.chargers < state.minChargers) return false;
      if (state.level === 'level2' && !/level\s*2/i.test(c.chargerType || '')) return false;
      if (state.level === 'level3' && !/level\s*3/i.test(c.chargerType || '')) return false;
      if (q && (c.name + ' ' + c.address + ' ' + c.city + ' ' + c.region).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    if (state.sort === 'distance' && state.userLoc) {
      list = list.slice().sort(function (a, b) { return distKm(state.userLoc, a) - distKm(state.userLoc, b); });
    }
    return list;
  }

  function renderMarkers(filtered) {
    Object.keys(markers).forEach(function (id) { map.removeLayer(markers[id]); });
    markers = {};
    filtered.forEach(function (c) {
      var m = L.marker([c.lat, c.lng], { icon: makePin(c, { active: c.id === state.activeId }) });
      m.bindPopup(buildPopupHTML(c, state.userLoc), { closeButton: true, autoPan: true });
      m.on('click', function () { setActive(c.id); });
      m.addTo(map);
      markers[c.id] = m;
    });
  }

  function renderList(filtered) {
    if (countEl) {
      countEl.innerHTML = '<strong>' + filtered.length + '</strong> ' + (filtered.length === 1 ? 'station' : 'stations')
        + (state.sort === 'distance' && state.userLoc ? ' <span style="color:var(--green-800);font-weight:600">· sorted by distance</span>' : '');
    }
    if (!listEl) return;
    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty"><strong>No stations match</strong>Try removing a filter or searching a wider area.</div>';
      return;
    }
    listEl.innerHTML = filtered.map(function (c) {
      var dKm = state.userLoc ? distKm(state.userLoc, c) : null;
      var lv = parseLevels(c);
      var pinInner;
      if (dKm != null) pinInner = '<span class="station-pin-dist">' + fmtDistance(dKm) + '</span>';
      else pinInner = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s-7-7.5-7-12a7 7 0 1 1 14 0c0 4.5-7 12-7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>';
      var badges = '';
      if (lv.l2 > 0) badges += '<span class="charger-stat" title="' + lv.l2 + ' Level 2 chargers"><span class="charger-badge l2">L2</span><span>' + lv.l2 + '</span></span>';
      if (lv.l3 > 0) badges += '<span class="charger-stat" title="' + lv.l3 + ' Level 3 chargers"><span class="charger-badge l3">L3</span><span>' + lv.l3 + '</span></span>';
      return ''
        + '<div class="station-card' + (c.id === state.activeId ? ' active' : '') + '" data-id="' + escapeHtml(c.id) + '">'
        + '  <div class="station-pin' + (dKm != null ? ' has-distance' : '') + '">' + pinInner + '</div>'
        + '  <div>'
        + '    <h3 class="station-name">' + escapeHtml(c.name) + '</h3>'
        + '    <div class="station-meta"><span>' + escapeHtml(((c.address || '').split(',')[0])) + '</span><span class="dot"></span><span>' + escapeHtml(c.city) + '</span></div>'
        + '    <div class="station-chargers">'
        + '      <span class="charger-stat" title="' + c.chargers + ' chargers total"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="11" height="18" rx="1"/><path d="M9 8h3"/><path d="M16 9l3 0"/><path d="M19 9v5a2 2 0 0 1-2 2h-1"/></svg><strong>' + c.chargers + '</strong></span>'
        +        badges
        + '    </div>'
        + '  </div>'
        + '  <div class="station-actions">'
        + '    <a class="btn btn-ghost btn-sm" href="' + gmapsDirections(c) + '" target="_blank" rel="noopener" data-stop="1">Directions</a>'
        + '  </div>'
        + '</div>';
    }).join('');
  }

  function setActive(id) {
    state.activeId = id;
    var c = window.CHARGERS.find(function (x) { return x.id === id; });
    if (!c) return;
    var f = getFiltered();
    renderMarkers(f);
    renderList(f);
    if (markers[id]) markers[id].openPopup();
    map.panTo([c.lat, c.lng], { animate: true });
  }

  function refresh() {
    var f = getFiltered();
    renderMarkers(f);
    renderList(f);
    if (resetBtn) {
      resetBtn.style.display = (state.region !== 'All Regions' || state.level !== 'all' || state.minChargers !== 0) ? '' : 'none';
    }
  }

  // ─── Filter UI wiring ───────────────────────────────────────────────────
  function wireFilterDD(rootSel, onChange) {
    var root = document.querySelector(rootSel);
    if (!root) return;
    var trigger = root.querySelector('.filter-trigger');
    var menu = root.querySelector('.filter-menu');
    var valueLabel = root.querySelector('.filter-value');
    function close() { root.classList.remove('is-open'); trigger.classList.remove('is-open'); menu.style.display = 'none'; }
    function open() { root.classList.add('is-open'); trigger.classList.add('is-open'); menu.style.display = ''; }
    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      if (menu.style.display === 'none' || !menu.style.display) open(); else close();
    });
    document.addEventListener('mousedown', function (e) { if (!root.contains(e.target)) close(); });
    menu.querySelectorAll('.filter-option').forEach(function (opt) {
      opt.addEventListener('click', function () {
        var val = opt.getAttribute('data-value');
        var label = opt.getAttribute('data-label') || opt.textContent.trim();
        valueLabel.textContent = label;
        menu.querySelectorAll('.filter-option').forEach(function (o) { o.classList.remove('is-selected'); });
        opt.classList.add('is-selected');
        onChange(val);
        close();
      });
    });
    menu.style.display = 'none';
  }

  // Build region options from data
  (function buildRegionDD() {
    var menu = document.querySelector('#dd-region .filter-menu');
    if (!menu) return;
    var regions = window.REGIONS || ['All Regions'];
    menu.innerHTML = regions.map(function (r) {
      return '<button class="filter-option' + (r === 'All Regions' ? ' is-selected' : '') + '" data-value="' + escapeHtml(r) + '" data-label="' + escapeHtml(r) + '">' + escapeHtml(r) + '</button>';
    }).join('');
  })();

  wireFilterDD('#dd-region', function (v) {
    state.region = v;
    var t = document.querySelector('#dd-region .filter-trigger');
    t.classList.toggle('is-set', v !== 'All Regions');
    refresh();
  });
  wireFilterDD('#dd-level', function (v) {
    state.level = v;
    var t = document.querySelector('#dd-level .filter-trigger');
    t.classList.toggle('is-set', v !== 'all');
    refresh();
  });
  wireFilterDD('#dd-size', function (v) {
    state.minChargers = parseInt(v, 10) || 0;
    var t = document.querySelector('#dd-size .filter-trigger');
    t.classList.toggle('is-set', state.minChargers !== 0);
    refresh();
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      state.region = 'All Regions';
      state.level = 'all';
      state.minChargers = 0;
      ['#dd-region', '#dd-level', '#dd-size'].forEach(function (sel) {
        var t = document.querySelector(sel + ' .filter-trigger');
        if (t) t.classList.remove('is-set');
      });
      var rv = document.querySelector('#dd-region .filter-value');
      var lv = document.querySelector('#dd-level .filter-value');
      var sv = document.querySelector('#dd-size .filter-value');
      if (rv) rv.textContent = 'All Regions';
      if (lv) lv.textContent = 'All chargers';
      if (sv) sv.textContent = 'Any size';
      document.querySelectorAll('#dd-region .filter-option, #dd-level .filter-option, #dd-size .filter-option').forEach(function (o) {
        o.classList.toggle('is-selected', o.getAttribute('data-value') === 'All Regions' || o.getAttribute('data-value') === 'all' || o.getAttribute('data-value') === '0');
      });
      refresh();
    });
  }

  if (searchEl) {
    searchEl.addEventListener('input', function () { state.query = searchEl.value; refresh(); });
  }

  if (listEl) {
    listEl.addEventListener('click', function (e) {
      if (e.target.closest('[data-stop]')) return;
      var card = e.target.closest('.station-card');
      if (!card) return;
      var id = card.getAttribute('data-id');
      var c = window.CHARGERS.find(function (x) { return x.id === id; });
      if (!c) return;
      state.activeId = id;
      map.flyTo([c.lat, c.lng], 14, { duration: 0.8 });
      renderMarkers(getFiltered());
      renderList(getFiltered());
      if (markers[id]) markers[id].openPopup();
    });
  }

  // ─── Geolocation ────────────────────────────────────────────────────────
  function setUserLoc(loc, label) {
    state.userLoc = loc;
    state.addrLabel = label || '';
    state.sort = 'distance';
    state.geoState = 'idle';
    state.addrState = 'idle';
    if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
    if (loc) {
      userMarker = L.marker([loc.lat, loc.lng], { icon: makePin({}, { user: true }), zIndexOffset: 1000 });
      userMarker.bindPopup('<div class="popup" style="padding:12px 16px"><h3 style="margin:0">Your location</h3></div>');
      userMarker.addTo(map);
      map.flyTo([loc.lat, loc.lng], 11, { duration: 1.2 });
    }
    updateLocateBar();
    refresh();
  }

  function updateLocateBar() {
    if (state.userLoc) {
      if (locateIdle) locateIdle.style.display = 'none';
      if (locateActive) locateActive.style.display = '';
      if (locateActiveLabel) locateActiveLabel.textContent = state.addrLabel || 'your location';
      if (fab) fab.classList.add('active');
    } else {
      if (locateIdle) locateIdle.style.display = '';
      if (locateActive) locateActive.style.display = 'none';
      if (fab) fab.classList.remove('active');
    }
  }

  function requestLocation() {
    if (!('geolocation' in navigator)) { state.geoState = 'denied'; renderLocateError(); return; }
    state.geoState = 'loading';
    if (locateBtn) { locateBtn.textContent = 'Locating…'; locateBtn.disabled = true; }
    if (geoLoading) geoLoading.style.display = '';
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (geoLoading) geoLoading.style.display = 'none';
      if (locateBtn) { locateBtn.innerHTML = '📍 Use my location'; locateBtn.disabled = false; }
      setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }, '');
    }, function () {
      if (geoLoading) geoLoading.style.display = 'none';
      state.geoState = 'denied';
      if (locateBtn) { locateBtn.textContent = 'Try again'; locateBtn.disabled = false; }
      renderLocateError();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  }

  function renderLocateError() {
    if (addrErr) {
      addrErr.style.display = '';
      addrErr.textContent = 'Location blocked — try entering an address instead.';
    }
  }

  function geocode(q) {
    q = (q || '').trim();
    if (!q) return;
    state.addrState = 'loading';
    if (addrErr) addrErr.style.display = 'none';
    fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q), {
      headers: { 'Accept-Language': 'en' }
    }).then(function (r) { return r.json(); }).then(function (data) {
      if (!data || !data.length) {
        state.addrState = 'error';
        if (addrErr) { addrErr.style.display = ''; addrErr.textContent = "Couldn't find that address."; }
        return;
      }
      var r = data[0];
      setUserLoc({ lat: parseFloat(r.lat), lng: parseFloat(r.lon) }, r.display_name.split(',').slice(0, 2).join(','));
    }).catch(function () {
      state.addrState = 'error';
      if (addrErr) { addrErr.style.display = ''; addrErr.textContent = "Couldn't find that address."; }
    });
  }

  if (locateBtn) locateBtn.addEventListener('click', requestLocation);
  if (clearLocBtn) clearLocBtn.addEventListener('click', function () {
    state.sort = 'default';
    if (addrInput) addrInput.value = '';
    setUserLoc(null, '');
  });
  if (addrForm) addrForm.addEventListener('submit', function (e) { e.preventDefault(); geocode(addrInput ? addrInput.value : ''); });
  if (fab) fab.addEventListener('click', requestLocation);

  // ─── Hash-deep-link: map.html#<charger-id> ──────────────────────────────
  function openFromHash() {
    var id = decodeURIComponent((location.hash || '').replace('#', ''));
    if (!id) return;
    var c = window.CHARGERS.find(function (x) { return x.id === id; });
    if (!c) return;
    state.activeId = id;
    map.setView([c.lat, c.lng], 14);
    refresh();
    setTimeout(function () { if (markers[id]) markers[id].openPopup(); }, 100);
  }
  window.addEventListener('hashchange', openFromHash);

  // ─── First render ───────────────────────────────────────────────────────
  refresh();
  openFromHash();
})();
