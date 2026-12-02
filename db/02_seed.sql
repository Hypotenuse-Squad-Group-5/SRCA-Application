-- =====================================================================
-- SR&C seed data (mockup). Figures come from the client deck
-- ("SR&C program data, November 2026") and the Company Profile.
-- People, inquiries and stories below are SAMPLE DATA for the demo.
--
-- Every staff password is:  Intex2026!
-- Every staff MFA secret is: JBSWY3DPEHPK3PXP  (add it to Google
-- Authenticator / Authy as a "key", or use MFA_DEV_BYPASS_CODE locally)
-- Dates are relative to CURRENT_DATE so "overdue" and "recent" stay
-- realistic whenever you rebuild.
-- =====================================================================

-- ---------- Staff ----------------------------------------------------
INSERT INTO staff_users (username, full_name, email, job_title, base_location, password_hash, role, mfa_secret) VALUES
 ('admin',  'Ruth Kabini',    'ruth@srandc.example',    'Office Manager',            'Honiara',          '$2b$10$ZT3NAcVuE1fd1dHX9U4KeO.d/yeP3fqZn6ZYeQ/xq3chANEG9PJ6C', 'admin',  'JBSWY3DPEHPK3PXP'),
 ('editor', 'Daniel Fa''arodo','daniel@srandc.example',  'Communications',            'Honiara',          '$2b$10$ZT3NAcVuE1fd1dHX9U4KeO.d/yeP3fqZn6ZYeQ/xq3chANEG9PJ6C', 'editor', 'JBSWY3DPEHPK3PXP'),
 ('viewer', 'Ellen Hart',     'ellen@srandc.example',   'Board member (US)',         'Utah, USA',        '$2b$10$ZT3NAcVuE1fd1dHX9U4KeO.d/yeP3fqZn6ZYeQ/xq3chANEG9PJ6C', 'viewer', 'JBSWY3DPEHPK3PXP'),
 ('joseph', 'Joseph Maeli',   'joseph@srandc.example',  'Field Officer',             'Auki, Malaita',    '$2b$10$ZT3NAcVuE1fd1dHX9U4KeO.d/yeP3fqZn6ZYeQ/xq3chANEG9PJ6C', 'field',  'JBSWY3DPEHPK3PXP'),
 ('peter',  'Peter Ramo',     'peter@srandc.example',   'Field Officer',             'Kirakira, Makira', '$2b$10$ZT3NAcVuE1fd1dHX9U4KeO.d/yeP3fqZn6ZYeQ/xq3chANEG9PJ6C', 'field',  'JBSWY3DPEHPK3PXP');

-- ---------- Pillars (decision 3) --------------------------------------
INSERT INTO pillars (slug, name, short_name, summary, program_areas, result_metric, result_label, sort_order) VALUES
 ('education', 'Education', 'Education',
  'Families in the Solomon Islands pay school fees. We help children stay in school from nursery to Form 7.',
  E'School fees, nursery to Form 7\nUniforms, books and supplies for families with no income\nMentoring for school and spiritual growth',
  'people_served', 'children and youth kept in school', 1),
 ('water-shelter', 'Clean water & shelter', 'Water & shelter',
  'Safe water, toilets and safer homes, built by local SR&C crews, plus food for those with no one to help.',
  E'WASH stations: water tank, toilet, shower and sink\nHome repair and cyclone reinforcement\nFood support for widows and single mothers\nHumanitarian aid after disasters',
  'people_served', 'people with clean water, safer homes or food', 2),
 ('jobs', 'Job creation', 'Job creation',
  'A job first, then a business. SR&C hires locally and is starting businesses it owns.',
  E'Local SR&C building and program crews\nSR&C-owned businesses (café / shave ice, farming)\nLearning to hold a job before running a business',
  'employees', 'local jobs', 3);

