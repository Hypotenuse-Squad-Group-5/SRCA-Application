/* Admin entry review: a real street map with ONE pin — where this entry was
   recorded — plus a hollow marker for the project's own location when they
   differ, so a reviewer can spot an entry filed under the wrong project.
   Uses the same Leaflet library and tiles as the public Impact Map. If
   Leaflet or the tiles can't load, the simple outline map stays visible. */
(function () {
  const el = document.getElementById('entry-map');
  if (!el || typeof L === 'undefined') return;
  const lat = Number(el.dataset.lat);
  const lng = Number(el.dataset.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

  el.hidden = false;
  const fallback = document.getElementById('entry-map-fallback');
  if (fallback) fallback.hidden = true;

  const map = L.map(el, { center: [lat, lng], zoom: 13, scrollWheelZoom: false });
  // Map images: Esri World Street Map (see README "Accounts SR&C must own").
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18,
    attribution: 'Tiles &copy; Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCAN, Esri Japan, METI, Esri China (Hong Kong), NOSTRA, and the GIS User Community'
  }).addTo(map);

  const pin = cls => L.divIcon({ className: 'entry-pin-wrap', html: '<span class="' + cls + '" aria-hidden="true"></span>', iconSize: [22, 22], iconAnchor: [11, 11] });
  L.marker([lat, lng], { icon: pin('entry-pin'), title: el.dataset.label, alt: el.dataset.label, zIndexOffset: 100 }).addTo(map);

  const plat = Number(el.dataset.projLat);
  const plng = Number(el.dataset.projLng);
  if (el.dataset.projLat && Number.isFinite(plat) && Number.isFinite(plng)) {
    L.marker([plat, plng], { icon: pin('project-pin'), title: el.dataset.projLabel, alt: el.dataset.projLabel }).addTo(map);
    const bounds = L.latLngBounds([[lat, lng], [plat, plng]]);
    // Fit both points, but don't zoom in past street level or out past the islands.
    if (!bounds.getNorthEast().equals(bounds.getSouthWest())) map.fitBounds(bounds.pad(0.4), { maxZoom: 14 });
  }
})();
