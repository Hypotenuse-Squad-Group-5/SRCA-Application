# Update 4: New public look (item 9, part 1), "Rising Together" opening, who-we-help wording

**Baseline:** your main with updates 3 and 3b in it. **No database changes.** Restart the server afterwards.
Field app and admin are **not** touched in this update. Their "simple version" of the new look comes next.

## What's in it

**1. New public look (all public pages, through shared CSS)**
- Square corners, no drop shadows, thin lines instead of boxes, cream background and navy headings (from SR&C's own deck), and the logo's blue, green and gold instead of teal.
- The navy footer and header links are underlined in gold.
- Everything lives in `public/css/public.css`. The older "character" block (blob photo, rounded cards) was replaced, and the new rules are under the headings **"Design refresh"**, **"Home page"** and **"Rising Together zoom intro"**.

**2. Home page rebuilt** (`views/public/home.ejs`, `routes/public.js`)
- **Opening: "Rising Together, Caring Forever"** (`views/partials/zoom-intro.ejs`, `public/js/zoom-intro.js`).
  - **The lei:** a ring of frangipani and leaves, drawn as fine lines from the team's hand sketch. With a mouse it shifts in three depth layers; on phones it drifts slowly.
  - **The zoom:** scrolling flies into the "o" of "Together", which is a window onto a photo, until the photo fills the screen. Then the introduction, the buttons and the who-we-help line rise in.
  - **Still version:** turning off motion, low-data mode or no JavaScript shows the same picture without movement.
  - **Cost:** the shapes are drawn in the page (about 4 KB, no image files).
  - **Screen readers:** they get the real page title as the main heading.
- **Our impact (live):**
  - Each headline number is counted from approved field reports on every visit, and appears once.
  - Under each number: the change in the last 30 days (or the "as of" date).
  - Above the numbers: "N approved reports from N places, last updated …".
  - **Latest from the field:** the 4 newest approved reports, showing project, place and numbers only (never names or notes).
  - The numbers count up the first time they scroll into view (`public/js/home.js`).
- **Three ways we help:** square photo tiles with the words on the photo.
- **Where we work**, **a story** and the **call to action** keep their content, restyled.

**3. Real photos from SR&C's deck** (`public/img/photos/`, `lib/photos.js`, `views/partials/photo.ejs`)
- There are 5 photos, each with a small (480 px) and a large version. Phones download the small one, and low-data mode shows none.
- **To change the opening photo:** edit `HOME_OPENING_PHOTO` in `lib/photos.js`. The alt text for every photo lives in the same file.
- **Before launch:** confirm with SR&C that everyone shown (especially the children) agreed to appear on the website.

**4. Who donations help** (`views/partials/who-we-help.ejs`, one file so the wording stays the same everywhere)
- The text says most help goes to members of The Church of Jesus Christ of Latter-day Saints and their families, and to others when local Church leaders ask.
- **Where it shows:**
  - **Home:** under the opening buttons and in the call to action.
  - **About:** a full "Who we help" section.
  - **Get involved:** a "Before you give" note.
  - **Inquiry form:** a note above "Send message", only when "donor" or "funder" is chosen.

**5. Small fix:** on **Our businesses**, each business card's last line ("Goal: …") spilled into the next card. That bug was already there before this update; fixed in `public.css`.

## Files

New: `lib/photos.js`, `public/img/photos/*.jpg` (10), `public/js/home.js`, `public/js/zoom-intro.js`, `views/partials/photo.ejs`, `views/partials/who-we-help.ejs`, `views/partials/zoom-intro.ejs`, `CHANGES-update-4.md`
Changed: `public/css/public.css`, `routes/public.js`, `views/public/home.ejs`, `views/public/about.ejs`, `views/public/get-involved.ejs`, `views/public/contact.ejs`

**If a teammate changed any of those 6 files since your last upload,** send me the newest main first, and I'll merge so nothing of theirs is lost.

## Tested
Done in Chrome at 1280 px and 390 px (phone):
- The zoom was checked frame by frame, and the mouse depth effect was tested.
- The still version was checked three ways: with "reduce motion" on, in low-data mode and with no JavaScript.
- Accessibility (WCAG 2.2 AA) was checked on every public, field and admin screen.
- Every form was submitted, with no server errors.
- The photo-removal request flow still works.
- The airplane test still passes.