-- ---------- Projects & businesses (map pins) ---------------------------
INSERT INTO projects (pillar_id, name, kind, summary, place_name, latitude, longitude, start_date) VALUES
 (1, 'School fees — Honiara',              'project',  'School fees and supplies for children in Honiara wards.',                 'Honiara, Guadalcanal', -9.43300, 159.95500, '2025-02-01'),
 (1, 'School fees — Malaita',              'project',  'School fees for children around Auki and North Malaita.',                 'Auki, Malaita',        -8.76800, 160.70300, '2025-02-01'),
 (1, 'School fees — Western Province',     'project',  'School fees for children in Gizo and nearby islands.',                    'Gizo, Western',        -8.10000, 156.84000, '2025-06-01'),
 (2, 'WASH stations — Malaita',            'project',  'Water tank, toilet, shower and sink at members'' homes around Auki.',     'Auki, Malaita',        -8.80000, 160.73000, '2025-03-01'),
 (2, 'WASH stations — Guadalcanal',        'project',  'Water tank, toilet, shower and sink at homes east of Honiara.',           'East Guadalcanal',     -9.47000, 160.08000, '2025-03-01'),
 (2, 'Home repair — Makira',               'project',  'Repairing homes for widows, the elderly and single parents; cyclone reinforcement.', 'Kirakira, Makira', -10.45500, 161.92000, '2025-08-01'),
 (2, 'Food support — Honiara',             'project',  'Monthly food support for widows and single mothers with no other help.',  'Honiara, Guadalcanal', -9.44000, 159.97000, '2025-04-01'),
 (3, 'SR&C local crews',                   'project',  'Local building and program crews employed by SR&C.',                      'Honiara, Guadalcanal', -9.42800, 159.96500, '2025-01-15'),
 (3, 'Café / shave ice shop (pilot)',      'business', 'A café and shave ice shop run by the SR&C women''s team.',                'Honiara (site TBD)',   -9.42700, 159.94800, '2026-12-01'),
 (3, 'Farming & gardens (pilot)',          'business', 'Chickens, pigs and crops grown to sell in local markets.',                'Guadalcanal Plains',   -9.45500, 160.15000, '2026-12-01');

-- ---------- Historical totals (approved) -------------------------------
-- The client's existing records live on paper and in Excel. These rows
-- stand in for an import of those records so public results are
-- calculated from data, matching the deck: 977 children in school,
-- 450+ people served by 105 WASH stations, 65 widows & single mothers
-- receiving food, 110 local employees.
INSERT INTO import_batches (file_name, row_count, imported_by, created_at)
VALUES ('SR&C program records Nov 2026.xlsx', 7, 1, CURRENT_DATE - 14);

INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, location_source,
  people_served, employees, note, recorded_by, review_status, reviewed_by, reviewed_at, source, import_batch_id, created_at)
VALUES
 (gen_random_uuid(), 1, 'people_served', CURRENT_DATE - 20, -9.43300, 159.95500, 'import', 612, NULL, 'Imported: students on school-fee support, 2026 school year', 1, 'approved', 1, CURRENT_DATE - 13, 'import', 1, CURRENT_DATE - 14),
 (gen_random_uuid(), 2, 'people_served', CURRENT_DATE - 20, -8.76800, 160.70300, 'import', 290, NULL, 'Imported: students on school-fee support, 2026 school year', 1, 'approved', 1, CURRENT_DATE - 13, 'import', 1, CURRENT_DATE - 14),
 (gen_random_uuid(), 3, 'people_served', CURRENT_DATE - 20, -8.10000, 156.84000, 'import',  75, NULL, 'Imported: students on school-fee support, 2026 school year', 1, 'approved', 1, CURRENT_DATE - 13, 'import', 1, CURRENT_DATE - 14),
 (gen_random_uuid(), 4, 'people_served', CURRENT_DATE - 20, -8.80000, 160.73000, 'import', 255, NULL, 'Imported: 58 WASH stations completed to date', 1, 'approved', 1, CURRENT_DATE - 13, 'import', 1, CURRENT_DATE - 14),
 (gen_random_uuid(), 5, 'people_served', CURRENT_DATE - 20, -9.47000, 160.08000, 'import', 195, NULL, 'Imported: 47 WASH stations completed to date', 1, 'approved', 1, CURRENT_DATE - 13, 'import', 1, CURRENT_DATE - 14),
 (gen_random_uuid(), 7, 'people_served', CURRENT_DATE - 20, -9.44000, 159.97000, 'import',  65, NULL, 'Imported: widows and single mothers on food support', 1, 'approved', 1, CURRENT_DATE - 13, 'import', 1, CURRENT_DATE - 14),
 (gen_random_uuid(), 8, 'business_metrics', CURRENT_DATE - 20, -9.42800, 159.96500, 'import', NULL, 110, 'Imported: local employees on payroll', 1, 'approved', 1, CURRENT_DATE - 13, 'import', 1, CURRENT_DATE - 14);

