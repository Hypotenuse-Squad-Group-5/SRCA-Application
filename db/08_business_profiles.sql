-- 08 — Business profile pages (/our-businesses/:id), update 6.
-- No table changes. Adds starter wording for the two new profile boxes
-- ("Why this business" and "Ways a partner can help") to the PUBLISHED
-- version of each business's content, only where those boxes are empty.
-- Safe to run more than once and safe on RDS: it never overwrites wording
-- staff have already written, and it touches nothing else.
-- SR&C should review this wording in Admin -> Site content before launch.

UPDATE content_versions v
SET fields = jsonb_build_object(
      'why', 'Over 600 microloans taught us that most borrowers had never held a job, and most of those businesses did not succeed. So SR&C now starts and runs businesses itself: people get a steady job first, then the skills to run a business of their own.' || E'\n\n' ||
             'A café suits this well: the women''s team earns a wage while learning to serve customers, handle cash and keep the shelves stocked.',
      'how_to_help', 'Help us find an affordable site outside the hotels' || E'\n' ||
                     'Mentor the team on running a café: stock, cash and customers' || E'\n' ||
                     'Supply equipment or ingredients at cost')
    -- anything staff already filled in wins (empty boxes get the starter text)
    || COALESCE((SELECT jsonb_object_agg(k, val) FROM jsonb_each(v.fields) AS t(k, val) WHERE val <> '""'::jsonb), '{}'::jsonb)
FROM content_items i
WHERE i.item_id = v.item_id AND i.item_key = 'business:9' AND v.status = 'published'
  AND COALESCE(v.fields->>'why', '') = '';

UPDATE content_versions v
SET fields = jsonb_build_object(
      'why', 'Over 600 microloans taught us that most borrowers had never held a job, and most of those businesses did not succeed. So SR&C now starts and runs businesses itself: people get a steady job first, then the skills to run a business of their own.' || E'\n\n' ||
             'Most Solomon Islanders already live off farming and fishing, so a farm builds on skills families have, and adds a regular wage and the know-how to raise animals and sell at market.',
      'how_to_help', 'Mentor our team on raising poultry and pigs' || E'\n' ||
                     'Supply chicks, feed or tools at cost' || E'\n' ||
                     'Buy eggs, birds or produce for your business')
    || COALESCE((SELECT jsonb_object_agg(k, val) FROM jsonb_each(v.fields) AS t(k, val) WHERE val <> '""'::jsonb), '{}'::jsonb)
FROM content_items i
WHERE i.item_id = v.item_id AND i.item_key = 'business:10' AND v.status = 'published'
  AND COALESCE(v.fields->>'why', '') = '';
