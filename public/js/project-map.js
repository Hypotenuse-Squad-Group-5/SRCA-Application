/* Admin → Projects: pick the map pin by clicking a map. The latitude and
   longitude boxes stay in step (and work on their own if the map can't load). */
(function () {
  const el = document.getElementById('project-map');
  const latIn = document.getElementById('p-lat');
  const lngIn = document.getElementById('p-lng');
  if (!el || typeof L === 'undefined') return;
  el.hidden = false;
  const [latMin, lngMin, latMax, lngMax] = el.dataset.bounds.split(',').map(Number);
  const lat0 = Number(el.dataset.lat), lng0 = Number(el.dataset.lng);
  const has = Number.isFinite(lat0) && Number.isFinite(lng0) && el.dataset.lat !== '';
  const map = L.map(el, { center: has ? [lat0, lng0] : [-9.2, 160.2], zoom: has ? 11 : 6, maxBounds: [[latMin, lngMin], [latMax, lngMax]], maxBoundsViscosity: 0.8 });
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18,
    attribution: 'Tiles &copy; Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCAN, Esri Japan, METI, Esri China (Hong Kong), NOSTRA, and the GIS User Community'
  }).addTo(map);
  const icon = L.divIcon({ className: 'entry-pin-wrap', html: '<span class="project-pin-new" aria-hidden="true"></span>', iconSize: [22, 22], iconAnchor: [11, 22] });
  let marker = has ? L.marker([lat0, lng0], { icon }).addTo(map) : null;
  const round = v => Math.round(v * 1e5) / 1e5;
  function place(lat, lng, fromInputs) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (marker) marker.setLatLng([lat, lng]); else marker = L.marker([lat, lng], { icon }).addTo(map);
    if (!fromInputs) {
      latIn.value = round(lat); lngIn.value = round(lng);
      latIn.dispatchEvent(new Event('change', { bubbles: true }));   // lets "Save changes" light up
    }
  }
  if (!el.dataset.ro) map.on('click', e => place(e.latlng.lat, e.latlng.lng, false));
  [latIn, lngIn].forEach(i => i.addEventListener('change', () => {
    const lat = Number(latIn.value), lng = Number(lngIn.value);
    if (latIn.value !== '' && lngIn.value !== '' && Number.isFinite(lat) && Number.isFinite(lng)) { place(lat, lng, true); map.panTo([lat, lng]); }
  }));
})();
