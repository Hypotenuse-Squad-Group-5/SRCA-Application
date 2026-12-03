// Every piece of public website text and every photo, as editable boxes in
// Admin → Content. Boxes are grouped under the same headings, in the same
// order, as they appear on the page.
//
// Each box has a DEFAULT: the wording the site shipped with. A page shows
// its published wording for a box, or the default if that box was never
// published. So the box in the editor always shows exactly what the page
// shows.
//
// Box types:
//   text      one line                      textarea  paragraphs (one per line)
//   rich      long text with headings, lists, small print and buttons (see lib/rich.js)
//   lines     a list, one item per line (some use "A | B" columns, explained in the help)
//   number    a whole number                photo     one photo from the site's photo library
//   photos    several photos from the library (a gallery)
// Text in text/textarea/lines boxes can use **bold** and [link text](/page).
const { PHOTOS, PAGE_PHOTO, PILLAR_PHOTO, PILLAR_GALLERY, BUSINESS_PHOTO, HOME_OPENING_PHOTO } = require('./photos');

const f = (key, label, type, def, help) => ({ key, label, type, default: def == null ? '' : def, help });
const text = (k, l, d, h) => f(k, l, 'text', d, h);
const area = (k, l, d, h) => f(k, l, 'textarea', d, h);
const list = (k, l, d, h) => f(k, l, 'lines', d, h);
const photo = (k, l, d, h) => f(k, l, 'photo', d, h);
const section = (title, fields, note) => ({ title, note, fields });
const LINK_HELP = 'Formatting: **bold**, [link text](/page).';
const RICH_HELP = 'Blank line = new paragraph · "## " starts a heading · lines starting "- " make a list · a paragraph that is only [a link](/page) shows as a button · "~ " at the start = small print · **bold** · [link text](/page).';

// The four "at a glance" chapters on About: [name, heading, text, figures, photo]
const GLANCE = [
  ['Geography', 'Nearly 1,000 islands', 'The Solomon Islands is an archipelago spread across the South Pacific. Many communities live far from major towns, and travel between islands can be difficult.', 'Nearly 1,000 | islands across the country', 'village-stilts'],
  ['People', 'Strong community ties', 'Families and communities are spread across many islands, villages and rural areas. Local relationships matter when connecting people with support and opportunity.', '~840,000 | people · population estimate\n~75% | living in rural areas', 'beach-group'],
  ['Everyday access', 'Distance changes what is possible', 'Limited roads, electricity and internet access can make education, health information, services and economic opportunities harder to reach, especially in remote communities.', '17% | estimated access to grid electricity\n~29% | estimated internet use', 'village-hut'],
  ['Opportunity', 'Opportunity should reach every family', 'Access to education, safe water, shelter and meaningful work can help families build greater stability and self-reliance. These are the areas SR&C focuses on alongside local communities.', '61% | of people lived below the US$3.65-a-day poverty line, according to a national household survey', 'women-meeting'],
];