-- ---------- Recent field entries (sample) -----------------------------
-- Approved story with consent -> feeds the featured story on Home.
INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, people_served, story_text, note,
  recorded_by, review_status, reviewed_by, reviewed_at, created_at)
VALUES
 ('11111111-1111-4111-8111-111111111111', 4, 'story', CURRENT_DATE - 9, -8.79120, 160.72040, 7,
  'Before the tank, my daughters walked to the stream twice a day before school. Now we have clean water at home, and they are never late. The crew who built it are young men from our own ward, and now they have work too.',
  'SAMPLE STORY — replace with a real consented story from SR&C.',
  4, 'approved', 1, CURRENT_DATE - 7, CURRENT_DATE - 9);
INSERT INTO consent_people (entry_id, person_name, consented_on, recorded_by)
VALUES (currval('field_entries_entry_id_seq'), 'Esther Ramofafia (sample name)', CURRENT_DATE - 9, 4);

-- Pending: waits in the admin review queue (C4).
INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, people_served, note, recorded_by, created_at)
VALUES
 ('22222222-2222-4222-8222-222222222222', 6, 'visit', CURRENT_DATE - 2, -10.45810, 161.91770, 5,
  'Roof frame on the Taro family house is finished. Need 12 more sheets of iron before the wet season.', 5, CURRENT_DATE - 2),
 ('33333333-3333-4333-8333-333333333333', 10, 'business_metrics', CURRENT_DATE - 1, -9.45520, 160.15110, NULL,
  'First week with the chicken shed. 2 workers full time, 1 part time.', 5, CURRENT_DATE - 1);
UPDATE field_entries SET employees = 3, hours_worked = 96, monthly_revenue = 0
WHERE client_uuid = '33333333-3333-4333-8333-333333333333';

-- Needs changes: shows up in Joseph's "Needs attention" list with the reason.
INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, location_source, people_served, note,
  recorded_by, review_status, review_reason, reviewed_by, reviewed_at, version, created_at)
VALUES
 ('44444444-4444-4444-8444-444444444444', 2, 'people_served', CURRENT_DATE - 4, -8.76800, 160.70300, 'project', 40,
  'Visited Auki Primary to confirm fee payments.', 4, 'needs_changes',
  'Is 40 the number of students, or families? Please split them out in the note.', 1, CURRENT_DATE - 3, 2, CURRENT_DATE - 4);

-- ---------- Lite CRM (sample inquiries) -------------------------------
INSERT INTO contacts (full_name, email, phone, organization, org_role, country_region, newsletter_opt_in, created_at) VALUES
 ('Mark Olsen',        'mark.olsen@example.com',     '+1 801 555 0142', NULL,                          NULL,                    'Utah, USA',        TRUE,  CURRENT_DATE - 12),
 ('Priya Natarajan',   'pnatarajan@example.edu',     NULL,              'Brigham Young University',    'Faculty, Civil Eng.',   'Utah, USA',        FALSE, CURRENT_DATE - 9),
 ('Hannah Webb',       'hwebb@example.org',          '+1 208 555 0199', 'Webb Family Foundation',      'Program Officer',       'Idaho, USA',       TRUE,  CURRENT_DATE - 3),
 ('Solomon Tradewinds','orders@example.sb',          '+677 555 210',    'Tradewinds Supplies Ltd',     'Owner',                 'Solomon Islands',  FALSE, CURRENT_DATE - 2),
 ('cheap pills',       'promo@spam.example',         NULL,              NULL,                          NULL,                    'Other',            FALSE, CURRENT_DATE - 1);

