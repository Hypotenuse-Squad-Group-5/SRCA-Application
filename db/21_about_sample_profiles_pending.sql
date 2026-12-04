-- =====================================================================
-- Migration 21 — Show sample About profiles pending SR&C confirmation
--
-- Restores the three supplied sample profiles for the About-page tiles.
-- Profile fields are populated only when blank, so staff-edited values
-- are preserved. The profile tiles themselves are visibly labelled
-- "Sample profile · pending SR&C confirmation" in the page template.
-- =====================================================================

-- Fixed (12/3 evening): "::text" after the $new$...$new$ text below. Without it PostgreSQL
-- can't tell what type to_jsonb() is getting and the whole file stops with an error.
UPDATE content_versions cv
   SET fields = jsonb_set(
     cv.fields,
     '{leadership}',
     to_jsonb($new$SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information. The team photograph below shows members of the SR&C team in Honiara; it is not intended to represent a confirmed list of board members.$new$::text),
     TRUE
   )
  FROM content_items ci
 WHERE ci.item_id = cv.item_id
   AND ci.item_key = 'about'
   AND cv.status IN ('published', 'draft')
   AND cv.fields->>'leadership' = $old$SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information.$old$;

UPDATE content_versions cv
   SET fields = jsonb_set(cv.fields, '{leadership_profiles_note}', to_jsonb('The people who guide SR&C’s work.'::text), TRUE)
  FROM content_items ci
 WHERE ci.item_id = cv.item_id
   AND ci.item_key = 'about'
   AND cv.status IN ('published', 'draft')
   AND COALESCE(cv.fields->>'leadership_profiles_note', '') = '';

-- Fixed (12/3 evening): an UPDATE ... FROM (VALUES ...) changes each row only ONCE, so the
-- old version filled just one of the nine fields. This builds all the blank fields into one
-- JSON object and merges it in a single change. COALESCE keeps the row as-is when nothing is blank.
UPDATE content_versions cv
   SET fields = cv.fields || COALESCE((
         SELECT jsonb_object_agg(v.field_key, v.field_value)
           FROM (VALUES
             ('profile1_name', 'Corey Lindley'),
             ('profile1_role', 'Co-founder and board chair'),
             ('profile1_bio', 'Corey spent his career growing global businesses, including as CFO of Nu Skin Enterprises and CFO and CEO of doTERRA International. With Janis, he founded SR&C after an 18-month mission in the Solomon Islands, and their family continues to fund its work.'),
             ('profile2_name', 'Janis Lindley'),
             ('profile2_role', 'Co-founder and board member'),
             ('profile2_bio', 'Janis has founded and supported several charities, including Bridle Up Hope in Mapleton, Utah. She co-founded SR&C with Corey to help Solomon Islands families build lives of dignity and self-reliance.'),
             ('profile3_name', 'Grace Tanavalu'),
             ('profile3_role', 'Country manager, Honiara'),
             ('profile3_bio', 'Grace leads SR&C’s Honiara office and local staff, coordinating field officers, school-fee support and building crews on Guadalcanal, Malaita and Makira.')
           ) AS v(field_key, field_value)
          WHERE COALESCE(cv.fields->>v.field_key, '') = ''
       ), '{}'::jsonb)
  FROM content_items ci
 WHERE ci.item_id = cv.item_id
   AND ci.item_key = 'about'
   AND cv.status IN ('published', 'draft');