// ------------------------------------------------------------------ pages
const PAGES = {
  // Shared pieces that appear on many pages.
  site: { label: 'Whole site: footer and “Who we help”', url: '/', sections: [
    section('Footer', [
      text('tagline', 'Tagline under the logo', 'Rising Together, Caring Forever.'),
      text('footer_pitch', 'Get involved: sentence', 'Interested in supporting families and communities in the Solomon Islands?'),
      text('footer_btn', 'Get involved: button', 'Explore ways to help'),
    ], 'The legal status line comes from About; the office and first contact person come from Contact.'),
    section('“Who we help” (shown before people give)', [
      text('who_line', 'One-line version (home opening, Our Work, inquiry form)', 'Most of our help goes to members of The Church of Jesus Christ of Latter-day Saints and their families. [Who we help](/about#who-we-help)', LINK_HELP),
      text('who_note', 'Short box (Get Involved, inquiry form for donors)', '**Before you give:** most of SR&C\'s help goes to members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands and their families, and to others when local Church leaders ask us to. [Who we help](/about#who-we-help)', LINK_HELP),
      text('who_title', 'Full version (About): heading', 'Who we help'),
      area('who_full', 'Full version (About): text', 'SR&C is a small charity, so we keep our focus narrow. Most of the help we give goes to **members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands and their families**: school fees, safe water and homes, and local jobs. When local Church leaders ask us to, we also help others in the wider community.\nLocal Church leaders, Relief Society sisters and ministering visits tell us which families need help most. You don\'t need to be a Church member to give. We just want you to know where your gift goes before you do.', 'One paragraph per line. ' + LINK_HELP),
    ], 'Change this wording only with SR&C\'s approval: it tells donors where their gift goes.'),
  ] },

  home: { label: 'Home page', url: '/', sections: [
    section('Opening (first screen)', [
      photo('opening_photo', 'Photo inside the “o”, then full screen', HOME_OPENING_PHOTO, 'Its focus point is where the “o” starts: the photo glides from there to fill the screen as visitors scroll.'),
      text('hero_title', 'Page title (read aloud by screen readers; the picture shows “Rising Together, Caring Forever”)'),
      text('intro_kicker', 'Small line above the introduction', 'Solomon Islands · Registered charitable trust'),
      text('intro_title', 'Introduction heading', 'A local team, helping their own neighbours'),
      area('hero_text', 'Introduction'),
      text('intro_btn1', 'Yellow button', 'Get involved'),
      text('intro_btn2', 'Second button', 'See our work'),
    ]),
    section('Our mission', [
      text('mission_eyebrow', 'Small label', 'Our mission'),
      area('mission', 'Mission statement', 'Uplift families in the Solomon Islands by bridging the gap between need and opportunity, with dignity, faith and self-reliance.'),
    ]),
    section('Our impact', [
      text('impact_title', 'Heading', 'Our impact'),
      area('impact_text', 'Text', 'Starting figures come from SR&C program data shared in November 2026. New field reports update these totals after office approval.'),
      text('impact_empty', 'Shown before any field report is approved', 'Starting figures from SR&C program data, November 2026. New field reports appear after admin approval.'),
      text('impact_btn', 'Button', 'See it on the map'),
      text('latest_title', '“Latest from the field” heading', 'Latest from the field'),
    ], 'The numbers come from approved field reports, not from here.'),
    section('Three ways we help', [
      text('ways_title', 'Heading', 'Three ways we help families rise'),
    ], 'Each tile shows a pillar\'s name, summary and card photo (edit the photo on that pillar\'s Content page).'),
    section('Where we work', [
      text('map_title', 'Heading', 'Where we work'),
      area('map_text', 'Text', 'From Honiara to Auki, Kirakira and Gizo. Every pin is a project or business our field staff report on.'),
      text('map_link', 'Link', 'Open the impact map'),
    ]),
  ] },

  about: { label: 'About (Our story)', url: '/about', sections: [
    section('Top of the page', [
      text('hero_title', 'Page title', 'About Solomon Rise & Care'),
      area('hero_lead', 'Line under the title', 'To uplift families in the Solomon Islands by bridging the gap between need and opportunity, empowering lives of dignity, faith and self-reliance.'),
      photo('hero_photo', 'Photo behind the title', PAGE_PHOTO.about),
    ]),
    section('Our founders', [
      photo('founders_photo', 'Photo', 'founders-village'),
      text('founders_eyebrow', 'Small label', 'Where it started'),
      text('founders_title', 'Heading', 'Our founders'),
      area('founders', 'Text'),
    ]),
    section('Our values', [
      text('values_title', 'Heading', 'Our values'),
      list('values', 'Values', 'Faith in action | Gospel-centred service\nCompassion | We listen and act with respect\nIntegrity | Honesty and accountability\nSelf-reliance | Families sustain their own progress\nFamily-centred | Strong families, strong communities', 'One per line: Value | short description. Each gets an icon that matches its name (faith, compassion, integrity, self-reliance, family).'),
    ]),
    section('Our story (main column)', [
      text('history_title', '“Our history” heading', 'Our history'),
      area('history', 'Our history'),
      text('mission_title', 'Heading', 'Our mission in action'),
      area('mission_text', 'Text', 'SR&C works to bridge the gap between need and opportunity. Its three focus areas are education, clean water and shelter, and job creation. The aim is not only to respond to immediate needs, but to help families build dignity, faith and self-reliance.'),
      text('serve_title', 'Heading', 'Who we serve'),
      area('serve_text', 'Text', 'SR&C primarily serves members of The Church of Jesus Christ of Latter-day Saints in the Solomon Islands. The organization may also assist others in the community when Church leaders direct.'),
      text('identify_title', 'Heading', 'How families are identified'),
      area('identify_text', 'Text', 'Local Church leaders, Relief Society sisters and ministering visits help identify families who may be most in need. This local approach helps the team understand circumstances and connect support with families.'),
      text('operate_title', 'Heading', 'How the organization operates'),
      area('operate_text', 'Text', 'SR&C is run by a local team based in Honiara. Orchard Charities has been its primary funder to date, while the organization works to broaden its donor base and develop revenue over time.'),
    ], '“Who we help” at the top of this column is shared with other pages: edit it under “Whole site”.'),
    section('Current partners and legal status', [
      text('partners_title', 'Heading', 'Current partners'),
      list('partners', 'Partners', '', 'One partner per line. Each gets an icon (church, university, charity or business, matched from the name).'),
      text('legal_title', 'Heading', 'Legal status'),
      text('legal_status', 'Legal status (also shown in the footer)'),
    ]),
    section('The Solomon Islands at a glance', [
      text('glance_eyebrow', 'Small label', 'A country of islands and communities'),
      text('glance_title', 'Heading', 'The Solomon Islands at a glance'),
      area('glance_text', 'Text', 'Explore a few facts about the country, its communities and the challenges that shape daily life.'),
      text('glance_hint', 'Hint', 'Use the arrows or choose a chapter to explore'),
      ...[1, 2, 3, 4].flatMap(n => {
        const d = GLANCE[n - 1];
        return [
          text(`slide${n}_label`, `Chapter ${n}: name`, d[0]),
          text(`slide${n}_title`, `Chapter ${n}: heading`, d[1]),
          area(`slide${n}_text`, `Chapter ${n}: text`, d[2]),
          list(`slide${n}_stats`, `Chapter ${n}: figures`, d[3], 'One per line: figure | what it means.'),
          photo(`slide${n}_photo`, `Chapter ${n}: photo`, d[4]),
        ];
      }),
      area('glance_source', 'Sources note', 'National context figures draw on sources including the World Bank, UNDP, IMF, ITU and UN DESA. They come from different source years and definitions and are not SR&C results. The poverty estimate is based on a national household survey.'),
    ]),
    section('Board and leadership', [
      text('leadership_title', 'Heading', 'Board and leadership'),
      area('leadership', 'Introduction', 'SR&C’s day-to-day work is supported by a local team based in Honiara. The team works alongside local Church leaders, Relief Society sisters and community members to identify families who may need support and connect them with the organization’s programs.\n\nDetails about SR&C’s board and formal leadership structure are still being confirmed with the organization. Names, titles and biographies will be added after SR&C has reviewed and approved the information. The team photograph below shows members of the SR&C team in Honiara; it is not intended to represent a confirmed list of board members.'),
      text('leadership_profiles_note', 'Profile cards heading', 'The people who guide SR&C’s work.'),
      ...[
        ['Corey Lindley', 'Co-founder and board chair', 'Corey spent his career growing global businesses, including as CFO of Nu Skin Enterprises and CFO and CEO of doTERRA International. With Janis, he founded SR&C after an 18-month mission in the Solomon Islands, and their family continues to fund its work.'],
        ['Janis Lindley', 'Co-founder and board member', 'Janis has founded and supported several charities, including Bridle Up Hope in Mapleton, Utah. She co-founded SR&C with Corey to help Solomon Islands families build lives of dignity and self-reliance.'],
        ['Grace Tanavalu', 'Country manager, Honiara', 'Grace leads SR&C’s Honiara office and local staff, coordinating field officers, school-fee support and building crews on Guadalcanal, Malaita and Makira.'],
      ].flatMap(([name, role, bio], i) => [
        text(`profile${i + 1}_name`, `Person ${i + 1}: name`, name),
        text(`profile${i + 1}_role`, `Person ${i + 1}: role`, role),
        area(`profile${i + 1}_bio`, `Person ${i + 1}: short biography`, bio),
      ]),
      photo('team_photo', 'Wide team photo', 'office-team'),
      text('team_caption', 'Photo caption', 'Members of the SR&C team in Honiara. Individual names and roles are being confirmed.'),
    ]),
  ] },

  'our-work': { label: 'Our Work (overview, and headings on every pillar page)', url: '/our-work', sections: [
    section('Top of the page', [
      text('hero_title', 'Page title', 'Our Work'),
      area('hero_lead', 'Line under the title', 'Three pillars, one goal: families who can stand on their own.'),
      photo('hero_photo', 'Photo behind the title', PAGE_PHOTO['our-work']),
    ], 'Each pillar row shows the pillar\'s name, summary and top photo (edit the photo on that pillar\'s Content page).'),
    section('Box at the bottom', [
      text('cta_title', 'Heading', 'Choose the work you want to support'),
      area('cta_text', 'Text', 'Tell us which pillar matters to you. A real person at SR&C will reply.'),
      text('cta_btn', 'Button', 'Talk to us about giving'),
    ]),
    section('Headings on every pillar page', [
      text('goals_title', 'Goals heading', 'Our goals'),
      text('areas_title', 'Program areas heading', 'Program areas'),
      text('results_title', 'Results box heading', 'Results so far'),
      text('support_btn', 'Results box button', 'Support this work'),
      text('projects_title', 'Projects heading', 'Projects'),
      text('gallery_title', 'Photos heading', 'From the field'),
      text('more_title', 'Other pillars heading', 'More of our work'),
    ]),
  ] },

  'our-businesses': { label: 'Our Businesses (overview, and headings on business pages)', url: '/our-businesses', sections: [
    section('Top of the page', [
      text('hero_title', 'Page title', 'Our Businesses'),
      area('hero_lead', 'Line under the title', 'SR&C is exploring businesses it owns and operates to create local jobs, build work experience and, over time, generate revenue that can support its mission.'),
      photo('hero_photo', 'Photo behind the title', PAGE_PHOTO['our-businesses']),
    ]),
    section('A job first, then a business', [
      text('model_a', 'Heading, first part', 'A job first,'),
      text('model_b', 'Heading, second part (highlighted)', 'then a business.'),
      area('model_text', 'Text', 'SR&C\'s experience with more than 600 historical microloans showed that most businesses started with those loans did not succeed, and many borrowers had never held a job. The newer approach is to create employment through SR&C-run businesses so people can gain experience and skills first.'),
      text('model_note', 'Small print', 'The 600+ figure is historical program context, not a count of successful businesses.'),
      area('pilot_note', 'Small print under each business', 'These ventures are being explored as six-month pilots. Location planning, rent estimates and financial forecasting were still underway at the time of the latest program update.'),
    ], 'Each business\'s own text and photo are on its own Content page.'),
    section('Possible future pilot', [
      text('future_eyebrow', 'Small label', 'Possible future pilot · Not yet confirmed'),
      text('future_title', 'Heading', 'World Vision HER Project'),
      area('future_text', 'Text', 'A possible future partnership in Makira Province could support women in making and selling reusable sanitary pads, alongside menstrual health education for girls.'),
      text('future_note', 'Small print', 'This is a proposed opportunity, not a confirmed or operating SR&C business.'),
    ], 'Clear the heading to hide this box.'),
    section('Box at the bottom', [
      text('cta_title', 'Heading', 'Supply, buy from or mentor one of our businesses'),
      area('cta_text', 'Text', 'Local and overseas businesses can help our teams learn the trade and reach customers.'),
      text('cta_btn', 'Button', 'Talk to us'),
    ]),
    section('Headings on every business page', [
      text('why_title', 'Why heading', 'Why this business'),
      text('sustain_title', 'Paying its own way heading', 'What “paying its own way” means here'),
      text('latest_title', 'Field reports heading', 'Latest from the field'),
      text('help_title', 'Side box heading', 'How a partner can help'),
      text('help_btn', 'Side box button', 'Talk to us about this business'),
      text('others_title', 'Other businesses heading', 'Our other businesses'),
    ]),
  ] },

  'impact-map': { label: 'Impact Map', url: '/impact-map', sections: [
    section('Top of the page', [
      text('eyebrow', 'Small label', 'Our work across the islands'),
      text('hero_title', 'Page title', 'Impact Map'),
      area('hero_lead', 'Line under the title', 'Explore the projects and local businesses helping families rise. Every update comes from a field report reviewed and approved by our team.'),
    ]),
    section('Map', [
      text('panel_eyebrow', 'Map small label', 'Explore the islands'),
      text('panel_title', 'Map heading', 'Where impact is happening'),
      text('detail_eyebrow', 'Side box small label', 'A closer look'),
      text('detail_title', 'Side box heading', 'Stories from the field'),
      area('detail_text', 'Side box text', 'Select a marker on the map or a project below to see photos and the latest approved update from that community.'),
    ]),
    section('List of places', [
      text('list_eyebrow', 'Small label', 'Across the Solomon Islands'),
      text('list_title', 'Heading', 'Projects & local businesses'),
      text('list_hint', 'Hint', 'Choose an area\'s heading to show only its places on the map. Choose it again to see every area.'),
    ], 'The list is grouped under each pillar\'s name. Those names work as the map\'s filters.'),
  ] },

  accountability: { label: 'Accountability', url: '/accountability', sections: [
    section('Top of the page', [
      text('hero_title', 'Page title', 'Accountability'),
      area('hero_lead', 'Line under the title', 'Clear information about our work, the figures we share and the documents still being prepared.'),
      photo('hero_photo', 'Photo behind the title', PAGE_PHOTO.accountability),
    ]),
    section('How our work is supported', [
      text('funding_eyebrow', 'Small label', 'Funding & priorities'),
      text('funding_title', 'Heading', 'How our work is supported'),
      area('funding_text', 'Text', 'SR&C\'s work is organized around three program areas. Orchard Charities has been its primary funder to date, while the organization works to expand its donor base and develop revenue over time.'),
      list('funding_areas', 'Program areas', 'Education | School fees, education funds, uniforms, books, supplies and mentoring.\nClean water & shelter | WASH stations, home repairs, cyclone reinforcement and food support.\nJob creation | Local employment and SR&C-owned business pilots.', 'One per line: Area | what it covers.'),
    ]),
    section('What we can publish today', [
      text('fin_eyebrow', 'Small label', 'Financial transparency'),
      text('fin_title', 'Heading', 'What we can publish today'),
      area('fin_text', 'Text', 'We do not currently have approved financial statements or verified spending allocations to publish.\nFinancial reports and supporting documents will be added when provided and cleared for public release. We will not estimate or invent percentages.'),
      text('currency_title', 'Side box heading', 'Currency in the Solomon Islands'),
      area('currency_text', 'Side box text', 'Work in the Solomon Islands is paid for in Solomon Islands dollars (SBD).'),
    ], 'The exchange rate in the side box updates by itself.'),
    section('Starting figures at a glance', [
      text('results_eyebrow', 'Small label', 'Program results'),
      text('results_title', 'Heading', 'Starting figures at a glance'),
      area('results_text', 'Text', 'Historical starting figures reported by SR&C in November 2026. These are program figures, not audited financial statements.'),
      list('facts', 'Figures', '977 | children and youth in school this year | Education\n105 | WASH stations built | Clean water\n450+ | people served by WASH stations | Clean water\n65 | widows and single mothers receiving food support | Food support\n110 | local employees | Job creation\n600+ | microloans issued through an earlier program | Earlier program approach', 'One per line: figure | what it counts | area.'),
      text('microloan_summary', 'Fold-out note: title', 'Important context about the microloan figure'),
      area('microloan_text', 'Fold-out note: text', 'The 600+ figure counts loans issued, not businesses that remained open or succeeded. Most businesses started through this earlier approach did not succeed. SR&C has since shifted toward helping people gain employment before starting a business.'),
    ]),
    section('Results that continue to update', [
      text('ongoing_eyebrow', 'Small label', 'Ongoing reporting'),
      text('ongoing_title', 'Heading', 'Results that continue to update'),
      area('ongoing_text', 'Text', 'New field reports are included only after office review and approval. Pending reports are not counted in public results.'),
    ], 'The results themselves come from approved field reports.'),
    section('Reports & governance', [
      text('docs_eyebrow', 'Small label', 'Public documents'),
      text('docs_title', 'Heading', 'Reports & governance'),
      area('docs_text', 'Text', 'We plan to make key reports and governance information available here as approved digital documents are provided.'),
      text('reports_title', 'First list heading', 'Annual reports'),
      list('doc_reports', 'Annual reports', 'Annual report 2025 | Available on request | /contact?type=funder&from=/accountability\nProgram and impact report, Nov 2026 | Available on request | /contact?type=funder&from=/accountability', 'One per line: Title | note | link to the file (optional). With a link, the title becomes a download link.'),
      text('governance_title', 'Second list heading', 'Governance documents'),
      list('doc_governance', 'Governance documents', 'Constitution / governing document | Available on request | /contact?type=funder&from=/accountability\nBoard and leadership | Names and roles | /about#lead-h\nRegistration: CT 134 of 2026, Charitable Trust Act | Available on request | /contact?type=funder&from=/accountability', 'One per line: Title | note | link to the file (optional).'),
      text('docs_contact', 'Line at the end', 'Have a question? [Contact our team](/contact?type=funder&from=/accountability).', LINK_HELP),
    ]),
  ] },

  'get-involved': { label: 'Get Involved', url: '/get-involved', sections: [
    section('Top of the page', [
      text('hero_title', 'Page title', 'Get Involved'),
      area('intro', 'Line under the title'),
      photo('hero_photo', 'Photo behind the title', PAGE_PHOTO['get-involved']),
    ], 'The “Before you give” box under the title is shared: edit it under “Whole site”.'),
    section('Donors & funders', [
      photo('donors_photo', 'Photo', 'tank-family'),
      text('donors_title', 'Heading', 'Donors & funders'),
      area('donors_text', 'Text'),
      list('donors_points', 'Checklist', 'Choose a pillar or where help is needed most\nReceive updates as approved results become available\nConnect with a named person at SR&C'),
      text('donors_btn1', 'Yellow button', 'I\'m an individual donor'),
      text('donors_btn2', 'Second button', 'I represent a foundation'),
      text('account_summary', 'Fold-out: title', 'Interested in a future donor account?'),
      area('account_text', 'Fold-out: text', 'In the future, donors may be able to create an optional account after making a donation. It could help them keep a personal record of past contributions for tax-time reference and receive updates about the impact of their support.'),
      area('account_note', 'Fold-out: small print', 'Donor accounts and donation processing are not available on this website yet. This is a planned feature, not a current sign-in option or tax receipt service.'),
    ]),
    section('Universities', [
      photo('uni_photo', 'Photo', 'students'),
      text('uni_title', 'Heading', 'Universities'),
      area('universities_text', 'Text'),
      list('uni_points', 'Checklist', 'Real problems with real users\nPaired with SR&C staff\nDesigned for affordable phones and limited connectivity'),
      text('uni_btn', 'Button', 'Propose a project'),
    ]),
    section('Businesses & partners', [
      photo('biz_photo', 'Photo', 'women-meeting'),
      text('biz_title', 'Heading', 'Businesses & partners'),
      area('businesses_text', 'Text'),
      list('biz_points', 'Checklist', 'Supply or buy from [SR&C businesses](/our-businesses)\nMentor new workers\nShare skills or in-kind support', LINK_HELP),
      text('biz_btn', 'Button', 'Start a conversation'),
    ]),
    section('The “Anyone, Anywhere” challenge', [
      text('challenge_eyebrow', 'Small label', 'University and student opportunity'),
      text('challenge_title', 'Heading', 'The “Anyone, Anywhere” challenge'),
      area('challenge_text', 'Text', 'Develop a social-impact startup or small-business idea that helps Solomon Islanders learn, earn or grow where they are. Technology is welcome but not required. If a solution uses technology, it should work on an affordable phone with unreliable data and power.'),
      text('proposal_title', 'List heading', 'What a proposal should explain'),
      list('proposal_points', 'List', '**The person:** Who exactly would benefit?\n**The problem:** What holds that person back today?\n**The solution:** What would you build or start, and why would it work locally?\n**Sustainability and jobs:** How could it pay its way and provide employment?\n**SR&C\'s role:** How could the organization help launch or support it?', LINK_HELP),
      text('eval_title', 'Side box heading', 'How ideas are evaluated'),
      list('eval_points', 'Side box list', 'Real impact on a real person\nFit with local conditions, including connectivity, cost, power and language\nSustainability and job creation\nFeasibility for SR&C or Orchard Charities to support'),
      area('eval_note', 'Side box small print', 'This is a concept for university and student collaboration, not a currently open competition. Contact SR&C to discuss a possible project.'),
      text('eval_btn', 'Side box button', 'Discuss a university project'),
    ]),
    section('Open problems for university teams', [
      text('problems_eyebrow', 'Small label', 'Open problems'),
      text('problems_title', 'Heading', 'Problems we’d like help with'),
      area('problems_text', 'Text', 'Real needs from our work in the Solomon Islands. Student teams can pick one and propose a project; we’ll reply with next steps. Funding and mentoring are discussed case by case.'),
      list('problems', 'Problems', 'Offline sales log for the café pilot | Job creation | Honiara | A simple way for the women’s team to record daily sales on a cheap phone with no signal, and see weekly totals.\nWater-filter upkeep guide in Pijin | Clean water & shelter | Makira | A picture-first guide families can follow to clean and maintain their WASH stations, tested with real households.\nSchool-fee impact tracker | Education | Guadalcanal | A way to follow students supported with school fees over several years without collecting more personal data than needed.\nPoultry feed cost model | Job creation | Guadalcanal Plains | Compare local and imported feed for the farming pilot and find the cheapest mix that keeps birds healthy.',
        'One problem per line: Title | Pillar | Place | What is needed. Each gets an “Apply as a team” button that opens the contact form with the problem filled in. Leave empty to hide this section.'),
      text('problems_btn', 'Button on each problem', 'Apply as a team'),
    ]),
    section('Last line', [
      text('volunteer_line', 'Line at the end', 'Want to volunteer or mentor? [Tell us](/contact?type=volunteer&from=/get-involved).', LINK_HELP),
    ]),
  ] },

  contact: { label: 'Contact us', url: '/contact', sections: [
    section('Top of the page', [
      text('hero_title', 'Page title', 'Contact us'),
      area('hero_lead', 'Line under the title', 'Send us a message below and a real person at SR&C will reply. Prefer to talk? Call, text, WhatsApp or email us.'),
    ]),
    section('Send us a message', [
      text('quick_label', 'Phones only: strip above the form', 'Prefer to talk?'),
      text('quick_more', 'Phones only: link in that strip', 'All phone and email options'),
      text('form_title', 'Form heading', 'Send us a message'),
      list('steps', 'What happens next (3 steps)', 'You send it. | It goes straight to our team, not a mailing list.\nA real person reads it | and it gets one named owner at SR&C.\nThey reply within {days} business days | by email or phone.', 'One per line: bold start | the rest. {days} becomes the number of reply days below.'),
      area('no_payment', 'Note under the steps', 'There\'s no payment or donation on this site. Talking first means we can point your help where it\'s needed most.'),
    ], 'The form\'s questions are part of the form itself and are not edited here.'),
    section('Talk to a person', [
      photo('contact_photo', 'Photo (desktop only)', 'field-officers'),
      text('people_title', 'Heading', 'Talk to a person'),
      list('people', 'Contact people', '', 'One per line: Name | Role | Phone | Email. Leave the name out (start the line with |) until you know who it is: the site then shows the role. The first person with a phone also appears in the footer.'),
      text('office', 'Office address'),
      text('timezone', 'Time zone', 'Solomon Islands time (UTC+11). That is 18 hours ahead of U.S. Mountain Standard Time and 17 hours ahead during Mountain Daylight Time.'),
      f('reply_days', 'We reply within (business days)', 'number', 5),
      text('replies', 'Replies line', 'Within {days} business days, from a named person.', '{days} becomes the number above.'),
      text('remove_line', 'Line at the end', 'About a photo or story of you or your child? [Ask us to remove it](/privacy/remove?from=/contact).', LINK_HELP),
    ]),
    section('After sending (thank-you page)', [
      text('thanks_title', 'Heading', 'Thank you — we got your message'),
      text('thanks_lead', 'Main line', 'We\'ll reply within **{days} business days**, usually sooner.', '{days} becomes the reply days. ({owner} still works and becomes "We" — the page never names a staff member.)'),
      area('thanks_text', 'Text', 'We\'ve sent a copy to your email. Nothing else is needed from you right now.'),
    ]),
  ] },

  privacy: { label: 'Privacy policy', url: '/privacy', sections: [
    section('Page', [
      text('hero_title', 'Page title', 'Privacy policy'),
      f('body', 'The policy', 'rich', [
        '## What we collect',
        'When you send our contact form, we collect the information you provide, such as your name, email address, optional phone number, organization and role, location, areas of interest, type of support, and message. We use this information to respond to your inquiry and keep a record of the conversation. Newsletter sign-up is optional.',
        'When authorized staff record project activity, the application may store project and location details, dates, activity metrics, notes, and optional photos or stories. Staff account information is recorded with each entry so SR&C can review and follow up on submissions.',
        '## How we use information',
        'We use inquiry information to respond to people and coordinate potential support. We use project records to manage activities, review reported results, and prepare internal reports and draft updates. We aim to collect only information needed for these purposes.',
        '## Automated assistance',
        'SR&C uses automated assistance to help staff categorize inquiries, flag possible spam, suggest who should respond, prepare draft replies, and create donor updates. When configured to use Google Gemini, the application sends inquiry messages, selected interests and support types, organization, and university program to Google. Messages may contain personal information.',
        'Inquiry categorization uses details from the inquiry to make suggestions. Draft replies use inquiry details to prepare text for a staff member to review. Donor-update drafts use approved field-entry information, such as project names, dates, and reported metrics. The donor-update feature does not include consent names or photos. Each reported figure in the draft is linked to its source entry so staff can check it.',
        'Automated suggestions and drafts are not final decisions. Staff are responsible for reviewing and editing them. Replies are not sent automatically, and donor updates are not published or emailed automatically.',
        'For donor updates, project and program-area names may be sent to Google Gemini to draft an introduction. Figures and source references are assembled by the application. Field-entry stories, consent records, and photos are not sent to Gemini.',
        '## Cookies',
        'We use a cookie to remember whether you turned on low-data mode, and a sign-in cookie for SR&C staff. The application does not use advertising or tracking cookies.',
        '## Photos and stories',
        'Before a photo or story identifying a person is published, SR&C records the appropriate permission, including permission from a parent or guardian where required for a child. People can ask SR&C to remove a photo or story from the website using the request form below.',
        '[Ask us to remove a photo or story](/privacy/remove)',
        '## Sharing and security',
        'We do not sell personal information. Access to staff and project records is restricted through staff accounts and application permissions. Information may be processed by the hosting and database services used to operate the application.',
        '## Your choices and privacy requests',
        'You can contact SR&C to ask a question about the information you have provided or to request access, correction, or deletion. Please use the [contact form](/contact) and describe your request. A request may need to be verified before SR&C acts on it.',
      ].join('\n\n'), RICH_HELP),
    ]),
  ] },

  accessibility: { label: 'Accessibility statement', url: '/accessibility', sections: [
    section('Page', [
      text('hero_title', 'Page title', 'Accessibility statement'),
      area('hero_lead', 'Line under the title', 'We want everyone to be able to learn about our work and use this website.'),
      f('body', 'The statement', 'rich', [
        '## Our commitment',
        'Solomon Rise & Care Association aims to make this website usable by as many people as possible, including people who use assistive technology or need alternative ways to navigate and read content.',
        '## What we are working toward',
        '- Clear page structure, headings, labels and navigation.\n- Readable text, sufficient color contrast and layouts that adapt to smaller screens.\n- Keyboard access for interactive controls and visible focus indicators.\n- Text alternatives for meaningful images and reduced-motion support where practical.\n- Low-data options for visitors with limited or unreliable internet access.',
        '## Known limitations',
        'Some maps, images, documents or third-party features may not be fully accessible in every situation. The interactive map also has a project list so visitors can explore locations without using the map controls.',
        '## Tell us about an accessibility barrier',
        'If something is difficult to use, please [report the issue](/report-issue) and tell us which page or feature you were using. We welcome suggestions and will review them as we improve the site.',
        '~ This statement describes our current intentions and features; it is not a claim of formal accessibility certification or full conformance with a specific standard.',
      ].join('\n\n'), RICH_HELP),
    ]),
  ] },

  'report-issue': { label: 'Report an issue', url: '/report-issue', sections: [
    section('Page', [
      text('hero_title', 'Page title', 'Report an issue'),
      area('hero_lead', 'Line under the title', 'Help us keep this website useful, safe and reliable.'),
      f('body', 'The page', 'rich', [
        '## What can you report?',
        '- A broken link, page, form or map feature.\n- Incorrect or outdated website content.\n- An accessibility barrier or display problem.\n- A possible security or privacy concern.',
        '## How to tell us',
        'Use our contact form and choose “Other” for the inquiry type. Include the page address, what you expected to happen, what happened instead, and the device or browser if it is relevant.',
        '[Go to the contact form](/contact?type=other)',
        '## Reporting a possible security issue',
        'Please report suspected vulnerabilities privately through the contact form rather than posting them publicly or sharing them on social media. Do not include passwords, verification codes, private records, personal information about other people, or instructions that would expose someone else\'s data. A short description of the affected page and the behavior you noticed is enough to start.',
        'Do not attempt to access, change, download or delete information that does not belong to you. We cannot promise a particular response time, but the team can review the report and follow up if contact details are provided.',
      ].join('\n\n'), RICH_HELP),
    ]),
  ] },

  'privacy-remove': { label: 'Remove a photo or story (request form)', url: '/privacy/remove', sections: [
    section('Form page', [
      text('hero_title', 'Page title', 'Ask us to remove a photo or story'),
      area('hero_lead', 'Line under the title', 'If a photo or story on our site shows you or your child and you\'d like it taken down, tell us here. You don\'t need to give a reason.'),
      text('talk_line', 'Line under the form', 'Prefer to talk? Call the Honiara office: [+677 715 0132](tel:+6777150132).', LINK_HELP),
    ], 'The form\'s questions are part of the form itself and are not edited here.'),
    section('After sending (thank-you page)', [
      text('thanks_title', 'Heading', 'Thank you — we got your request'),
      text('thanks_lead', 'Main line', 'Our team will look for it and contact you within **{days} business days**.', '{days} becomes the promised number of days.'),
      area('thanks_text', 'Text', 'Once we find it, we take it off the website. You don\'t need to do anything else.'),
    ]),
  ] },
};

