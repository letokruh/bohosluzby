# Session summary — Kam na mši

One page, rewritten (not appended) at every hand-back and before the context runs out.
Start every package by reading AGENTS.md, docs/ROADMAP.md, this file and the latest hand-back
in docs/review/. The rule is in AGENTS.md › Working with the orchestrator. Last rewrite: 24 Dec 2026.

## What the product is now
- Web: bohosluzby.dravec.org, deployed from main. Data reaches the apps over the air (#114).
  New domain: Pavol to buy **kamnamsi.cz** (free on 24 Nov); then move, with the old host
  redirecting forever (installed apps fetch data from it).
- iOS: **1.7.3 is live** (stained glass, arch mark, one-card intro, Christmas data).
- Seasonal pills are data (`views.json`): roráty 28 Nov – 20 Dec, Vánoce 21–26 Dec (one at a time).
- Android: the release path is ready; the steps are Pavol's (docs/ANDROID-RELEASE.md, use 1.6.0).

## Open threads
- **Roráty pass done** (22–28 Nov): 46 notice records, every one independently reviewed
  (#111, #119, #128 and the final batch). Hand-back: docs/review/2026-11-28.json. Held sites wait for a
  notice that names the church. 1 Dec: re-check sv. Vít.
- **Christmas data** (docs/VANOCE-PASS.md): days 1–4 done, then on 23 Dec Pavol found gaps. Fixed that
  night: Praha compared with the archdiocese export (#170), the Vánoce filter (#171), weekly Masses that
  Christmas times replace (#172), a registry refresh, and a church-by-church read of 366 parish sites
  (docs/review/2026-12-23-one-by-one.json). Weekly Masses nobody could confirm are
  searched for again (24 Dec); where nothing is found the Sunday times show as an estimate (`sundayEstimates`).
- **31 Dec / 1 Jan**: the same problem (weekly times listed, nothing announced) is not covered yet.
- **Next app build** (TestFlight): map +N and popup in seasonal views (#171), summer-only notes.
- **Repo moved** to letokruh/bohosluzby (14 Dec). Push works since 15 Dec (Claude GitHub App on the org).
- **iOS 1.7.3 build 104** is live (automatic release). The next build needs a new version number.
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
- 23 Dec: list Masses that take place, don't list those that don't; test for what is missing
  (AGENTS.md › Test).
- 24 Dec (kaizen): no message to Pavol for GitHub's routine notices (preview built, checks passed); unsubscribe
  from a pull request once its checks are green. Only write when something changed or needs him.

## Last three packages
1. **Christmas data, one by one** (23–24 Dec): above.
2. **Vánoce filter, replaced weekly Masses, Praha gap** (23 Dec): #170, #171, #172, all live.
3. **Christmas pass + one-card intro** (14–22 Dec): #164, #165, #167, #168.

## Next
- 31 Dec / 1 Jan (registry refresh runs 30 Dec).
- TestFlight build with the two app fixes. Domain move once he buys kamnamsi.cz.