INSERT INTO inquiries (contact_id, inquiry_type, giving_range, university_program, message, consent_to_contact, source_page,
  status, owner_id, first_response_at, triage_type, triage_pillar_id, triage_value, triage_is_spam, suggested_owner_id, ai_draft_reply, created_at) VALUES
 (1, 'donor', '$1,000–$4,999', NULL,
  'My family served in the Solomon Islands years ago. We would like to help with school fees. How does that work?',
  TRUE, '/get-involved#donors', 'new', 1, NULL, 'donor', 1, 'medium', FALSE, 1,
  NULL, CURRENT_DATE - 12),
 (2, 'university', NULL, 'BYU Civil Engineering capstone',
  'Our capstone students could design low-cost rainwater catchment for rural homes. Is that useful to SR&C?',
  TRUE, '/get-involved#universities', 'contacted', 2, CURRENT_DATE - 8, 'university', 2, 'medium', FALSE, 2,
  NULL, CURRENT_DATE - 9),
 (3, 'funder', '$25,000+', NULL,
  'Our foundation funds clean water in the Pacific. Can you share governance documents and a budget for WASH stations?',
  TRUE, '/accountability', 'new', NULL, NULL, 'funder', 2, 'high', FALSE, 1,
  NULL, CURRENT_DATE - 3),
 (4, 'business', NULL, NULL,
  'We sell day-old chicks and feed in Honiara. Could we supply your farming pilot?',
  TRUE, '/our-businesses', 'new', NULL, NULL, 'business', 3, 'medium', FALSE, 1,
  NULL, CURRENT_DATE - 2),
 (5, 'other', NULL, NULL,
  'BUY CHEAP PILLS NOW!!! best price click here',
  TRUE, '/contact', 'new', NULL, NULL, 'other', NULL, 'low', TRUE, NULL,
  NULL, CURRENT_DATE - 1);

INSERT INTO inquiry_pillars VALUES (1,1),(2,2),(3,2),(4,3);
INSERT INTO inquiry_support_types VALUES (1,'funding'),(2,'student_projects'),(2,'expertise'),(3,'funding'),(4,'in_kind');
INSERT INTO inquiry_notes (inquiry_id, author_id, body, created_at)
VALUES (2, 2, 'Emailed Priya the WASH station design. She will send a project outline next week.', CURRENT_DATE - 8);

-- ---------- Editable site content (C5) --------------------------------
INSERT INTO content_items (item_key, kind, label) VALUES
 ('home',             'page',     'Home page'),
 ('about',            'page',     'About'),
 ('accountability',   'page',     'Accountability'),
 ('get-involved',     'page',     'Get Involved'),
 ('contact',          'contact',  'Contact people'),
 ('pillar:education',      'pillar', 'Our Work — Education'),
 ('pillar:water-shelter',  'pillar', 'Our Work — Clean water & shelter'),
 ('pillar:jobs',           'pillar', 'Our Work — Job creation'),
 ('business:9',       'business', 'Business — Café / shave ice shop'),
 ('business:10',      'business', 'Business — Farming & gardens');

