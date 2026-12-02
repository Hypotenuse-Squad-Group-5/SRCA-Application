// CSV downloads for the admin site (opens cleanly in Excel and Google Sheets).
// Every cell is quoted; cells that start with = + - @ (or a tab / carriage
// return, which some spreadsheets skip before reading a formula) get a
// leading ' so a spreadsheet won't run them as formulas (CSV injection).
const cell = v => {
  let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};

function toCsv(rows, cols) {
  return [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
}

// name: short file name, e.g. 'field-entries' → solomon-rise-care-field-entries-2026-12-02.csv
function sendCsv(res, name, rows, cols) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="solomon-rise-care-${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + toCsv(rows, cols));   // the BOM makes Excel read accents correctly
}

module.exports = { cell, toCsv, sendCsv };
