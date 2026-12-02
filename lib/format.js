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
const COUNTRIES = ['Utah, USA', 'Idaho, USA', 'Arizona, USA', 'California, USA', 'Other US state', 'Solomon Islands', 'Australia', 'New Zealand', 'Other'];

const label = (group, key) => LABELS[group]?.[key] || key || '';
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
const fmtDateTime = d => d ? new Date(d).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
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

module.exports = { isLocalPath, LABELS, GIVING_RANGES, COUNTRIES, label, fmtDate, fmtDateTime, fmtNum, isoDate, honiaraToday, latestToday };
