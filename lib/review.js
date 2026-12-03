// Review decisions on field entries: reject reasons and the entry history.
//
// Rejecting is not a judgement of the field worker. Most rejections are
// duplicates or practice entries, so the phone shows a calm, specific reason
// ("already reported, so it's counted once"), not just "Rejected".
// `field` is the text the field worker reads; `label` is the office's option.
// Wrong project or wrong numbers are NOT reasons to reject: fix those with
// "Save corrections" so the work still counts.
const REJECT_REASONS = {
  duplicate: {
    label: 'Already reported (duplicate)',
    field: 'This was already reported in another entry, so it is counted once.',
  },
  practice: {
    label: 'Practice or test entry',
    field: 'This looks like a practice or test entry, so it is not counted.',
  },
  not_ours: {
    label: 'Not an SR&C activity',
    field: 'This activity is not part of an SR&C project, so it is not counted here.',
  },
  other: { label: 'Other reason (explain below)', field: '' },
};

// An entry recorded this far (km) from its project's own location can't be
// approved until a reviewer ticks "I checked the location". Usually it means
// the worker picked the wrong project.
const FAR_KM = 25;

// Straight-line distance in km (haversine).
function distKm(lat1, lng1, lat2, lng2) {
  const r = x => x * Math.PI / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

// Distance between where the entry was recorded and its project, or null
// when there's nothing to compare (no point, or it IS the project location).
function entryDistance(e) {
  if (e.location_source === 'project') return null;
  const vals = [e.lat, e.lng, e.proj_lat, e.proj_lng].map(v => (v == null ? NaN : Number(v)));
  if (vals.some(v => !Number.isFinite(v))) return null;
  return distKm(...vals);
}

// Build the text saved in field_entries.review_reason (the phone shows it).
// Returns null when the input is not enough: "other" needs a note.
function rejectText(code, note) {
  const r = REJECT_REASONS[code];
  note = String(note || '').trim().slice(0, 500);
  if (!r) return null;
  if (code === 'other') return note || null;
  return note ? `${r.field} Office note: ${note}` : r.field;
}

// One line per audit event, newest last, in plain words for the history list.
const ACTION_TEXT = {
  'entry.create': 'Uploaded from the field app',
  'entry.resubmit': 'Resent from the field app after changes',
  'entry.edit': 'Corrected in the office',
  'entry.approve': 'Approved',
  'entry.needs_changes': 'Sent back for changes',
  'entry.rejected': 'Rejected (not counted)',
  'entry.reopen': 'Moved back to Pending',
  'entry.conflict_detected': 'Phone upload clashed with an office change',
  'entry.conflict_resolved': 'Field worker chose a version',
  'consent.edit': 'Consent record edited',
  'consent.withdraw_story': 'Story consent withdrawn',
  'consent.withdraw_photo': 'Photo consent withdrawn',
  'consent.restore_story': 'Withdrawn story restored',
  'consent.restore_photo': 'Withdrawn photo restored',
};

function historyLine(row) {
  const d = row.detail || {};
  let text = ACTION_TEXT[row.action] || row.action;
  if (d.via === 'bulk') text += ' (bulk)';
  if (row.action === 'entry.approve' && d.location_checked) text += ` (location checked: ${d.distance_km} km from the project)`;
  if (row.action === 'entry.edit' && d.before && d.after) {
    const changed = Object.keys(d.after).filter(k => String(d.before[k] ?? '') !== String(d.after[k] ?? ''));
    if (changed.length) text += ': ' + changed.map(k => k.replace(/_id$/, '').replace(/_/g, ' ')).join(', ');
  }
  let why = null;
  if (row.action === 'entry.rejected') why = d.reason_code && REJECT_REASONS[d.reason_code]
    ? REJECT_REASONS[d.reason_code].label + (d.note ? ' · ' + d.note : '') : d.reason || null;
  else if (row.action === 'entry.needs_changes' || row.action === 'entry.reopen') why = d.reason || d.note || null;
  else if (d.reason) why = d.reason;
  return { action: row.action, at: row.created_at, who: row.who || 'System', text, why };
}

module.exports = { REJECT_REASONS, rejectText, historyLine, FAR_KM, distKm, entryDistance };