// ------------------------------------------------------------- pillar pages
const PILLAR_DETAIL = {
  education: {
    detail_title: 'Helping children stay in school',
    detail_text: 'In the Solomon Islands, families pay school fees. Without help, some children cannot attend. SR&C\'s education support is described as reaching from nursery through Form 7, the local equivalent of K–12.',
    points: 'School fees | Support to help children attend school, from nursery through Form 7.\nChurch education funds | SR&C is an authorized provider of Church P-13 education funds.\nEssentials | Uniforms, books and school supplies for families with no income.\nMentoring | Encouragement for academic progress and spiritual growth.',
    detail_note: 'Program descriptions and the 977-student figure are attributed to SR&C program data shared in November 2026.',
  },
  'water-shelter': {
    detail_title: 'Practical support for safer, healthier homes',
    points: 'Clean water and sanitation | WASH stations at members\' homes include a water tank, toilet, shower and sink. SR&C program records report 105 stations built, serving more than 450 people with safe water and sanitation.\nSafe homes | Local crews repair and rebuild homes for widows, older people and single parents, and reinforce homes against cyclones and other disasters.\nFood support | Food assistance reaches widows and single mothers who have no way to earn a living and no family to help. SR&C program records report 65 recipients.',
    detail_note: 'These historical figures are attributed to SR&C program data from November 2026. Local SR&C crews carry out construction, connecting this work to local employment.',
    ba_title: 'One home, before and after',
    ba_before: '**Before.** Bent, rusted sheets that let the rain in.',
    ba_after: '**After.** Rebuilt by a local crew, raised off the ground and dry.',
  },
  jobs: {
    detail_title: 'Why a job first?',
    detail_text: 'The World Bank\'s Solomon Islands Economic Update (June 2026) estimates that about 9,000 young Solomon Islanders enter the job market each year, while about 2,100 formal jobs are created. These are national context estimates, not SR&C placement figures.',
    facts_title: 'The employment gap',
    facts: 'Young people entering the job market each year | ~9,000\nFormal jobs created each year | ~2,100',
    facts_note: 'Approximate national estimates from the World Bank\'s Solomon Islands Economic Update, June 2026. These are not SR&C employment figures.',
    more_title: 'What SR&C learned from microloans',
    more_text: 'SR&C\'s earlier microloan program provided loans to members who had completed the Church\'s Starting and Growing a Business class. Most businesses started through the program did not succeed. Many borrowers had never held a job, and business funds were sometimes needed for family expenses.',
    model_line: 'SR&C\'s evolving approach: | a job first, then a business.',
    more_after: 'The organization is focusing on local employment and businesses it owns, where people can gain work experience before taking on the risks of running a business.',
    detail_note: 'The 600+ microloan figure is historical program context, not a count of successful businesses.',
  },
};
function pillarSections(slug) {
  const d = PILLAR_DETAIL[slug] || {};
  return [
    section('Top of the page', [
      area('intro', 'Line under the title'),
      photo('hero_photo', 'Photo at the top (also used on Our Work)', PAGE_PHOTO[slug] || PILLAR_PHOTO[slug]),
      photo('card_photo', 'Photo on the home page tile', PILLAR_PHOTO[slug]),
    ], 'The pillar\'s name, summary and program areas are set by SR&C\'s project list, not here.'),
    section('Our goals', [list('goals', 'Goals', '', 'One goal per line.')]),
    section('About this work', [
      text('detail_title', 'Heading', d.detail_title),
      area('detail_text', 'Text', d.detail_text),
      list('points', 'Boxes', d.points, 'One box per line: Title | text.'),
      text('facts_title', 'Figures heading', d.facts_title),
      list('facts', 'Figures', d.facts, 'One per line: what it counts | figure.'),
      area('facts_note', 'Figures small print', d.facts_note),
      text('more_title', 'Second heading', d.more_title),
      area('more_text', 'Second text', d.more_text),
      text('model_line', 'Highlighted line', d.model_line, 'Start | highlighted end.'),
      area('more_after', 'Text after the highlighted line', d.more_after),
      area('detail_note', 'Small print at the end', d.detail_note),
    ], 'Leave a box empty to hide it.'),
    section('Before and after', [
      text('ba_title', 'Heading', d.ba_title),
      photo('ba_photo_before', 'Before photo', d.ba_title ? 'repair-before' : ''),
      text('ba_before', 'Before caption', d.ba_before, LINK_HELP),
      photo('ba_photo_after', 'After photo', d.ba_title ? 'repair-after' : ''),
      text('ba_after', 'After caption', d.ba_after, LINK_HELP),
    ], 'Leave the heading empty to hide this section.'),
    section('Photos from the field', [
      f('gallery', 'Photos', 'photos', (PILLAR_GALLERY[slug] || []).join('\n'), 'Shown after any approved field photos, up to 6 in all.'),
    ]),
  ];
}