INSERT INTO content_versions (item_id, fields, status, note, created_by, published_by, published_at) VALUES
 (1, '{"hero_title":"Rising Together, Caring Forever.","hero_text":"Solomon Rise & Care helps families in the Solomon Islands live with dignity, faith and self-reliance: children in school, clean water at home, and real jobs close to home.","results_intro":"Counted from reports our field staff record and our office approves.","cta_title":"Help a family rise","cta_text":"Tell us how you would like to help. A real person in our team will reply."}', 'published', 'Initial content', 2, 2, now()),
 (2, '{"history":"Solomon Rise & Care Association (SR&C) began in 2025, after Corey and Janis Lindley served an 18-month mission for The Church of Jesus Christ of Latter-day Saints in the Solomon Islands. They saw families who could not pay school fees, homes without safe water, and young people with no formal job to go to. With local Solomon Islanders, they founded SR&C to help.\nToday a local team based in Honiara runs the work. Needs are found through local Church leaders, Relief Society sisters and ministering visits.","founders":"Corey and Janis Lindley have spent decades helping families build lives of dignity and self-reliance. Corey was CFO of Nu Skin Enterprises and CFO and CEO of doTERRA International. Janis founded Bridle Up Hope Mapleton, which helps girls and women through work with horses. They have 8 children and 31 grandchildren.","leadership":"Board and leadership names to come from SR&C (placeholder).","legal_status":"Registered as CT 134 of 2026 under the Charitable Trust Act, Solomon Islands.","partners":"The Church of Jesus Christ of Latter-day Saints\nOrchard Charities\nBYU Pathway Worldwide\nWorld Vision (proposed HER Project)"}', 'published', 'Initial content', 2, 2, now()),
 (3, '{"intro":"We keep cash-based accounts and send monthly reports to our donors and to Solomon Islands authorities. Every expense is reviewed and approved.","money_breakdown":"Education | 40\nClean water & shelter | 35\nJob creation | 15\nRunning costs | 10","breakdown_note":"Illustrative split — waiting for SR&C''s real figures.","reports":"2026 Annual Report (coming 2027) | \nMonthly donor report — November 2026 (placeholder) | ","governance":"Charitable Trust registration CT 134 of 2026 (placeholder file) | \nTrust deed (placeholder file) | \nSpending approval policy (placeholder file) | "}', 'published', 'Initial content', 2, 2, now()),
 (4, '{"intro":"There are three ways to work with us. Each one starts with a short note to our team.","donors_text":"Individuals and foundations fund school fees, WASH stations, home repairs and new jobs. We will talk with you about where help is needed most and how we report back.","universities_text":"Student teams can take on real problems: water systems, business plans, data and design. We pair you with SR&C staff who know the need.","businesses_text":"Local and international businesses can supply, buy from, mentor or partner with SR&C-owned businesses and crews."}', 'published', 'Initial content', 2, 2, now()),
 (5, '{"people":"[Name TBD] | Partnerships, Honiara office | +677 715 0132 | solomonriseandcare@gmail.com\n[Name TBD] | Donor relations (US) | +677 756 6868 | solomonriseandcare@gmail.com","office":"Unit F, ACE Compound, Kukum Highway, Honiara, Solomon Islands · PO Box 739","reply_days":"5"}', 'published', 'Initial content', 2, 2, now()),
 (6, '{"intro":"In the Solomon Islands, families pay school fees. Without help, many children simply cannot attend. SR&C is an authorized provider of Church P-13 education funds.","goals":"Keep every sponsored child in school from nursery to Form 7\nGive uniforms, books and supplies to families with no income\nMentor students in school and spiritual growth\nOpen doors to higher education and vocational training"}', 'published', 'Initial content', 2, 2, now()),
 (7, '{"intro":"Local SR&C crews build WASH stations at members'' homes and repair homes for widows, the elderly and single parents. This work also creates jobs.","goals":"Safe drinking water for every family we serve\nToilets, showers and sinks to prevent disease\nHomes reinforced against cyclones\nFood support for those with no way to earn a living"}', 'published', 'Initial content', 2, 2, now()),
 (8, '{"intro":"About 9,000 young Solomon Islanders enter the job market each year, but only about 2,100 formal jobs are created. After 600+ microloans, we learned most borrowers had never held a job. Our new model: a job first, then a business.","goals":"Hire locally for every SR&C crew\nRun SR&C-owned businesses that pay their own way\nTeach the habits of holding a job before running a business"}', 'published', 'Initial content', 2, 2, now()),
 (9, '{"what_it_does":"A café and shave ice shop led by the SR&C women''s team. We are looking for a site outside the hotels, such as Pematina Plaza or the port. Rent quotes and a forecast are in progress.","stage":"Pilot (6 months) — planning","self_sustain_goal":"Cover rent, stock and wages from sales by the end of the pilot.","progress_pct":"10"}', 'published', 'Initial content', 2, 2, now()),
 (10, '{"what_it_does":"Raising chickens, pigs and crops to sell in local markets. Poultry demand is high: one supplier imports all the day-old chicks.","stage":"Pilot (6 months) — started","self_sustain_goal":"Sell enough eggs, birds and produce to pay workers and feed costs.","progress_pct":"20"}', 'published', 'Initial content', 2, 2, now());

INSERT INTO audit_log (user_id, action, entity, entity_id, detail, created_at) VALUES
 (1, 'import.create', 'import_batch', '1', '{"rows":7,"file":"SR&C program records Nov 2026.xlsx"}', CURRENT_DATE - 14),
 (1, 'entry.approve', 'field_entry', '8', '{}', CURRENT_DATE - 7),
 (1, 'entry.needs_changes', 'field_entry', '11', '{"reason":"Is 40 the number of students, or families?"}', CURRENT_DATE - 3);
