# Update 10 (Push A): team test-round fixes, plus update 9

Built on main from 12/2 at 6:59 PM. **Update 9 is folded in** (Users: edit details,
delete never-used accounts, reusable email, friendly "too many attempts" page).
See `CHANGES-update-9.md` for its details.

## Database

**No new migration in this update.** Update 9's migration is included and still
needs to be run once on RDS if it hasn't been:

| File | What it does | Safe to re-run? |
|---|---|---|
| `db/10_reusable_staff_email.sql` | Lets a turned-off account's email be used again | Yes |

Also check that `db/09_account_security.sql` was run on RDS (see "Inquiry form 502" below).

## Contact page
- **The form comes first.** On phones, a short "Prefer to talk?" strip (Call, WhatsApp,
  "All phone and email options") sits above the form, and the full list of people
  follows it. The photo is hidden on phones. On desktop, the form is on the left and
  people are on the right.
- **Fixed the one-word-per-line steps** ("You send it…") on phones.
- The page intro now leads with the form.

## Field app (service worker bumped to v9)
- "People you met" is now **"Number of people met"**, in the form, the review step
  and My entries.
- **Choose from gallery:** a second button next to "Take photo" picks one or several
  photos from the camera roll. Each one still needs a consent answer. 30 per entry at most.
- **No sideways scrolling.** The My entries filter chips were the cause; they now wrap.
- **"Sent back" now reaches the phone right away.** The app checked the office for
  updates only every 10 minutes, and never when you switched back to it. An
  installed app usually stays open in the background, so a sent-back entry didn't
  show up. It now checks when the app opens or comes back to the front, at most once a minute.
- **GPS, with a clear status in words:** *Finding GPS… (seconds)*, *GPS found ±20 m*,
  *GPS not found*, *Location is off for this app*, or *No GPS on this phone*.
  - It keeps trying for up to 90 seconds and keeps the most accurate reading.
  - It reuses a fix from the last 5 minutes.
  - Saving is never blocked: until GPS is found, the entry uses the project's
    location and says so. The office sees "Project location (no GPS)".
  - Airplane mode note: with no Wi-Fi or cell towers, a first fix can take a minute
    or more outdoors and may never come indoors. That is how phone GPS works; the
    app now says so instead of failing silently.

## Admin: everywhere
- **Current page highlighted in the menu,** including pages under it (one entry,
  one user…). It never worked before: the code compared against "/admin/admin/…".
- **Phones and small tablets:** the menu is collapsed behind a **Menu** button,
  with the current page name beside it.
- **No sideways scrolling** on desktop or phone. Wide tables scroll inside their own
  box, and on phones each table row becomes a stacked card with labels.
- A non-numeric record address (e.g. `/admin/content/home`) is now "Page not found"
  instead of a server error.

## Admin → Field entries
- **Each list is its own queue.** Entry links remember which list (and filters) you came from.
  - **Pending:** after Approve, Send back or Reject you go to the **next pending entry**.
    After the last one you go back to the list ("That was the last pending entry").
  - **Opened from All, and pending:** works the same as Pending.
  - **Needs changes, Approved, Rejected:** after a change you go **back to that list**.
  - The back link says where it goes ("← Back to Approved").
- **Bulk actions** (tick entries, choose an action, then *Apply to selected*):

  | List | Actions |
  |---|---|
  | Pending | Approve · Send back (one note for all) · Reject (one reason + confirm) |
  | Needs changes | Reject |
  | Approved, Rejected | Move back to Pending (note required) |

  Each entry gets its own audit and History line, marked "(bulk)". Entries that
  changed status meanwhile are skipped and listed.

## Admin → Stories & consent
- **Withdraw** moved to each photo's or story's page and needs a tick to confirm
  (no more one-tap withdraw on the list).
- **Restore** for withdrawn photos and stories. It needs a reason ("Withdrawn by mistake"
  or "They agreed again") and a note, and it goes in the audit log and the item's history.
  If a removal request asked for it to come down, you're warned and must tick a second box.
- **"Withdrawing consent from a story" error:** removing the last person from a story
  isn't allowed (a story needs someone who agreed). The message now says to use
  **Withdraw this story** on the same page, and that option is right there.
- The item's history now shows withdrawals and restores as well as edits.

## Admin → Users
- **Save** (role/active) and **Save details** stay grey until something changes,
  and go grey again if you change it back.
- **Turned-off accounts:** the row is greyed except the **Role & access** cell, so
  **Active** and **Save** stay full strength. *Edit details* still works. Both Reset
  buttons are disabled until the account is active again (the server refuses too).
- **Reset confirmations:** each Reset opens a small box, e.g. "Reset password for
  Joseph? … [Yes, reset]". No browser pop-ups. The server also requires the confirm.

## Other
- About page chapter dots: the tap area is now 24 px (accessibility).
- Admin Help updated (review flow, bulk actions, restore, resets).

## Inquiry form 502 checklist
The form works locally on this exact code. On AWS, a 502 means the app process
didn't answer. Check in this order:
1. In pgAdmin on RDS: `SELECT column_name FROM information_schema.columns WHERE table_name = 'inquiries' AND column_name = 'submitted_details';`
   No row means `db/09_account_security.sql` wasn't run. Run it (safe to re-run).
2. Beanstalk → Logs → Request logs → Last 100 lines → the `web.stdout.log` section,
   right after a submit. The real error is printed there.
3. If `AI_MODE=gemini`: check `GEMINI_API_KEY` is set. A bad key falls back to "AI
   unavailable" and should not crash, but the log will say.

## Tests run
- New: field app (18), review flow and bulk (20), withdraw/restore (14), users (14).
- Existing: security (63), users update 9 (19), MFA (10), sign-out (5), field UI (27),
  airplane mode (10 entries), shared phone, and the form smoke test (0 server errors).
- Accessibility (axe): 45 screens, 0 violations.
- Page width: no page-level side-scroll on any admin or field screen at 390 px, 1024 px or 1280 px.
