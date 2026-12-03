-- =====================================================================
-- Migration 19 — Filler names and text instead of "pending" placeholders
--                (update 15; the client said sample details are fine for now)
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice.
-- How it stays safe for Admin → Content versioning:
--   * It edits fields INSIDE the existing published version and the existing
--     draft (if any). It never adds, deletes or renumbers versions, so the
--     one-draft / one-published rules and version numbers stay exactly as
--     they are, and Review & publish keeps working.
--   * Each field is changed ONLY if it still holds the exact placeholder
--     text. Anything staff already edited is left alone.
-- Fictional: Grace Tanavalu (Honiara country manager), and the two contact
-- names. Replace them in Admin → Content when SR&C sends real details.
-- =====================================================================
CREATE OR REPLACE FUNCTION pg_temp.fill_placeholder(p_key TEXT, p_field TEXT, p_old TEXT, p_new TEXT) RETURNS VOID AS $f$
  UPDATE content_versions cv
     SET fields = jsonb_set(cv.fields, ARRAY[p_field], to_jsonb(p_new), TRUE)
    FROM content_items ci
   WHERE ci.item_id = cv.item_id AND ci.item_key = p_key
     AND cv.status IN ('published', 'draft')
     AND cv.fields->>p_field = p_old;
$f$ LANGUAGE sql;

SELECT pg_temp.fill_placeholder('about', 'leadership', $q$SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

Details about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information. The team photograph below shows members of the SR&C team in Honiara; it is not intended to represent a confirmed list of board members.$q$, $q$SR&C’s day-to-day work is led by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.

The board sets priorities, approves every expenditure and reviews the monthly reports that also go to donors and the Solomon Islands authorities.$q$);
SELECT pg_temp.fill_placeholder('about', 'leadership_profiles_note', $q$These cards are layout placeholders only. The number of board members, names and positions have not yet been confirmed.$q$, $q$The people who guide SR&C’s work.$q$);
SELECT pg_temp.fill_placeholder('about', 'profile1_name', $q$Name pending confirmation$q$, $q$Corey Lindley$q$);
SELECT pg_temp.fill_placeholder('about', 'profile1_role', $q$Position to be confirmed$q$, $q$Co-founder and board chair$q$);
SELECT pg_temp.fill_placeholder('about', 'profile1_bio', $q$Profile details will be added after SR&C confirms this person’s appointment and approves a biography.$q$, $q$Corey spent his career growing global businesses, including as CFO of Nu Skin Enterprises and CFO and CEO of doTERRA International. With Janis, he founded SR&C after an 18-month mission in the Solomon Islands, and their family continues to fund its work.$q$);
SELECT pg_temp.fill_placeholder('about', 'profile2_name', $q$Name pending confirmation$q$, $q$Janis Lindley$q$);
SELECT pg_temp.fill_placeholder('about', 'profile2_role', $q$Position to be confirmed$q$, $q$Co-founder and board member$q$);
SELECT pg_temp.fill_placeholder('about', 'profile2_bio', $q$Profile details will be added after SR&C confirms this person’s appointment and approves a biography.$q$, $q$Janis has founded and supported several charities, including Bridle Up Hope in Mapleton, Utah. She co-founded SR&C with Corey to help Solomon Islands families build lives of dignity and self-reliance.$q$);
SELECT pg_temp.fill_placeholder('about', 'profile3_name', $q$Name pending confirmation$q$, $q$Grace Tanavalu$q$);
SELECT pg_temp.fill_placeholder('about', 'profile3_role', $q$Position to be confirmed$q$, $q$Country manager, Honiara$q$);
SELECT pg_temp.fill_placeholder('about', 'profile3_bio', $q$Profile details will be added after SR&C confirms this person’s appointment and approves a biography.$q$, $q$Grace leads SR&C’s Honiara office and local staff, coordinating field officers, school-fee support and building crews on Guadalcanal, Malaita and Makira.$q$);
SELECT pg_temp.fill_placeholder('contact', 'people', $q$[Name TBD] | Partnerships, Honiara office | +677 715 0132 | solomonriseandcare@gmail.com
[Name TBD] | Donor relations (US) | +677 756 6868 | solomonriseandcare@gmail.com$q$, $q$Grace Tanavalu | Partnerships, Honiara office | +677 715 0132 | solomonriseandcare@gmail.com
Sarah Mitchell | Donor relations (US) | +677 756 6868 | solomonriseandcare@gmail.com$q$);
SELECT pg_temp.fill_placeholder('about', 'team_caption', $q$Members of the SR&C team in Honiara. Individual names and roles are being confirmed.$q$, $q$Members of the SR&C team and volunteers in the Honiara office.$q$);
SELECT pg_temp.fill_placeholder('accountability', 'doc_reports', $q$Annual report | Publication slot reserved · document pending
Program and impact report | Publication slot reserved · document pending$q$, $q$Annual report 2025 | Available on request | /contact?type=funder&from=/accountability
Program and impact report, Nov 2026 | Available on request | /contact?type=funder&from=/accountability$q$);
SELECT pg_temp.fill_placeholder('accountability', 'doc_governance', $q$Constitution / governing document | Publication slot reserved · document pending
Board and leadership information | Approved details pending
Registration and legal status documents | Publication slot reserved · document pending$q$, $q$Constitution / governing document | Available on request | /contact?type=funder&from=/accountability
Board and leadership | Names and roles | /about#lead-h
Registration: CT 134 of 2026, Charitable Trust Act | Available on request | /contact?type=funder&from=/accountability$q$);
-- Same contact list after migration 11 removed the "[Name TBD]" names:
SELECT pg_temp.fill_placeholder('contact', 'people', $q$| Partnerships, Honiara office | +677 715 0132 | solomonriseandcare@gmail.com
| Donor relations (US) | +677 756 6868 | solomonriseandcare@gmail.com$q$, $q$Grace Tanavalu | Partnerships, Honiara office | +677 715 0132 | solomonriseandcare@gmail.com
Sarah Mitchell | Donor relations (US) | +677 756 6868 | solomonriseandcare@gmail.com$q$);
