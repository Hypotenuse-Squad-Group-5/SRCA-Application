-- Add editable leadership profile-card template fields to the published About page.
-- Existing editor values take precedence; this only supplies missing defaults.
UPDATE content_versions AS cv
SET fields = jsonb_build_object(
  'leadership_profiles_note', 'These cards are layout placeholders only. The number of board members, names and positions have not yet been confirmed.',
  'profile1_name', 'Name pending confirmation',
  'profile1_role', 'Position to be confirmed',
  'profile1_bio', 'Profile details will be added after SR&C confirms this person’s appointment and approves a biography.',
  'profile2_name', 'Name pending confirmation',
  'profile2_role', 'Position to be confirmed',
  'profile2_bio', 'Profile details will be added after SR&C confirms this person’s appointment and approves a biography.',
  'profile3_name', 'Name pending confirmation',
  'profile3_role', 'Position to be confirmed',
  'profile3_bio', 'Profile details will be added after SR&C confirms this person’s appointment and approves a biography.'
) || cv.fields
FROM content_items AS ci
WHERE ci.item_id = cv.item_id
  AND ci.item_key = 'about'
  AND cv.status = 'published';
