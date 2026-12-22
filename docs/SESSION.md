# Session summary — Kam na mši

One page, rewritten (not appended) at every hand-back and before the context runs out.
Start every package by reading AGENTS.md, docs/ROADMAP.md, this file and the latest hand-back
in docs/review/. The rule is in AGENTS.md › Working with the orchestrator. Last rewrite: 22 Dec 2026.

## What the product is now
- Web: bohosluzby.dravec.org, deployed from main. Data reaches the apps over the air (#114).
  New domain: Pavol to buy **kamnamsi.cz** (free on 24 Nov); then move, with the old host
  redirecting forever (installed apps fetch data from it).
- iOS: **1.6 is live** (READY_FOR_SALE on 28 Nov). **1.7** (#130, 29 Nov) brings the stained glass
  and the arch mark to the app, with What's new 1.7.0 and the product page header + search results
  images. Pavol picked "1" on 29 Nov: **1.7 build 98 submitted for review 29 Nov 19:08 UTC**, with
  both images placed on 1.7 (read back ACTIVE) so they are reviewed with it (a live version refuses
  unapproved assets: 409, 28 Nov). Manual release: Pavol releases after approval.
- Seasonal pills are data (`views.json`): roráty 28 Nov – 20 Dec, Vánoce 21–26 Dec (one at a time).
- Android: the release path is ready; the steps are Pavol's (docs/ANDROID-RELEASE.md, use 1.6.0).

## Open threads
- **Roráty pass done** (22–28 Nov): 46 notice records, every one independently reviewed
  (#111, #119, #128 and the final batch). Hand-back: docs/review/2026-11-28.json. Held sites wait for a
  notice that names the church. 1 Dec: re-check sv. Vít.
- **Christmas pass 14–23 Dec** (docs/VANOCE-PASS.md). Day 1 (14 Dec): 191 sites read, 248 records /
  345 rows in 101 churches, 19 towns, every record reviewed (243 pass, 5 fixed, 3 held). Hand-back:
  docs/review/2026-12-14-vanoce.json. Day 2 (20 Dec): the 62 not-yet sites re-read, 88 records /
  121 rows in 34 churches (83 pass, 5 fixed, 3 held); docs/review/2026-12-20-vanoce.json. 28 still
  not published, 5 unreachable (connection reset). Day 3 (22 Dec): 41 records / 64 rows in
  17 churches; docs/review/2026-12-22-vanoce.json. 20 sites still unpublished; the pass ends here. A notice now
  names a Mass the registry already dates (corrections.mjs). 31 Dec / 1 Jan is not in the pass.
- **Repo moved** to letokruh/bohosluzby (14 Dec). Push works since 15 Dec (Claude GitHub App on the org).
- **iOS train 1.7.2 is approved/closed**: the 15 Dec beta (run 49628132711) was refused; #166 bumps
  MARKETING_VERSION to 1.7.3, then Release iOS beta on main again. Build number goes to Pavol.
- **Poster** (store-assets/poster/, QR → /app/, #125): ready to print; Pavol may wait for the domain.
- **Store creative assets**: done through the submit lane (`creative.rb`: Apple's asset library +
  placements; `fastlane ios creative` alone for a later version). Branch `ios-probe` is merged in #130.
- Hub: the orchestrator ports the what's-new `from` dates (#118).

## Pavol's rules in force here
- Follow the orchestrator's packages; risky steps need his word **in this session**: store
  submissions, money, accounts, posts (AGENTS.md, 7–8 Nov; applied 24 Nov to the 1.6 submit).
- Every user-facing change merged to main goes to TestFlight; a visual change needs his OK on
  after-shots first (24 Oct, 14 Oct).
- Data passes: a 2026 source that names the church, an independent review, bot walls respected.
- 23–24 Nov: What's new names a feature only once it is in the app; real photos over drawn
  graphics; be bolder in proposals; the půlnoční is "24:00" on 24 Dec; one seasonal pill at a time.

## Last three packages
1. **Christmas pass day 1 + one-card intro** (14–15 Dec): #164 merged and live (live check at 390 px:
   /vanoce/praha/, Vánoce pill on map and list with the clock at 21 Dec). #165: the first-run guide is
   one card ("Než začnete", 3 points, "Ukáže se jen jednou", one button "Ukázat mše"), Pavol's ask
   15 Dec (too much clicking, read like the app). TestFlight pending on #166.
2. **Roráty days 2 and 3** (26, 28 Nov): 22 more records, live check at 390 px, hand-back.
3. **1.6 to review + signature** (24–25 Nov): the tour and submit lanes (#122), the Vánoce pill (#123),
   stained glass and arch mark (#124), the poster (#125), the static page-view fix (#126).

## Next
- When Apple approves 1.7: Pavol releases it. (1 Dec re-check done: sv. Vít and sv. Mořic in, Bystrc blocked.) Domain move once he buys it.
- TestFlight 1.7.3 with the Christmas data and the one-card intro; tell Pavol the build number.
- ~20–22 Dec: re-read the 62 not-yet sites (docs/VANOCE-PASS.md). 14–23 Dec: the Christmas pass.