// ------------------------------------------------------------ business pages
function businessSections(id) {
  return [
    section('Top of the page', [
      text('stage', 'Stage (small label)'),
      area('what_it_does', 'What it does (line under the title)'),
      photo('photo', 'Photo', BUSINESS_PHOTO[id] || ''),
    ]),
    section('Profile', [
      area('why', 'Why this business'),
      area('self_sustain_goal', 'What “paying its own way” means here'),
      f('progress_pct', 'Progress toward paying its own way (%)', 'number', 0),
      list('how_to_help', 'Ways a partner can help', '', 'One per line.'),
    ]),
  ];
}

// Sections for one content item (page, pillar:slug, business:id, contact).
// Every photo box gets a partner "focus point" box (key_focus): the spot in
// the photo that must stay in view when a frame crops it ("x% y%"; empty =
// automatic). On the home opening photo it is also where the "o" starts.
function withFocus(sections) {
  return sections.map(s => ({ ...s, fields: s.fields.flatMap(x => (x.type === 'photo'
    ? [x, { key: x.key + '_focus', label: x.label + ': focus point', type: 'focus', default: '', photoKey: x.key }]
    : [x])) }));
}
function sectionsFor(item) {
  if (item.kind === 'pillar') return withFocus(pillarSections(item.item_key.split(':')[1]));
  if (item.kind === 'business') return withFocus(businessSections(Number(item.item_key.split(':')[1])));
  const p = PAGES[item.item_key];
  return p ? withFocus(p.sections) : [];
}
// "x% y%" with both between 0 and 100, or '' (automatic).
function cleanFocus(v) {
  const m = String(v || '').trim().match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/);
  if (!m) return '';
  const x = Math.min(100, Number(m[1])), y = Math.min(100, Number(m[2]));
  return `${Math.round(x)}% ${Math.round(y)}%`;
}
const fieldsFor = item => sectionsFor(item).flatMap(s => s.fields);
function defaultsFor(item) {
  const o = {};
  fieldsFor(item).forEach(x => { o[x.key] = x.default == null ? '' : String(x.default); });
  return o;
}
// Photo boxes only accept names from the photo library ('' = none / default).
const validPhoto = name => !name || !!PHOTOS[name];

module.exports = { PAGES, sectionsFor, fieldsFor, defaultsFor, validPhoto, cleanFocus, kindForKey: key => (key.startsWith('pillar:') ? 'pillar' : key.startsWith('business:') ? 'business' : key === 'contact' ? 'contact' : 'page') };
