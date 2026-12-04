// Small display helpers, exposed to every EJS view via res.locals.
const LABELS = {
  inquiry_type: { donor: 'Donor', funder: 'Funder / foundation', university: 'University', business: 'Business', volunteer: 'Volunteer / mentor', other: 'Other' },
  inquiry_status: { new: 'New', contacted: 'Contacted', in_conversation: 'In conversation', partner_donor: 'Partner / Donor', closed: 'Closed' },
  entry_type: { visit: 'Visit', people_served: 'People served', business_metrics: 'Business metrics', story: 'Story' },
  review_status: { pending: 'Pending review', approved: 'Approved', needs_changes: 'Needs changes', rejected: 'Rejected' },
  support_type: { funding: 'Funding', student_projects: 'Student projects', mentoring: 'Mentoring', expertise: 'Expertise', in_kind: 'In-kind' },
  consent_status: { no_people: 'No people', consent_recorded: 'Consent recorded', needs_consent: 'Needs consent' },
  role: { admin: 'Admin', editor: 'Editor', viewer: 'Viewer', field: 'Field staff' },
};
const GIVING_RANGES = ['Under $1,000', '$1,000–$4,999', '$5,000–$24,999', '$25,000+', 'Not sure yet'];
// ISO 3166-1 alpha-2 country and territory codes. Names are generated
// with the runtime's localized region-name data so the contact form can serve
// visitors worldwide without depending on a third-party lookup service.
const ISO_COUNTRY_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const COUNTRIES = ISO_COUNTRY_CODES.map(code => regionNames.of(code)).filter(Boolean).sort((a, b) => a.localeCompare(b));
const US_STATES = [
  'Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut','Delaware','Florida','Georgia',
  'Hawaii','Idaho','Illinois','Indiana','Iowa','Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts',
  'Michigan','Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire','New Jersey',
  'New Mexico','New York','North Carolina','North Dakota','Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island',
  'South Carolina','South Dakota','Tennessee','Texas','Utah','Vermont','Virginia','Washington','West Virginia',
  'Wisconsin','Wyoming','District of Columbia'
];

const label = (group, key) => LABELS[group]?.[key] || key || '';
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
// Render timestamps as semantic <time> elements. The browser formats them in
// the viewer's device time zone (Utah staff see Mountain Time; Honiara staff
// see Solomon Islands Time). Keep a UTC fallback if JavaScript is unavailable.
const fmtDateTime = d => {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  const iso = date.toISOString();
  const fallback = date.toLocaleString('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
  return '<time class="local-datetime" datetime="' + iso + '">' + fallback + '</time>';
};
const fmtNum = n => n == null ? '' : Number(n).toLocaleString('en-US');
const isoDate = d => d ? new Date(d).toISOString().slice(0, 10) : '';

// Dates on the server. SR&C works in Honiara (UTC+11), so a server-side
// "today" means Honiara's today, not UTC's (which lags 11 hours behind).
const honiaraToday = () => new Date(Date.now() + 11 * 3600000).toISOString().slice(0, 10);
// Latest date that is "today" ANYWHERE on Earth (UTC+14). Use it for
// "not in the future" checks so no time zone's real today is ever refused.
const latestToday = () => new Date(Date.now() + 14 * 3600000).toISOString().slice(0, 10);

// Is this a link to a page on OUR site? Must start with one "/" (not "//" or
// "/\", which browsers treat as another website), with no backslashes,
// spaces or control characters anywhere. Used for "back" redirects and
// staff-facing "Seen on" links (security review L7).
const isLocalPath = v => typeof v === 'string' && v.length <= 300 && /^\/(?![\/\\])[^\\\s\u0000-\u001f\u007f]*$/.test(v);

module.exports = { isLocalPath, LABELS, GIVING_RANGES, COUNTRIES, US_STATES, label, fmtDate, fmtDateTime, fmtNum, isoDate, honiaraToday, latestToday };
