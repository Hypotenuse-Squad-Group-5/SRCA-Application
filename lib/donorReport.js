// All figures and citations are assembled here, never by a language model.
const { fmtDate } = require('./format');
const MAX_ENTRIES = 500;
const MAX_TEXT = 60000;
const AUDIENCES = ['supporters', 'prospective', 'internal'];
const STYLES = ['neutral', 'warmer', 'formal'];
const ref = e => `[E-${e.entry_id}]`;
const date = e => e.entry_date_fmt || fmtDate(e.entry_date);
const number = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
const display = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
function metrics(e) {
  const parts = [];
  if (['visit', 'people_served'].includes(e.entry_type) && number(e.people_served))
    parts.push(`${display(e.people_served)} people ${e.entry_type === 'visit' ? 'met' : 'served'}`);
  if (e.entry_type === 'business_metrics') {
    if (number(e.employees)) parts.push(`${display(e.employees)} people employed`);
    if (number(e.hours_worked)) parts.push(`${display(e.hours_worked)} hours worked this month`);
    if (number(e.monthly_revenue)) parts.push(`SBD ${display(e.monthly_revenue)} monthly revenue`);
  }
  return parts.join(', ') || 'approved field report';
}
function options(input = {}) {
  return { audience: AUDIENCES.includes(input.audience) ? input.audience : 'supporters',
    length: input.length === 'short' ? 'short' : 'detailed',
    style: STYLES.includes(input.style) ? input.style : 'neutral',
    storyIds: [...new Set([].concat(input.storyIds || []).map(Number).filter(Number.isSafeInteger))].slice(0, 3) };
}
function group(entries) {
  const groups = new Map();
  for (const e of entries) {
    const key = e.pillar_id ?? e.pillar_name ?? 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  return [...groups.values()];
}
// Numeric/date/enum fields only: project names, stories, notes, staff and GPS
// can contain beneficiary information, so even those labels stay local.
function aiContext(entries, from, to, input = {}) {
  const settings = options(input);
  return { period: { from, to }, audience: settings.audience, length: settings.length, style: settings.style,
    organization: { name: 'Solomon Rise & Care', scope: 'Community programs in the Solomon Islands' },
    approved_report_count: entries.length,
    report_types: Object.fromEntries(['visit', 'people_served', 'business_metrics', 'story'].map(t => [t, entries.filter(e => e.entry_type === t).length])),
    metrics_present: {
      people_met: entries.some(e => e.entry_type === 'visit' && number(e.people_served)),
      people_served: entries.some(e => e.entry_type === 'people_served' && number(e.people_served)),
      employment: entries.some(e => e.entry_type === 'business_metrics' && number(e.employees)),
      hours_worked: entries.some(e => e.entry_type === 'business_metrics' && number(e.hours_worked)),
      monthly_revenue: entries.some(e => e.entry_type === 'business_metrics' && number(e.monthly_revenue)),
    },
    // Only additive service counts are summarized. They are reported contacts,
    // not independently verified unique beneficiaries.
    reported_people_served: entries.filter(e => e.entry_type === 'people_served' && number(e.people_served)).reduce((sum, e) => sum + Number(e.people_served), 0),
    unique_people_verified: false,
    business_metrics_are_snapshots: true };
}
function build(entries, from, to, intro = '', input = {}) {
  if (!entries.length) return `No approved field entries between ${from} and ${to}. Nothing to report yet.`;
  const settings = options(input);
  const lines = [`Update from Solomon Rise & Care — ${from} to ${to}`, '',
    intro || 'This update presents field reports reviewed and approved by the office for the selected period.', ''];
  for (const list of group(entries)) {
    lines.push(String(list[0].pillar_name || 'Other approved reports').toUpperCase());
    if (settings.length === 'short') {
      // Keep every source while replacing repeated business snapshots with the
      // latest non-null value for each metric in each project.
      const business = new Map();
      for (const e of list) {
        if (e.entry_type === 'story') continue;
        if (e.entry_type !== 'business_metrics') { lines.push(`• ${e.project_name}: ${metrics(e)} (${date(e)}) ${ref(e)}`); continue; }
        const key = e.project_id ?? e.project_name;
        if (!business.has(key)) business.set(key, []);
        business.get(key).push(e);
      }
      for (const records of business.values()) {
        records.sort((a,b) => String(b.entry_date || b.entry_date_fmt).localeCompare(String(a.entry_date || a.entry_date_fmt)) || b.entry_id-a.entry_id);
        const parts = [];
        for (const [key,label,prefix] of [['employees','people employed',''],['hours_worked','hours worked this month',''],['monthly_revenue','monthly revenue','SBD ']]) {
          const latest = records.find(e => number(e[key]));
          if (latest) parts.push(`${prefix}${display(latest[key])} ${label} (${date(latest)}) ${ref(latest)}`);
        }
        lines.push(`• ${records[0].project_name}: ${parts.join('; ') || `approved business report (${date(records[0])}) ${ref(records[0])}`}`);
      }
    } else {
      for (const e of list) lines.push(`• ${e.project_name}: ${metrics(e)} (${date(e)}) ${ref(e)}`);
    }
    lines.push('');
  }
  const stories = entries.filter(e => settings.storyIds.includes(e.entry_id) && e.story_text);
  if (stories.length) {
    lines.push('SELECTED STORIES');
    for (const e of stories) lines.push(`“${String(e.story_text).slice(0, 1500)}${e.story_text.length > 1500 ? '…' : ''}” — ${e.project_name} (${date(e)}) ${ref(e)}`, '');
  }
  lines.push('Reading these figures: people met and people served are separate measures. Service counts are reported contacts, not verified unique people. Employment, hours and monthly revenue are dated snapshots and are not added across repeated reports.', '', '[AI draft — review every figure and source before export.]');
  return lines.join('\n');
}
function invalidReferences(text, entries) {
  const ids = new Set(entries.map(e => e.entry_id));
  return [...text.matchAll(/\[E-(\d+)\]/g)].some(match => !ids.has(Number(match[1])));
}
module.exports = { MAX_ENTRIES, MAX_TEXT, AUDIENCES, STYLES, options, metrics, aiContext, build, invalidReferences };
