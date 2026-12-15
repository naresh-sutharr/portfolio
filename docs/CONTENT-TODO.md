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

## Missing content

- [ ] **Architecture for each case study**, needed for the exploded view and System annotations: layers (Interface, API, Data, Infra), main routes, data models, auth and deployment target. It must come from the real code. Options: make the ShreeTulsi and Wedding repos public, or send a short list per project.
- [ ] **Certificates.** `assets/certificates/` is empty. Add the six hackathon certificates (Adobe, Odoo × Parul, SIH 2026 internal, HackIndia Spark-12, HackIndia Spark 6, Environment Hackathon 2026) and any course certificates, then fill `file` in `data/certificates.json`. The gallery stays in its empty state until then.
- [ ] **HackIndia source.** Poster, certificate or profile screenshot. The current link is `lnkd.in/dytWGwn6`. The ranks are shown as "at the time of the achievement", so the date of the snapshot is needed.
- [ ] **Hackathon dates.** Only Environment Hackathon 2026 has one (2026-06-05). The other five dates are unknown and are not rendered.
- [ ] **Hackathon results.** All six are currently "Participant". The Traveloop project card has a "FINALIST" badge: which hackathon was that, and is it confirmed? Until it's confirmed, the badge is removed in CUTAWAY.
- [ ] **Stack evidence.** The stack map will only list technologies evidenced in a project (tech lists in `data/*.json`, public repo `package.json`). Private repos need a tech list from Naresh.
- [ ] **Location.** The site says both "Rajasthan & Vadodara". The hero clock will read "Vadodara, IN · IST", as on the current hero.
- [ ] **NSCoderX screenshot.** Blocked by DNS (see decision 2).
