# Update 14: heading font served from our own site (Corey's #10)

Built on main from 12/2 at 9:11 PM, and **includes update 13**. Drag onto that main, with or without update 13 already merged. No database changes beyond update 13's `db/14_import_uploads.sql`.

- **The one heading font (Source Serif 4) is now served from this site** (`public/fonts/`, two files of ~21 KB) instead of Google Fonts.
  - No request to Google (one less connection and DNS lookup on slow networks, and no third party seeing visitors).
  - Text shows straight away in Georgia and switches when the font arrives (`font-display: swap`), so slow 3G never waits for text.
  - **Low-data mode never downloads it** (headings use Georgia).
- Security policy tightened: the site no longer allows any Google Fonts address.
- License: SIL Open Font License, included as `public/fonts/OFL-source-serif-4.txt`.

Checked: normal pages load only `/fonts/source-serif-4-latin-600-normal.woff2` from our own site; low-data pages load no font; no security-policy errors.
