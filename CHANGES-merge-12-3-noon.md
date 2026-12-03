# Updates 15 + 16 merged into main (12/3 11:52), with line comments

Upload this one zip. It contains every file from updates 15 and 16 (see CHANGES-update-15.md and
CHANGES-update-16.md) merged with your 11:52 main.

## One conflict, decided like this
Your 11:52 main turned the About "Board and leadership" cards into blank placeholders
("Profile template · awaiting confirmation"). Update 15 filled the same cards with names
(Corey Lindley, Janis Lindley, Grace Tanavalu — Grace is fictional), as asked ("anywhere there is
'pending name' stuff, just add fillers"). This merge keeps the **filled cards**, plus your CSS
changes where they don't conflict. To go back to blank cards instead, keep main's versions of
lib/content-pages.js, views/public/about.ejs and the leadership block in public/css/public.css.

## Line comments added
Comments explaining what each part does and why, in:
- routes/admin/pillars.js, routes/admin/contentPhotos.js, lib/contentPhotos.js
- public/js/photo-upload.js, public/js/field/sync.js (upload reasons), public/js/impact-map.js (map changes)
(app.js, lib/csrf.js, routes/impactMapApi.js and the views already carry comments for the new parts.)

## SQL for RDS (once each, in order, if not run yet)
15, 16, 17 (teammates), 18_content_photos, 19_filler_content. Next migration = 20.
