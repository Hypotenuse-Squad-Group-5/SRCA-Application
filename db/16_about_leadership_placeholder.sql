-- Update only the original About leadership placeholder.
-- This is safe to run against an existing database: manually edited leadership
-- copy is preserved because the UPDATE matches the exact original placeholder.
UPDATE content_versions AS cv
SET fields = jsonb_set(
  cv.fields,
  '{leadership}',
  to_jsonb($leadership$
SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information. The team photograph below shows members of the SR&C team in Honiara; it is not intended to represent a confirmed list of board members.
$leadership$::text),
  TRUE
)
FROM content_items AS ci
WHERE ci.item_id = cv.item_id
  AND ci.item_key = 'about'
  AND cv.status = 'published'
  AND cv.fields->>'leadership' = 'Board and leadership names to come from SR&C (placeholder).';
