-- =====================================================================
-- Migration 20 — Restore the approved About leadership placeholders
--
-- PR #34 replaced the approved pending-confirmation copy with sample
-- profiles. This migration restores the approved introduction and team
-- caption in existing published and draft About content versions.
--
-- Safe to run more than once. It changes a field only when it still
-- contains the exact PR #34 filler value; any later staff edits are kept.
-- It does not publish a draft or change content-version status.
-- =====================================================================

CREATE OR REPLACE FUNCTION pg_temp.restore_about_field(
  p_field TEXT,
  p_old TEXT,
  p_new TEXT
) RETURNS VOID AS $f$
  UPDATE content_versions cv
     SET fields = jsonb_set(cv.fields, ARRAY[p_field], to_jsonb(p_new), TRUE)
    FROM content_items ci
   WHERE ci.item_id = cv.item_id
     AND ci.item_key = 'about'
     AND cv.status IN ('published', 'draft')
     AND cv.fields->>p_field = p_old;
$f$ LANGUAGE sql;

SELECT pg_temp.restore_about_field(
  'leadership',
  $old$SR&C’s day-to-day work is led by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

The board sets priorities, approves every expenditure and reviews the monthly reports that also go to donors and the Solomon Islands authorities.$old$,
  $new$SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information.$new$
);

SELECT pg_temp.restore_about_field(
  'team_caption',
  'Members of the SR&C team and volunteers in the Honiara office.',
  'Members of the SR&C team in Honiara. Individual names and roles are being confirmed.'
);

SELECT pg_temp.restore_about_field(
  'leadership_profiles_note',
  'The people who guide SR&C’s work.',
  ''
);

SELECT pg_temp.restore_about_field('profile1_name', 'Corey Lindley', '');
SELECT pg_temp.restore_about_field('profile1_role', 'Co-founder and board chair', '');
SELECT pg_temp.restore_about_field(
  'profile1_bio',
  'Corey spent his career growing global businesses, including as CFO of Nu Skin Enterprises and CFO and CEO of doTERRA International. With Janis, he founded SR&C after an 18-month mission in the Solomon Islands, and their family continues to fund its work.',
  ''
);

SELECT pg_temp.restore_about_field('profile2_name', 'Janis Lindley', '');
SELECT pg_temp.restore_about_field('profile2_role', 'Co-founder and board member', '');
SELECT pg_temp.restore_about_field(
  'profile2_bio',
  'Janis has founded and supported several charities, including Bridle Up Hope in Mapleton, Utah. She co-founded SR&C with Corey to help Solomon Islands families build lives of dignity and self-reliance.',
  ''
);

SELECT pg_temp.restore_about_field('profile3_name', 'Grace Tanavalu', '');
SELECT pg_temp.restore_about_field('profile3_role', 'Country manager, Honiara', '');
SELECT pg_temp.restore_about_field(
  'profile3_bio',
  'Grace leads SR&C’s Honiara office and local staff, coordinating field officers, school-fee support and building crews on Guadalcanal, Malaita and Makira.',
  ''
);
