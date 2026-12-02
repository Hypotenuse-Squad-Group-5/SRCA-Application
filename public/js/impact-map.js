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
  const countryBounds = [[-12.6, 154.4], [-4.7, 168.8]];
  const map = L.map(mapElement, {
    center: [-8.8, 161.3],
    zoom: 5,
    minZoom: 5,
    maxZoom: preview ? 5 : 16,
    dragging: !preview,
    scrollWheelZoom: !preview,
    doubleClickZoom: !preview,
    touchZoom: !preview,
    boxZoom: !preview,
    keyboard: !preview,
    zoomControl: !preview,
    tap: !preview,
    maxBounds: [[-13.2, 154.2], [-4.3, 169]],
    maxBoundsViscosity: 0.8
  });

  // Keep the view focused on the Solomon Islands, including the eastern Santa Cruz group.
  // These labels are geographic reference points, separate from project markers.
  const islandLabels = [
    // Northwestern islands and Western Province
    { name: 'Ontong Java Atoll', coords: [-5.25, 159.75] },
    { name: 'Choiseul', coords: [-6.75, 156.9] },
    { name: 'Taro', coords: [-6.7, 156.4] },
    { name: 'Shortland Islands', coords: [-7.05, 155.85] },
    { name: 'Treasury Islands', coords: [-7.35, 155.55] },
    { name: 'Vella Lavella', coords: [-7.75, 156.65] },
    { name: 'Ranongga', coords: [-8.0, 156.55] },
    { name: 'Gizo', coords: [-8.1, 156.85] },
    { name: 'Kolombangara', coords: [-8.0, 157.15] },
    { name: 'New Georgia', coords: [-8.25, 157.7] },
    { name: 'Simbo', coords: [-8.3, 156.5] },
    { name: 'Rendova', coords: [-8.5, 157.35] },
    { name: 'Vangunu', coords: [-8.65, 158.0] },
    { name: 'Tetepare', coords: [-8.7, 157.55] },
    // Isabel and Central Province
    { name: 'Santa Isabel', coords: [-7.95, 159.1] },
    { name: 'Buala', coords: [-8.15, 159.6] },
    { name: 'Russell Islands', coords: [-9.0, 159.2] },
    { name: 'Yandina', coords: [-9.1, 159.22] },
    { name: 'Nggela / Florida Islands', coords: [-9.0, 160.15] },
    { name: 'Tulagi', coords: [-9.1, 160.15] },
    { name: 'Savo', coords: [-9.13, 159.82] },
    // Main eastern islands
    { name: 'Guadalcanal', coords: [-9.6, 160.05] },
    { name: 'Honiara', coords: [-9.43, 159.95] },
    { name: 'Malaita', coords: [-8.9, 160.75] },
    { name: 'Auki', coords: [-8.77, 160.7] },
    { name: 'Sikaiana', coords: [-8.4, 162.9] },
    { name: 'Ulawa', coords: [-9.95, 161.98] },
    { name: 'Makira', coords: [-10.55, 161.9] },
    { name: 'Kirakira', coords: [-10.45, 161.92] },
    { name: 'Santa Ana / Owaraha', coords: [-10.85, 162.45] },
    // Southern and far-eastern islands
    { name: 'Rennell', coords: [-11.65, 160.25] },
    { name: 'Bellona', coords: [-11.3, 159.8] },
    { name: 'Nendo / Lata', coords: [-10.72, 165.82] },
    { name: 'Tinakula', coords: [-10.38, 165.8] },
    { name: 'Reef Islands', coords: [-10.2, 166.2] },
    { name: 'Utupua', coords: [-11.25, 166.25] },
    { name: 'Vanikoro', coords: [-11.65, 166.9] },
    { name: 'Duff Islands', coords: [-9.85, 167.1] },
    { name: 'Tikopia', coords: [-12.3, 168.8] }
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
    const close = make('button', 'btn btn-ghost btn-sm detail-clear', 'Clear selection');
    close.type = 'button';
    close.addEventListener('click', () => {
      selectedId = null;
      detail.replaceChildren(make('div', 'detail-empty'));
      const empty = detail.firstElementChild;
      empty.append(make('span', 'detail-spark', '✳'), make('p', 'eyebrow', 'A closer look'), make('h2', '', 'Stories from the field'),
        make('p', '', 'Select a marker on the map or a project below to see photos and the latest approved update from that community.'));
    });
    detail.append(close);
  }

  function selectProject(project, moveMap) {
    selectedId = String(project.id);
    renderDetail(project);
    if (!preview && moveMap && Number.isFinite(Number(project.lat)) && Number.isFinite(Number(project.lng))) {
      map.flyTo([Number(project.lat), Number(project.lng)], Math.max(map.getZoom(), 10), { duration: 0.85 });
    }
    const card = projectsGrid.querySelector('[data-project-id="' + CSS.escape(selectedId) + '"]');
    if (card) {
      projectsGrid.querySelectorAll('.map-project-card.is-selected').forEach(el => el.classList.remove('is-selected'));
      card.classList.add('is-selected');
    }
  }

  function renderCards() {
    projectsGrid.replaceChildren();
    projects.filter(p => activeFilter === 'all' || p.pillar_slug === activeFilter).forEach(project => {
      const article = make('article', 'map-project-card' + (String(project.id) === selectedId ? ' is-selected' : ''));
      article.dataset.projectId = project.id;
      article.dataset.pillar = project.pillar_slug;
      const body = make('div', 'map-project-card-body');
      const eyebrow = make('p', 'eyebrow');
      const tag = make('span', 'project-tag tag-' + safePillar(project.pillar_slug), project.pillar_name || 'Project');
      eyebrow.append(tag, document.createTextNode(project.kind === 'business' ? ' · Local business' : ' · Project'));
      body.append(eyebrow, make('h3', '', project.label), make('p', 'small muted', project.place_name), make('p', '', project.summary));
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
      button.addEventListener('click', () => selectProject(project, true));
      body.append(button);
      article.append(body);
      projectsGrid.append(article);
    });
    count.textContent = projects.filter(p => activeFilter === 'all' || p.pillar_slug === activeFilter).length + ' locations';
  }

  function applyFilter(filter) {
    activeFilter = filter;
    tabs.querySelectorAll('[data-filter]').forEach(button => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    markers.forEach((marker, id) => {
      const project = projects.find(p => String(p.id) === id);
      if (project && (filter === 'all' || project.pillar_slug === filter)) marker.addTo(map);
      else map.removeLayer(marker);
    });
    renderCards();
    const visibleProjects = projects.filter(p => filter === 'all' || p.pillar_slug === filter);
    const currentIsVisible = visibleProjects.some(p => String(p.id) === selectedId);
    if (!currentIsVisible && visibleProjects.length) {
      selectProject(visibleProjects[0], false);
    } else if (!visibleProjects.length) {
      selectedId = null;
      detail.replaceChildren(make('div', 'detail-empty'));
      const empty = detail.firstElementChild;
      empty.append(make('span', 'detail-spark', '✳'), make('p', 'eyebrow', 'A closer look'), make('h2', '', 'No locations in this area yet'),
        make('p', '', 'There are no active projects listed for this category right now.'));
    }
  }

  tabs.addEventListener('click', event => {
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
        const marker = L.marker([lat, lng], { icon, title: project.label, alt: project.label })
          .on('click', () => selectProject(project, true))
          .addTo(map);
        markers.set(String(project.id), marker);
      });
      applyFilter(activeFilter);
      status.textContent = projects.length + ' project and business locations loaded from approved project records. Select a marker to explore.';
      if (!projects.length) status.textContent = 'No active project locations are available yet.';
      // Keep the complete island chain in view. The home-page preview is fixed;
      // the full Impact Map can be explored with normal pan and zoom controls.
      map.fitBounds(countryBounds, { padding: [18, 18], maxZoom: 5, animate: false });
      map.invalidateSize();
    })
    .catch(error => {
      status.textContent = error.message + ' You can still browse the project list below.';
    });

  projectsGrid.addEventListener('click', event => {
    const button = event.target.closest('[data-select-project]');
    if (!button) return;
    const project = projects.find(p => String(p.id) === button.dataset.selectProject);
    if (project) selectProject(project, true);
  });
})();
