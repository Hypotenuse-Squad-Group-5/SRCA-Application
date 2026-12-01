// Lightweight SVG map of the main Solomon Islands (simplified outlines,
// ~2 KB). Used by the public Impact Map (A3), the home preview and admin
// entry review (C4). No map tiles, so it stays inside the 1 MB budget.
// Outlines are APPROXIMATE (placeholder) — good enough to place pins.
const BOUNDS = { west: 155.9, east: 163.0, north: -6.3, south: -11.0 };
const W = 710, H = 470;

const project = (lng, lat) => [
  +(((lng - BOUNDS.west) / (BOUNDS.east - BOUNDS.west)) * W).toFixed(1),
  +(((BOUNDS.north - lat) / (BOUNDS.north - BOUNDS.south)) * H).toFixed(1),
];

// [name, label position, [lng,lat]...]
const ISLANDS = [
  ['Choiseul', [156.9, -6.75], [[156.5, -6.62], [156.75, -6.58], [157.1, -6.85], [157.42, -7.15], [157.38, -7.38], [157.1, -7.3], [156.8, -7.05], [156.55, -6.85]]],
  ['Santa Isabel', [159.15, -7.75], [[158.55, -7.55], [158.85, -7.4], [159.3, -7.75], [159.75, -8.1], [159.92, -8.4], [159.75, -8.5], [159.35, -8.25], [158.95, -8.0], [158.6, -7.8]]],
  ['New Georgia', [157.7, -8.05], [[157.15, -8.15], [157.55, -8.12], [157.95, -8.3], [158.2, -8.5], [158.0, -8.62], [157.6, -8.5], [157.3, -8.45], [157.12, -8.3]]],
  ['Kolombangara', null, [[156.97, -7.9], [157.12, -7.88], [157.18, -8.0], [157.08, -8.1], [156.95, -8.03]]],
  ['Vella Lavella', null, [[156.55, -7.7], [156.75, -7.68], [156.82, -7.85], [156.65, -7.95], [156.52, -7.83]]],
  ['Guadalcanal', [160.2, -9.62], [[159.6, -9.33], [159.95, -9.25], [160.4, -9.4], [160.85, -9.72], [160.7, -9.87], [160.2, -9.85], [159.85, -9.75], [159.62, -9.55]]],
  ['Malaita', [161.0, -8.95], [[160.55, -8.35], [160.82, -8.3], [161.15, -8.65], [161.45, -9.1], [161.58, -9.5], [161.4, -9.62], [161.05, -9.25], [160.75, -8.85], [160.58, -8.6]]],
  ['Makira', [161.85, -10.55], [[161.28, -10.25], [161.75, -10.18], [162.1, -10.35], [162.38, -10.62], [162.28, -10.85], [161.85, -10.72], [161.45, -10.52]]],
  ['Nggela', null, [[160.05, -9.0], [160.28, -8.98], [160.35, -9.1], [160.15, -9.17], [160.02, -9.1]]],
];

const islands = ISLANDS.map(([name, labelAt, pts]) => ({
  name,
  label: labelAt ? project(...labelAt) : null,
  d: 'M' + pts.map(p => project(p[0], p[1]).join(',')).join('L') + 'Z',
}));

// pins: [{ x, y, ... }] from rows with lat/lng
const pinsFrom = rows => rows.map(r => {
  const [x, y] = project(Number(r.lng ?? r.longitude), Number(r.lat ?? r.latitude));
  return { ...r, x, y };
});

module.exports = { W, H, islands, project, pinsFrom };
