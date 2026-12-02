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

  // Added Dec 2026 from SR&C's own photo folder (originals, not deck crops).
  // big: true = there is also a -1600.jpg for wide page-top photos.
  // xl: there is also a -xl.jpg this many pixels wide, for photos shown
  // across a whole big screen (the home opening photo, photo-behind page tops).
  // pos: which part of the photo to keep when a wide page top crops it
  // (CSS object-position: '50% 30%' = keep the upper-middle).
  'office-team': { w: 1600, h: 1200, big: true, xl: 2400, pos: '50% 45%', alt: 'About twenty SR&C staff and volunteers smiling together in the Honiara office' },
  'beach-group': { w: 1600, h: 1200, big: true, xl: 2400, pos: '50% 38%', alt: 'A large group of villagers, children and SR&C volunteers on a beach under a big tree' },
  'classroom': { w: 1600, h: 1200, big: true, alt: 'Children in green school shirts sitting at desks in a classroom' },
  'students': { w: 960, h: 720, alt: 'A crowd of students in green school uniforms with their teachers and visitors' },
  'field-officers': { w: 960, h: 1280, alt: 'Two SR&C field officers in blue polo shirts smiling on a verandah' },
  'house-frame': { w: 960, h: 1280, alt: 'The timber frame of a new house going up on stilts among banana trees' },
  'repair-before': { w: 960, h: 720, alt: 'Before: a family home built from bent, rusted metal sheets' },
  'repair-after': { w: 960, h: 720, alt: 'After: the same family\'s rebuilt home, painted blue, raised on posts with a verandah' },
  'wash-station': { w: 960, h: 1280, alt: 'A large blue water tank feeding a new concrete wash basin beside a house' },
  'sink': { w: 960, h: 720, alt: 'A newly finished concrete sink and washing bench outside a home, a child watching from the door' },
  'new-bathroom': { w: 960, h: 1280, alt: 'Inside a newly built bathroom with a toilet and a shower' },
  'tank-family': { w: 960, h: 1280, alt: 'A family and their children gathered in front of their new blue water tank' },
  'tank-hill': { w: 960, h: 1707, alt: 'A crew carrying a large water tank up a steep, overgrown hillside' },
  'crew-tank': { w: 1600, h: 1200, big: true, alt: 'A local building crew standing beside a newly installed water tank on a block base' },
  'crew-toilet': { w: 1600, h: 1200, big: true, alt: 'A local crew in hi-vis shirts beside the toilet block and water tank they just built' },
  'crew-foundation': { w: 960, h: 1280, alt: 'Crew members mixing concrete for a foundation on rocky ground' },
  'business-class': { w: 1600, h: 1200, big: true, xl: 2048, pos: '50% 45%', alt: 'Women around a long table during an SR&C small business class' },
  'village-stilts': { w: 1600, h: 1200, big: true, xl: 2048, pos: '50% 55%', alt: 'A village of houses on stilts over calm water, with forest behind' },
  'women-tank': { w: 960, h: 720, alt: 'Two women standing in front of their new water tank' },
  'founders-village': { w: 960, h: 1280, alt: 'Corey and Janis Lindley with a crowd of village children and families beside a water tank' },
  'garden': { w: 960, h: 1275, alt: 'A woman standing in a garden of red flowers and young plants' },
  'village-hut': { w: 1600, h: 1200, big: true, xl: 2048, pos: '50% 55%', alt: 'Families and children gathered on a path in front of a thatched village house' },
  'beach-sunset': { w: 1600, h: 1200, big: true, xl: 2048, pos: '50% 28%', alt: 'Children playing on a black-sand beach in the late afternoon' },
  'mother-baby': { w: 960, h: 1280, alt: 'A smiling mother holding her baby in a village yard' },
};

// Which photo stands for each pillar (by slug) on the home page tiles.
const PILLAR_PHOTO = { education: 'kids-village', 'water-shelter': 'water-tank', jobs: 'build-crew' };

// The photo seen through the "o" of "Together" at the top of the home page.
// To change it: add the new photo above (a -480.jpg and a -960.jpg in
// public/img/photos, landscape works best, ideally with an xl size so it
// stays sharp on big screens) and put its name here.
const HOME_OPENING_PHOTO = 'beach-group';

// Photo at the top of each public page (by page). Change freely: any name above.
const PAGE_PHOTO = {
  'our-work': 'office-team', about: 'village-stilts', 'our-businesses': 'business-class',
  accountability: 'village-hut', 'get-involved': 'beach-sunset',
  education: 'classroom', 'water-shelter': 'crew-tank', jobs: 'crew-toilet',
};

// Extra photos shown on each pillar page until approved field photos exist.
const PILLAR_GALLERY = {
  education: ['students', 'kids-village', 'mother-baby'],
  'water-shelter': ['wash-station', 'tank-family', 'tank-hill', 'sink', 'new-bathroom', 'house-frame'],
  jobs: ['crew-foundation', 'build-crew', 'field-officers'],
};

// The default photo for each business profile, by project id. Staff can pick a
// different one in Admin → Site content (the business's "Photo" box).
const BUSINESS_PHOTO = { 9: 'women-meeting', 10: 'garden' };

module.exports = { PHOTOS, PILLAR_PHOTO, HOME_OPENING_PHOTO, PAGE_PHOTO, PILLAR_GALLERY, BUSINESS_PHOTO };
