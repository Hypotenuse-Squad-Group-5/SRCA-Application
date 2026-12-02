# Update 4b — fixes from your review of update 4

**Baseline:** your main from Dec 2, 10:40 AM (with update 4 and the team's story-consent, privacy and WASH-photo work). **Merged:** everything the team changed is kept. **No new database changes** (keep running the team's `db/06_story_consent_confirmation.sql`). Restart the server afterwards.

| What you saw | Fix | Files |
|---|---|---|
| Scrolling back up through the opening stuttered badly | The page kept redrawing the huge, invisible zoomed-in layer. Now it stops drawing that layer once the photo fills the screen (and the off-screen lei), keeps the zoom on the graphics card while scrolling, and ignores the phone's address bar sliding in and out. Measured with the processor slowed 4×: the worst frame scrolling back up went from **0.9 seconds** to **0.05 seconds**. | `public/js/zoom-intro.js` |
| "Low-data mode" said "Your form expired" | That footer form had no security token, so it failed for anyone signed in as staff (public visitors were fine). Same bug, now fixed, on the **contact form** and the **remove-a-photo form**. The token partial now adds itself only when someone is signed in. | `views/partials/csrf.ejs`, `views/partials/public-bottom.ejs`, `views/public/contact.ejs`, `views/public/remove-request.ejs` |
| "Caring Forever" touched the "g" of "Together" | More space between the lines. | `public/css/public.css` |
| "Scroll" should do something | It's now a button: it glides down (about 2 seconds, so the zoom plays out) to the photo with "A local team…", then puts keyboard focus on that heading. Any wheel, touch or key press stops the glide. It hides once you're past the middle. | `views/partials/zoom-intro.ejs`, `public/js/zoom-intro.js`, `public/css/public.css` |
| — (merge) | The team's new "I confirm each named person agreed" box on the field story form didn't wake up the "Save draft" button (it now does), and the field files changed without a new service-worker version, so phones would have kept the old form. Bumped to `srandc-field-v6`. | `public/js/field/new-entry.js`, `public/sw.js` |
| — (merge) | `remove-request.ejs` was changed by both of us: the team's "I've read the privacy policy" line and my security token are both kept. | `views/public/remove-request.ejs` |
| — (found while testing) | The invisible introduction sat on top of the "Scroll" button and could be clicked before it appeared. It now ignores clicks until it's mostly visible. Keyboard users who Tab to its buttons are scrolled straight to it. | same |

**Heads-up (team decision, not changed):** the home page and pillar pages now only show stories with `story_consent_confirmed = TRUE`. The seeded sample story is FALSE after `db/06`, so on a fresh database the home page has **no story section**. If you want it back for the demo, mark that sample story confirmed (in `02_seed.sql` or in the admin).

**Tested (on the merged code):** "Scroll" button (glides to the end, focus moves to the heading), Tab into the hidden buttons, scroll down/up/down/up timing, still version (reduce motion, low-data, no JavaScript), low-data toggle signed in and signed out, contact and remove-a-photo forms signed in, remove-request flow, every admin form (86, 0 server errors), accessibility on the home page: 0 violations.
