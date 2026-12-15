# CUTAWAY: Content TODO (needs Naresh)

Anything listed here is **not rendered** until it is supplied. Nothing gets placeholder text.

## Decisions (blocking)

1. **"Founded by Naresh Suthar" vs. groww-it.com.** The Groww-IT About page lists three founders. The site will say "Founder, Groww-IT" as instructed (never "co-founder"). The proposed mono line "Founded by Naresh Suthar" implies sole founder, so confirm that line, or the site keeps only "Founder, Groww-IT". Proposed fix on groww-it.com: make the About page match whichever wording is correct.
2. **NSCoderX ownership.** The CUTAWAY brief lists nscoder.site under "Sites" and says it belongs to Naresh. An earlier instruction said "Do not claim that I own NSCoderX", and the repo describes it as "Template-based website work (NSCoderX is not my platform)". Which is correct? Until confirmed, NSCoderX stays as template-based work. nscoder.site also failed DNS lookup, so no screenshot exists.
3. **Which projects get full case studies?** The candidates are already on the site.

| Project | Live | Repo | Screenshot | Owner |
|---|---|---|---|---|
| Groww-IT | groww-it.com ✓ | — | ✓ | Naresh (Founder) |
| JobGold | job-golddd.vercel.app ✓ | naresh-sutharr/JobGolddd ✓ | ✓ | Naresh |
| Tulsi Interior | shreetulsi.netlify.app ✓ | naresh-sutharr/ShreeTulsi **404** | ✓ | Naresh |
| Wedding Studio | naresh-wedding-web-studio.vercel.app ✓ | naresh-sutharr/NareshWeddingWebStudio **404** | ✓ | Naresh |
| PeoplePay360 | none | — | none | Team (Odoo hackathon) |
| LEVO | none | aryanf192811-eng/LEVO | none | Team or teammate repo |
| B-Cart | none | aryanf192811-eng/B-cart | none | Team or teammate repo |
| Traveloop | none | aryanf192811-eng/Pizza-Traveloop | none | Team or teammate repo |
| NSCoderX | DNS fails | — | none | see decision 2 |

   Proposal: full case studies for Groww-IT, JobGold, Tulsi and Wedding, because they have real screenshots. Compact text entries for the rest, labelled as team projects where that applies.

4. **Hero line.** "I build complete software products, from interface to infrastructure." Approve or edit.
5. **Lens annotation zones.** The three labels (FOUNDER · GROWW-IT, CSE · PARUL UNIVERSITY, FULL-STACK DEVELOPER) will be placed on the jacket and the frame edge of `about-three-thumb.jpg`, never on the face. Confirm the positions after the first build.

## Featured projects (added 2026-12-15)

**Aaraksha** is rendered as the flagship panel from the brief's facts only: one line, four feature tiles, stack by layer, "4 portals", and the private-source chip. It has no device stage, portal switcher, signal-lost toggle or case-study page, because no screenshots exist yet.
- [ ] Screenshots of Guardian Portal, Rescuer App and Local Tourism Providers (desktop, plus phone where the portal is mobile).
- [ ] Name and screenshot of the **fourth portal**. The panel currently shows "+1".
- [ ] How Aaraksha relates to the "SIH 2026 Internal Hackathon" timeline entry. Nothing links them yet.
- [ ] Confirm the layer assignment (Interface / API and realtime / Data / Integrations). The ML layer is left out until you send details of the trained risk model.
- [ ] The steps of the offline alert flow, for the signal-lost animation. Until then, no mechanism (SMS or other) is named.
- [ ] When judging ends: whether the repository can be linked.

**J.J. Interiors & Modutech** is a full case study at /work/jj-interiors/ with real captures (1440, 820, 390). It was verified on the live site on 2026-12-15:
- The footer credit reads "Designed & Developed by Naresh Suthar". Owner: Mukesh Suthar.
- React (React root), Tailwind CSS (`--tw-` variables), installable web app (`manifest.json` + `sw.js`), consultation enquiry form, WhatsApp/call/map links, Google Translate switcher, HomeAndConstructionBusiness JSON-LD.
- [ ] **Permission:** confirm the client is happy to be showcased. Gallery images from the site are *not* used until this is confirmed.
- [ ] Stack beyond what the page proves (the bundle naming suggests Vite, but it isn't confirmed so it isn't listed), hosting, launch year, and whether the repo is public.

## Missing content

- [ ] **Architecture for each case study**, needed for the exploded view and System annotations: layers (Interface, API, Data, Infra), main routes, data models, auth and deployment target. It must come from the real code. Options: make the ShreeTulsi and Wedding repos public, or send a short list per project.
- [ ] **Certificates.** `assets/certificates/` is empty. Add the six hackathon certificates (Adobe, Odoo × Parul, SIH 2026 internal, HackIndia Spark-12, HackIndia Spark 6, Environment Hackathon 2026) and any course certificates, then fill `file` in `data/certificates.json`. The gallery stays in its empty state until then.
- [x] **HackIndia source.** Profile link is now https://hackindia.org/profile/naresh_suthar (2026-12-15: page shows "#6 HackIndia rank", 3,640 XP, Level 7 Contributor). Open: the profile does not show the "#1 Parul University" rank; keep a screenshot or poster as its source.
- [ ] **Hackathon dates.** Only Environment Hackathon 2026 has one (2026-06-05). The other five dates are unknown and are not rendered.
- [ ] **Hackathon results.** All six are currently "Participant". The Traveloop project card has a "FINALIST" badge: which hackathon was that, and is it confirmed? Until it's confirmed, the badge is removed in CUTAWAY.
- [ ] **Stack evidence.** The stack map will only list technologies evidenced in a project (tech lists in `data/*.json`, public repo `package.json`). Private repos need a tech list from Naresh.
- [ ] **Location.** The site says both "Rajasthan & Vadodara". The hero clock will read "Vadodara, IN · IST", as on the current hero.
- [ ] **NSCoderX screenshot.** Blocked by DNS (see decision 2).
