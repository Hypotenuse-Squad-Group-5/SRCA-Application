-- =====================================================================
-- Migration 22 — Update the About leadership introduction wording
--
-- Replaces only known earlier placeholder copy in published and draft
-- About content. Any wording subsequently edited by staff is preserved.
-- Safe to run more than once.
-- =====================================================================

-- Fixed (12/3 evening): "::text" after the $new$...$new$ text below. Without it PostgreSQL
-- can't tell what type to_jsonb() is getting and the whole file stops with an error.
UPDATE content_versions cv
   SET fields = jsonb_set(
     cv.fields,
     '{leadership}',
     to_jsonb($new$SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization, so these are placeholders for now.$new$::text),
     TRUE
   )
  FROM content_items ci
 WHERE ci.item_id = cv.item_id
   AND ci.item_key = 'about'
   AND cv.status IN ('published', 'draft')
   AND cv.fields->>'leadership' IN (
     'Board and leadership names to come from SR&C (placeholder).',
     $old1$SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information.$old1$,
     $old2$SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information. The team photograph below shows members of the SR&C team in Honiara; it is not intended to represent a confirmed list of board members.$old2$
   );
