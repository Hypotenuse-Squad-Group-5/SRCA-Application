/* Interactive public Impact Map.
 * The browser fetches public, approved project data from our own Express API.
 * Leaflet handles the map; the server remains responsible for database access.
 */
(function () {
  const mapElement = document.getElementById('impact-map');
  const status = document.getElementById('map-status');
  if (!mapElement) return;
  if (typeof L === 'undefined') {
    if (status) status.textContent = 'The interactive map could not load. You can still browse the project list below.';
    return;
  }
  const detail = document.getElementById('project-detail');
  const projectsGrid = document.getElementById('map-projects');
  const tabs = document.getElementById('map-filter-tabs');
  const count = document.getElementById('map-count');
  const markers = new Map();
  const lowData = document.body.classList.contains('low-data');
  let projects = [];
  let activeFilter = 'all';
  let selectedId = null;

  const preview = mapElement.dataset.preview === 'true';
  const countryBounds = [[-12.6, 154.4], [-4.7, 170.2]];
  const map = L.map(mapElement, {
    center: [-8.8, 161.3],
    zoom: preview ? 5.5 : 5,
    zoomSnap: preview ? 0.25 : 1,
    minZoom: preview ? 5.5 : 5,
    maxZoom: preview ? 5.5 : 16,
    dragging: !preview,
    scrollWheelZoom: !preview,
    doubleClickZoom: !preview,
    touchZoom: !preview,
    boxZoom: !preview,
    keyboard: !preview,
    zoomControl: !preview,
    tap: !preview,
    maxBounds: [[-13.2, 154.2], [-4.3, 170.5]],
    maxBoundsViscosity: 0.8
  });

  // Keep the view focused on the Solomon Islands, including the eastern Santa Cruz group.
  // These labels are geographic reference points, separate from project markers.
  const islandLabels = [
    { name: 'Choiseul', coords: [-6.75, 156.9] },
    { name: 'New Georgia', coords: [-8.25, 157.7] },
    { name: 'Santa Isabel', coords: [-7.95, 159.1] },
    { name: 'Guadalcanal', coords: [-9.52, 160.0] },
    { name: 'Malaita', coords: [-8.85, 160.75] },
    { name: 'Makira', coords: [-10.5, 161.9] },
    { name: 'Rennell', coords: [-11.65, 160.25] },
    { name: 'Nendo', coords: [-10.72, 165.82] }
  ];
  islandLabels.forEach(island => {
    const labelIcon = L.divIcon({
      className: 'island-label-wrap',
      html: '<span class="island-label">' + island.name + '</span>',
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
    L.marker(island.coords, { icon: labelIcon, interactive: false, keyboard: false, zIndexOffset: -100 }).addTo(map);
  });

  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18,
    attribution: 'Tiles &copy; Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCAN, Esri Japan, METI, Esri China (Hong Kong), NOSTRA, and the GIS User Community'
  }).addTo(map);

  const safePillar = slug => ['education', 'water-shelter', 'jobs'].includes(slug) ? slug : 'other';
  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  };
  const dateLabel = value => {
    if (!value) return '';
    const date = new Date(value + 'T00:00:00');
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  };

  function renderDetail(project) {
    if (!detail || preview) return;
    detail.replaceChildren();
    const top = make('div', 'detail-topline');
    const category = make('span', 'project-tag tag-' + safePillar(project.pillar_slug), project.pillar_name || 'Project');
    const kind = make('span', 'project-kind', project.kind === 'business' ? 'Local business' : 'Project');
    top.append(category, kind);
    const title = make('h2', 'detail-title', project.label);
    title.tabIndex = -1;
    detail.append(top, title, make('p', 'detail-place', project.place_name), make('p', 'detail-summary', project.summary));
    if (project.kind === 'business') {
      const profile = make('a', 'text-link', 'Read this business\'s profile →');
      profile.href = '/our-businesses/' + encodeURIComponent(project.id);
      const p = make('p', '', '');
      p.append(profile);
      detail.append(p);
    }

    if (!lowData && project.photos && project.photos.length) {
      const gallery = make('div', 'detail-gallery');
      project.photos.forEach((photo, index) => {
        const image = document.createElement('img');
        image.src = '/media/photo/' + encodeURIComponent(photo.photo_id);
        image.alt = 'Approved project photo ' + (index + 1) + ' from ' + project.label;
        image.loading = 'lazy';
        gallery.append(image);
      });
      detail.append(gallery);
    } else {
      detail.append(make('p', 'detail-no-photo small muted', lowData ? 'Photos are hidden in low-data mode. Turn it off to view project images.' : 'No approved project photos are available yet.'));
    }

    const update = make('section', 'detail-update');
    update.append(make('p', 'eyebrow', 'Latest approved field update'));
    if (project.entry_date) {
      update.append(make('p', 'detail-date small muted', dateLabel(project.entry_date)));
      if (project.entry_type) update.append(make('p', 'detail-report-type small', project.entry_type.replace(/_/g, ' ')));
      const metrics = [];
      if (project.people_served !== null && project.people_served !== undefined) metrics.push(project.people_served + ' people served');
      if (project.employees !== null && project.employees !== undefined) metrics.push(project.employees + ' people employed');
      if (metrics.length) update.append(make('p', 'detail-metrics', metrics.join(' · ')));
      if (project.story_text) update.append(make('p', 'detail-story', '“' + project.story_text + '”'));
      if (!project.story_text && !metrics.length) update.append(make('p', 'small muted', 'A field report has been approved for this location.'));
    } else {
      update.append(make('p', 'small muted', 'There are no approved field reports for this location yet.'));
    }
    detail.append(update);
    // Recent approved reports for this place (from /api/impact-map). Only summary numbers are sent:
    // no notes, names or GPS. Shown when there's more than the one already described above.
    if (Array.isArray(project.recent) && project.recent.length > 1) {
      const history = make('section', 'detail-history');
      history.append(make('p', 'eyebrow', 'Recent approved reports' + (project.report_count ? ' (' + project.report_count + ' in total)' : '')));
      const list = make('ul', 'detail-history-list');
      project.recent.forEach(r => {
        const bits = [];
        if (r.people_served !== null && r.people_served !== undefined) bits.push(r.people_served + ' people served');
        if (r.employees !== null && r.employees !== undefined) bits.push(r.employees + ' employed');
        const li = make('li');
        li.append(make('span', 'detail-history-date', dateLabel(r.entry_date)), make('span', 'detail-history-type', (r.entry_type || '').replace(/_/g, ' ')));
        if (bits.length) li.append(make('span', 'detail-history-nums', bits.join(' · ')));
        list.append(li);
      });
      history.append(list);
      detail.append(history);
    }
    const close = make('button', 'btn btn-ghost btn-sm detail-clear', 'Clear selection');
    close.type = 'button';
    close.addEventListener('click', () => {
      selectedId = null;
      markers.forEach(marker => {
        const element = marker.getElement();
        if (element) element.classList.remove('is-selected');
      });
      if (projectsGrid) projectsGrid.querySelectorAll('.map-project-card.is-selected').forEach(el => el.classList.remove('is-selected'));
      detail.replaceChildren(make('div', 'detail-empty'));
      const empty = detail.firstElementChild;
      empty.append(make('span', 'detail-spark', '✳'), make('p', 'eyebrow', 'A closer look'), make('h2', '', 'Stories from the field'),
        make('p', '', 'Select a marker on the map or a project below to see photos and the latest approved update from that community.'));
    });
    detail.append(close);
  }

  function selectProject(project, moveMap, focusDetail = false) {
    selectedId = String(project.id);
    renderDetail(project);

    // Keep the selected map pin, project card, and detail panel in sync.
    markers.forEach((marker, id) => {
      const element = marker.getElement();
      if (element) element.classList.toggle('is-selected', id === selectedId);
      // Leaflet draws markers in order; lifting the chosen one keeps the big pin on top of its neighbours.
      marker.setZIndexOffset(id === selectedId ? 1000 : 0);
    });
    if (projectsGrid) {
      projectsGrid.querySelectorAll('.map-project-card.is-selected').forEach(el => el.classList.remove('is-selected'));
      const card = projectsGrid.querySelector('[data-project-id="' + CSS.escape(selectedId) + '"]');
      if (card) card.classList.add('is-selected');
    }

    if (!preview && moveMap && Number.isFinite(Number(project.lat)) && Number.isFinite(Number(project.lng))) {
      map.flyTo([Number(project.lat), Number(project.lng)], Math.max(map.getZoom(), 9), { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.85 });
    }
    // A place hidden behind a column's "Show all" opens its column first.
    if (projectsGrid) {
      const hiddenCard = projectsGrid.querySelector('[data-project-id="' + CSS.escape(selectedId) + '"]');
      if (hiddenCard && hiddenCard.hidden) renderCards();
    }
    if (!preview && focusDetail && detail) {
      detail.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
      const heading = detail.querySelector('.detail-title');
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  // The list under the map: one column per pillar, each under its own
  // heading. A column shows its first 3 places; "Show all" opens the rest.
  const COLUMN_START = 3;
  const opened = new Set();
  function pillarOrder() {
    const order = [];
    try { JSON.parse(projectsGrid.dataset.pillars || '[]').forEach(p => order.push({ slug: p.slug, name: p.name })); } catch (e) { /* fall back to the data */ }
    projects.forEach(p => { if (!order.some(o => o.slug === p.pillar_slug)) order.push({ slug: p.pillar_slug, name: p.pillar_name || 'Other' }); });
    return order;
  }
  function card(project) {
    const article = make('article', 'map-project-card' + (String(project.id) === selectedId ? ' is-selected' : ''));
    article.dataset.projectId = project.id;
    article.dataset.pillar = project.pillar_slug;
    const body = make('div', 'map-project-card-body');
    body.append(make('p', 'eyebrow', project.kind === 'business' ? 'Local business' : 'Project'),
      make('h4', 'map-card-title', project.label), make('p', 'small muted', project.place_name), make('p', '', project.summary));
    if (project.kind === 'business') {
      const more = make('p', '', '');
      const link = make('a', 'text-link', 'Business profile →');
      link.href = '/our-businesses/' + encodeURIComponent(project.id);
      more.append(link);
      body.append(more);
    }
    if (!lowData && project.photos && project.photos.length) {
      const img = document.createElement('img');
      img.className = 'map-card-photo';
      img.src = '/media/photo/' + encodeURIComponent(project.photos[0].photo_id);
      img.alt = 'Approved photo from ' + project.label;
      img.loading = 'lazy';
      article.prepend(img);
    }
    const button = make('button', 'btn btn-secondary btn-sm', 'Explore this location');
    button.type = 'button';
    button.addEventListener('click', () => selectProject(project, true, true));
    body.append(button);
    article.append(body);
    return article;
  }
  function renderCards() {
    projectsGrid.replaceChildren();
    projectsGrid.classList.add('map-columns');
    // Every column always shows; the active filter's column is highlighted.
    const cols = pillarOrder();
    projectsGrid.classList.toggle('has-filter', activeFilter !== 'all');
    cols.forEach(col => {
      const list = projects.filter(p => p.pillar_slug === col.slug);
      // A pillar with no active places gets no column.
      if (!list.length) return;
      const section = make('section', 'map-column col-' + safePillar(col.slug) + (activeFilter === col.slug ? ' is-active-filter' : ''));
      // The column heading is the filter: choose it to show only this area
      // on the map and in the list; choose it again to see every area.
      const head = make('h3', 'map-column-head');
      const filterBtn = make('button', 'map-column-filter');
      filterBtn.type = 'button';
      filterBtn.dataset.filter = col.slug;
      filterBtn.setAttribute('aria-pressed', String(activeFilter === col.slug));
      const pin = make('span', 'legend-pin pin-' + safePillar(col.slug));
      pin.setAttribute('aria-hidden', 'true');
      filterBtn.append(pin, document.createTextNode(col.name + ' '), make('span', 'map-column-count', '(' + list.length + ')'));
      const how = make('span', 'map-column-how', activeFilter === col.slug ? 'Showing only this area · show all' : 'Show only on the map');
      filterBtn.append(how);
      head.append(filterBtn);
      section.append(head);
      const holder = make('div', 'map-column-cards');
      holder.id = 'col-' + safePillar(col.slug);
      // A single filtered column, or one the visitor opened, shows everything.
      const showAll = opened.has(col.slug) || list.slice(COLUMN_START).some(p => String(p.id) === selectedId);
      list.forEach((p, i) => { const c = card(p); if (!showAll && i >= COLUMN_START) c.hidden = true; holder.append(c); });
      if (!list.length) holder.append(make('p', 'small muted', 'No locations here yet.'));
      section.append(holder);
      if (list.length > COLUMN_START) {
        const more = make('button', 'btn btn-ghost btn-sm map-column-more', showAll ? 'Show fewer' : 'Show all ' + list.length);
        more.type = 'button';
        more.setAttribute('aria-expanded', String(showAll));
        more.setAttribute('aria-controls', holder.id);
        more.addEventListener('click', () => {
          if (opened.has(col.slug)) opened.delete(col.slug); else opened.add(col.slug);
          renderCards();
          const again = projectsGrid.querySelector('.col-' + safePillar(col.slug) + ' .map-column-more');
          if (again) again.focus();
        });
        section.append(more);
      }
      projectsGrid.append(section);
    });
    if (count) count.textContent = projects.filter(p => activeFilter === 'all' || p.pillar_slug === activeFilter).length + ' locations';
  }

  function applyFilter(filter) {
    activeFilter = filter;
    if (tabs) tabs.querySelectorAll('[data-filter]').forEach(button => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    markers.forEach((marker, id) => {
      const project = projects.find(p => String(p.id) === id);
      if (project && (filter === 'all' || project.pillar_slug === filter)) marker.addTo(map);
      else map.removeLayer(marker);
    });
    if (projectsGrid) renderCards();
    if (preview) return;
    const visibleProjects = projects.filter(p => filter === 'all' || p.pillar_slug === filter);
    const currentIsVisible = visibleProjects.some(p => String(p.id) === selectedId);
    if (!currentIsVisible && visibleProjects.length) {
      selectProject(visibleProjects[0], false);
    } else if (!visibleProjects.length) {
      selectedId = null;
      markers.forEach(marker => {
        const element = marker.getElement();
        if (element) element.classList.remove('is-selected');
      });
      detail.replaceChildren(make('div', 'detail-empty'));
      const empty = detail.firstElementChild;
      empty.append(make('span', 'detail-spark', '✳'), make('p', 'eyebrow', 'A closer look'), make('h2', '', 'No locations in this area yet'),
        make('p', '', 'There are no active projects listed for this category right now.'));
    }
  }

  if (projectsGrid) projectsGrid.addEventListener('click', event => {
    const button = event.target.closest('.map-column-filter');
    if (!button) return;
    const slug = button.dataset.filter;
    applyFilter(activeFilter === slug ? 'all' : slug);
    const again = projectsGrid.querySelector('.map-column-filter[data-filter="' + CSS.escape(activeFilter === 'all' ? slug : activeFilter) + '"]');
    if (again) again.focus();
    if (status) status.textContent = activeFilter === 'all' ? 'Showing every area on the map.' : 'Showing only ' + button.textContent.replace(/\s*\(\d+\).*$/, '') + ' on the map.';
  });
  if (tabs) tabs.addEventListener('click', event => {
    const button = event.target.closest('[data-filter]');
    if (button) applyFilter(button.dataset.filter);
  });

  fetch('/api/impact-map', { headers: { Accept: 'application/json' } })
    .then(response => {
      if (!response.ok) throw new Error('The project list could not be loaded.');
      return response.json();
    })
    .then(data => {
      projects = Array.isArray(data.projects) ? data.projects : [];
      projects.forEach(project => {
        const lat = Number(project.lat);
        const lng = Number(project.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const icon = L.divIcon({
          className: 'impact-marker-wrap',
          html: '<span class="impact-marker marker-' + safePillar(project.pillar_slug) + '" aria-hidden="true"></span>',
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        });
        const marker = L.marker([lat, lng], { icon, title: project.label, alt: project.label, interactive: !preview })
          .addTo(map);
        // true, true = also fly the map to the pin and move keyboard focus to the details panel.
        marker.on('click', () => selectProject(project, true, true));
        markers.set(String(project.id), marker);
      });
      const params = new URLSearchParams(location.search);
      if (params.get('pillar') && projects.some(p => p.pillar_slug === params.get('pillar'))) activeFilter = params.get('pillar');
      applyFilter(activeFilter);
      if (status) {
        status.textContent = projects.length + ' approved project and business locations loaded.';
        if (!projects.length) status.textContent = 'No active project locations are available yet.';
      }
      // Keep the complete island chain in view. The home-page preview is fixed;
      // the full Impact Map can be explored with normal pan and zoom controls.
      map.fitBounds(countryBounds, { padding: [10, 10], maxZoom: preview ? 5.5 : 5, animate: false });
      map.invalidateSize();
      // Linked from "Latest from the field": open that place on the map.
      const wanted = !preview && projects.find(p => String(p.id) === params.get('project'));
      if (wanted) { selectProject(wanted, true); mapElement.scrollIntoView({ block: 'center' }); }
    })
    .catch(error => {
      if (status) status.textContent = error.message;
    });

  if (projectsGrid) projectsGrid.addEventListener('click', event => {
    const button = event.target.closest('[data-select-project]');
    if (!button) return;
    const project = projects.find(p => String(p.id) === button.dataset.selectProject);
    if (!project) return;
    // A card from another area was chosen while a filter is on: show all areas again so its pin is visible.
    if (activeFilter !== 'all' && project.pillar_slug !== activeFilter) applyFilter('all');
    selectProject(project, true);
  });
})();
