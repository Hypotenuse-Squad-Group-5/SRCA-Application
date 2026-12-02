// Site photos supplied by SR&C (from their Nov 2026 program deck).
// Each has a small (480px) and a large (up to 960px) JPEG in public/img/photos.
// The browser picks the smaller one on phones. Low-data mode shows none of them.
//
// BEFORE LAUNCH: confirm with SR&C that every person shown (especially the
// children) agreed to appear on the public website, the same consent rule
// the field app applies to photos taken in the field.
const PHOTOS = {
  'team-honiara': { w: 960, h: 780, alt: 'The SR&C team and volunteers together in the Honiara office' },
  'kids-village': { w: 960, h: 1100, alt: 'Children standing on a dirt road in front of wooden houses in a Solomon Islands village' },
  'water-tank': { w: 896, h: 618, alt: 'A new blue water tank beside a house that a local SR&C crew is rebuilding' },
  'build-crew': { w: 896, h: 1156, alt: 'A local SR&C crew laying concrete blocks for a foundation on a steep hillside' },
  'women-meeting': { w: 856, h: 1211, alt: 'Women from the SR&C team planning their business pilot around a table' },
};

// Which photo stands for each pillar (by slug) on the home page tiles.
const PILLAR_PHOTO = { education: 'kids-village', 'water-shelter': 'water-tank', jobs: 'build-crew' };

// The photo seen through the "o" of "Together" at the top of the home page.
// To change it: add the new photo above (a -480.jpg and a -960.jpg in
// public/img/photos, landscape works best) and put its name here.
const HOME_OPENING_PHOTO = 'team-honiara';

module.exports = { PHOTOS, PILLAR_PHOTO, HOME_OPENING_PHOTO };
