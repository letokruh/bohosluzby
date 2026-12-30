# Changelog — Kam na mši

The web app deploys continuously from `main` (bohosluzby.dravec.org). Store versions
(iOS, Android) are cut from it; `VERSION` holds the current store version. Newest first.
Format: what a user notices first, then what an agent needs to know.

## Unreleased (web: live · iOS/Android: next store build)
- **iPhone with Location Services off gets the right advice:** iOS words it "Location services are not enabled.", which the app read as
  a slow fix. Plugin rejections are now read by their code (OS-PLUG-GLOC-00NN). Agents: geolocation outcomes (denied, deadline, timeout,
  unavailable) are `key_action` `geo_fail` with `reason`, no longer `error` `geo_<reason>`; only an unknown plugin fault is an `error`.
  Every deadline/timeout visitor in the 28 days to 30 Dec had a list or the town picker on screen.
- **New Year times read from the parishes' own notices** (28 Dec): 496 church-days at 354 churches for 31 Dec and 1 Jan, each read
  twice. Sites whose robots.txt refuses Claude by name were left out.
- **New Year goes by the feast times too:** on 31 Dec and 1 Jan a church's announced times replace its usual weekday Masses, and where
  nothing is known for 1 Jan its Sunday times show with a "?". Measured on churches settled by a diocese or parish: usual weekday Masses
  held 25 % on 31 Dec and 15 % on 1 Jan, Sunday times 81 % on 1 Jan. Plus the Olomouc deanery lists for 27 Dec and 31 Dec.
- **The Vánoce filter shows Christmas Eve Masses from 13:30, not 15:00:** about 40 children's Masses at 13:30–14:30 were hidden.
- **Midnight Masses are listed on Christmas Eve, where people look for them:** the register had about 30 of them as "25 December, 00:00",
  so they were missing from the 24th and headed the list of the 25th. `oneMidnight` in data/corrections.mjs files every one as 24:00.
- **Two Christmas Eve Masses we had missed:** Bolatice 24:00 (the parish lists it under the 25th as "0:00") and Stará Bělá 22:00, found by
  comparing with the Ostrava-Opava diocese's list. Also the Greek-Catholic liturgy in Opava (25 and 26 Dec 11:00) and Opatov 27 Dec 11:30.
- **Christmas times checked against the Olomouc archdiocese's 22 deanery lists:** 19 corrections, among them tonight's Babice 19:30 and
  Kudlovice 21:30 (they were swapped) and Tvarožná Lhota 24:00.
- **iOS 1.7.4 brings the "+1" to the map with a seasonal filter on:** 1.7.3 shows only a church's first Mass there (KCMT: 16:00, no
  sign of 24:00). A separate "půlnoční" button was up briefly on 24 Dec and removed: it is the same thing as Vánoce (Pavol).
- **Churches that showed no Christmas time at all:** 181 with a Sunday Mass were looked up one by one, together with the
  questions the new checking tool raised (docs/OHLASKY.md, separate PR). Each record re-read by a second reader. Vápenná's midnight Mass carries a
  warning: the diocese says 22:00, the deanery 24:00.
- **Christmas times searched for once more:** 717 more church-days from parish sites, posters, municipal pages and
  krestanskevanoce.cz, each re-read by a second reader. 73% of churches now have confirmed Christmas times.
- **The whole Ostrava-Opava diocese has its Christmas times:** 1,266 church-days in 340 churches, 24 Dec – 1 Jan, from the
  diocese's own "Vánoční bohoslužby 2026" (95% identical to the parish notices we could compare).
- **25 and 26 Dec where nobody could confirm the time:** the church's Sunday times show instead of its weekday Mass,
  in red as "pravděpodobně jako v neděli, čas ověřte ve farnosti" (notices: Sunday times held 82% / 68%, weekday ones 4% / 21%).
  Data only, so installed apps show it too; the "?" on the map and in the church's top line needs a build.
- **Ostrava cathedral and Ostrava-Kunčičky have their Christmas times** (notices from Pavol, 24 Dec); Kunčičky and
  Praha sv. Tomáš also 31 Dec and 1 Jan; Fortna (Praha sv. Benedikt) 1 Jan and its own website link.
- **Taken-over parish addresses are unlinked:** the registry's links for Český Brod, České Meziříčí and
  Litultovice now lead to casinos or an unrelated magazine (13 churches).
- **Christmas times checked church by church:** 1740 notice records for 838 churches, read from 366 parish
  sites and each re-read by a second reader. Of 535 weekly Masses on 25–26 Dec with nothing announced,
  64 are held and 471 are not; those are replaced or removed. With the
  registry refreshed the same evening, 65% of churches have dated Christmas times (29% before). Still unconfirmed: docs/review/2026-12-23-one-by-one.json.
- **Summer-only Masses no longer show in winter** when the note words it loosely ("2. a 4. sobota v měsíci
  v letním období", "letní čas, nepravidelně"). The apps need a build for this one.
- **Christmas days list only Masses that are held:** a regular weekly Mass is no longer shown on
  24 (from 15:00), 25 or 26 Dec when the parish's Christmas times say otherwise, nor on Christmas Eve
  where nothing is announced (Petrovice 18:00, Strahov 18:00). Data only, so installed apps get it too.
- **The Vánoce view shows every Christmas Mass:** it knew them only by words like "půlnoční", so about
  2,000 dated services were missing (Petrovice 24 Dec 16:30; whole dioceses that write just "Vánoce").
  Fixed in `views.json`, so installed apps get it over the air.
- **Map, Vánoce view:** a church with more Christmas Masses that day says so ("čt 16:00⁺¹"), a tap opens
  on the Mass the label shows, and regular weekly times the view leaves out are dimmed. Needs a build.
- **Missing Christmas Masses in Praha and central Bohemia:** 56 times in 31 churches, among them the
  půlnoční at sv. Ignác, sv. Jakub, sv. Tomáš, sv. Jiljí and sv. Duch, from the archdiocese's export
  and parish pages (docs/review/2026-12-23-praha-gap.json).
- **The Christmas pages lead with the words people search for:** "Půlnoční mše Praha — Vánoce 2026";
  the 30 town pages link to them in December.
- **Christmas pass, day 4:** 11 notice records (17 rows, 5 churches) from the sites that had
  not published by 22 Dec: Praha-Střešovice (půlnoční 23:59), sv. Jindřich (Czech, Slovak, Hungarian)
  and Litoměřice. The Vánoce view lists 325 churches and 1113 services in 81 towns.
- **Christmas pass, day 3:** 41 more notice records (64 rows, 17 churches), the last
  re-read before Christmas: Brno, Praha, Opava, Ostrava, Kutná Hora, Ústí nad Labem, Uherské Hradiště
  and Štípa. The Vánoce view lists 324 churches and 1109 services in 81 towns.
- **Christmas pass, day 2:** 88 more parish notice records (121 rows, 34 churches) from the
  4th Sunday of Advent bulletins, in Praha, Brno, Olomouc, Prostějov, Opava, Liberec and 4 more
  towns; the Vánoce view now covers 81 of 185 towns. A notice that names a Mass at a time where
  the registry has both a weekly and a dated row now labels the dated one, so it shows in the
  Vánoce view (it read just "Vánoce" before).
- **The first-run guide is one card, not five:** "Než začnete — Tři věci na úvod": nearest
  Masses on top, coloured vs grey chip, check with the parish. It says it shows only once and
  closes with "Ukázat mše". The list/map and liturgical-colour cards are gone (Pavol,
  15 Dec 2026: too much clicking, and it read like the app itself).
- **Christmas pass, day 1:** 248 parish notice records (101 churches, 19 towns) for 24–26 Dec;
  the Vánoce view and `/vanoce/<town>/` pages now cover 74 of 184 towns.
- **Emauzy lists the Ukrainian Greek-Catholic liturgies:** Sunday 7:45 and 11:00 in the abbey
  church, and sv. Kosma a Damián shows Sunday 9:00 (not 8:00 and 12:00 from 2019), Thursday
  17:00 and Friday 18:00, all from opatstvi-emauzy.cz/bohosluzby/. New standing `week` field:
  the parish's whole weekly schedule in shard row form, rite and language included.
- **A corrected church says where its times come from:** "Nedělní časy podle stránek farnosti,
  ověřeno 11. 12. 2026; ostatní z rejstříku ČBK, …" on the detail and the prerendered page.
  Standing corrections mark the shard entry `f: [days, checked, source]`; when they cover the
  whole week the registry date is dropped and is no stale warning.
- **The feedback card says what happens:** "Opravu rozpisu ověříme na stránkách farnosti a
  zapracujeme do aplikace." It used to promise forwarding to the parish and the registry,
  which nothing did.
- **Stará Bělá, Krmelín and Proskovice (Ostrava) show this year's Sunday times:** 7:30 and
  9:00, 8:45, 10:00, from the parish's own weekly notices (the registry's were from 2024).
  Feedback #34. New `standing` list in `data/corrections.json`: a regular weekly schedule or a
  website from the parish's own page, applied before the dated corrections and kept across
  refreshes.
- **Emauzy has a website link** (opatstvi-emauzy.cz/bohosluzby/, also on sv. Kosma a Damián).
  Feedback #35. When the registry lists several sites for a church, the next live one now
  replaces a dead first one (`normUrls` + `linkcheck-www.mjs` `dropDead`); 26 churches had
  lost a live link that way.
- **Registry refresh works again:** the 3 Nov and 4 Dec runs died on the test that checked
  corrections dated before the run, which the transform skips on purpose. The test now checks
  what was due when the data was built.
- **Feedback sent from a church page names the church:** `[footer kostel:<id>] …`.
- **On a phone, picking a day, time, distance or language closes the filter sheet** and the
  list shows the result at once. The on/off filters (jen mše, bezbariérové, řeckokatolické)
  still combine and close with hotovo. (Pavol, 2026-12-08)
- **Search by word starts:** "c b" finds České Budějovice, "u n l" Ústí nad Labem, "sv jak"
  the sv. Jakub churches. Each typed word starts the next word of the name, with diacritics
  and dots ignored. (Pavol, 2026-12-07)
- **A shared church link no longer asks for your location.** The prompt waits until you
  go to the list. 5 of 11 real `geo_denied` visitors (28 days to 6 Dec) had just opened a
  church link.
- **Error telemetry tells faults from outcomes:** cancelling the calendar share sheet is no
  longer an `error`. `geo_deadline` is logged only when no late fix ever arrives; all 9
  native visitors who hit it in the last 28 days got their list.
- **Seasonal pills are data** (Pavol 2026-11-23, 1.6): `public/data/views.json` holds each pill in the
  day row (label, when it shows, which days, what it keeps); `src/domain/views.ts` reads it. The first
  entry is **roráty** (Pavol 2026-11-22, option B): the next 7 days' roráty, parish notices included.
  A Christmas or Easter pill is a data edit, no release. The file rides the over-the-air data.
- **Data reaches the apps again** (2026-11-23): the build stamps `version.json`'s timestamp with the
  last data commit, so corrections and photos reach the native apps without a registry refresh
  (they hadn't since 29 Oct).
- **Roráty pass** (22–28 Nov): parish notices with a source per row (`data/corrections.json`, range
  records); a notice that confirms a registry Mass adds no duplicate, and marks it (`r`) for the views.
- **Christmas and roráty pages** (Pavol 2026-11-12, option A): `/vanoce/<town>/` (24–26 Dec,
  půlnoční first) and `/advent/<town>/` (roráty) for all 181 towns with 3+ churches, plus hubs.
  A town or church with nothing published says "rozpis zatím farnost nezveřejnila" with the
  register date and where to check; no time is ever guessed. Each page is dated and sourced,
  carries a schema.org Event per service date, and has a Markdown twin (`index.md`) with more
  detail per row for assistants, linked from the page, the sitemap and `llms.txt`. On 12 Nov
  the register gives roráty in 3 towns (16 churches) and nothing dated for Christmas yet; the
  passes fill them (docs/SEASON-PAGES.md). Code: `src/domain/season.ts` (from draft #94),
  checks in `scripts/check-prerender.mjs`, journey P7 in `e2e/seo.spec.ts`.
- **Freshness ledger** (/cerstvost/, web only; Pavol 12 Nov, option C): a static page, rebuilt
  on every deploy, with what the app knows that the register doesn't say. Per diocese: entries
  the app flags as stale (the same 18-month rule as "ověřte si u farnosti"), the age spread
  of "naposledy změněno" as a bar, the median age; the sourced corrections from
  `data/corrections.json` with date, change, source host and check date; Sunday figures
  (regular Sunday Masses, share of churches with a Sunday Mass from 17:00 and a Saturday Mass
  from 16:00). Markdown twin at /cerstvost/index.md (`rel="alternate"`), Dataset JSON-LD, in
  the sitemap, linked from the home page's static block. No bulk download (deferred by Pavol).
  Pure core `src/domain/ledger.ts` (tested); `scripts/check-prerender.mjs` reads it back.
- **What's new sheet** (flywheel `docs/standards/whats-new.md`): a returning reader sees a
  short sheet once per version, with two items and a CSS animation each
  (`public/whats-new/1.5.0/`). Release text lives in `whats-new.json` / `whats-new.en.json`;
  bump `version` in both and rewrite the items with the next user-facing release.
  `returning` = `bohosluzby:introSeen`; never in a frame or over `?intro=1`.
- **Privacy link in the footer** ("Soukromí" / "Privacy" → /privacy/): Google Play wants the
  policy reachable inside the app. The policy now names the iOS and Android apps and lists
  the anonymous in-app events (including a town picked by hand, never coordinates).
- **Android release path** (4 Nov, `docs/ANDROID-RELEASE.md`): the Release Android workflow
  uploads the signed AAB to the Play internal track with fastlane supply (draft fallback
  while the app is unpublished), pushes the listing from `store-assets/android/metadata/`
  on demand, and checks 16 KB alignment; `scripts/play-listing.mjs` keeps the listing in
  Play's limits in `npm test`; `scripts/android-keystore.sh` sets the secrets without
  printing any value and takes `--play-json` for the service-account key.
- **Map groups show a time, not just a count** (Pavol 2026-11-01: "I search for 16h masses,
  and those multi church numbers look the same whether there is or is not a mass satisfying
  my filters"). A group of nearby churches is the time chip of its best church (today
  before another day, a Mass before other services, nearest to "kolem", else earliest),
  drawn as a stack with a round badge counting churches; the "⁺N" superscript stays "more
  Masses in this church". Gold / grey / faded dot as the legend says, gold drawn on top.
  From zoom 15 only near-overlaps stack; at zoom 18 a group lists its churches. The
  legend's "jiný den · skrýt" hides the grey chips and the faded dots (sticky 12 h, "zrušit
  vše" resets; only on hned). The popover names today's services the choice leaves out
  ("Dnes ještě: 21:00 (mimo zvolený čas)", only on hned). Logic: `src/domain/mapGroup.ts`.
- **Dušičky second data pass** (1 Nov, #79–#81, data only): 37 sourced corrections for 2 Nov
  in `data/corrections.json` (now 106), each with source URL, date and verbatim quote;
  per-church results in `docs/review/2026-11-01-dusicky-check.json`.
- **Title feast from the parish where the name is ambiguous** (Pavol 2026-10-30): plain
  "sv. Jakuba", two-title churches and Navštívení P. M. stay silent unless the parish's own
  website or bulletin names the feast. 32 of 150 such churches are now confirmed, each with
  its source URL and a verbatim quote in `data/patron-sources.json`. `patronOfChurch` in
  `src/domain/patron.ts` adds them to the church page and the detail; the other 118 still
  show nothing.
- **/dusicky/ hub: map, towns by diocese, Najdi obec** (Pavol 2026-10-30: "Add a map to this
  page? List of towns in alphabetical order is strange ux."). A map of Czechia with a dot
  per town page, each a link; drawn at build time as inline SVG from the town centroids and
  the Natural Earth border (`data/geo/cz-border.json`), no tiles, no third-party script.
  Below it the towns are grouped by the eight dioceses (read from the registry id prefix,
  `src/domain/diocese.ts`), a "Najdi obec" field filters as you type (diacritics ignored, the
  map dims the rest), and "Podle mé polohy" sorts by distance after a tap; the position
  stays in the page. Without JavaScript the grouped list stands alone. Web only (static page).
- **The time is the mass** (Pavol 2026-10-29, M1 + M3): tap a time — in the list, the church
  ordo, the 1.–2. 11. block — and its verbs unfold under the row: připomenout · do kalendáře
  · pozvat, small line icon + word; tap again, they fold away (a faded ▾ marks it). The
  church page's header carries the same line for the mass you came from the list for (or
  the next one). trasa/web stay with the church; "navigace" is now "trasa", as in the list.
- **připomenout on the web**: a one-off calendar event for the next occurrence, with an
  alert 30 min before (`buildICS(…, { once, alarmMin })`); the app keeps its notification.
- **Photo hero in the season's colour** (B2): greyscale photo with the liturgical colour
  multiplied over it, so white type always reads. A photo that fails to load falls back to
  the plain paper header.
- **Photo credit, one line** (A1): author · licence · Wikimedia Commons. 14 photos had only
  the author's free-text note as "credit" and no name (13 by Aktron, 1 by Miha Peče) —
  fixed in photos.json and in the matcher (`artistName`).
- **1 and 2 November in the app** (D-b, D2), the week before through 2 Nov: a "1.–2. 11."
  pill first in the filter row (season colour; also in the day sheet) lists both days in
  one ordo under "NEDĚLE 1. 11. · SLAVNOST VŠECH SVATÝCH" / "PONDĚLÍ 2. 11. · VZPOMÍNKA NA
  VŠECHNY VĚRNÉ ZEMŘELÉ" (`?den=svatky`; the map shows the first of the two); and a block on
  each church detail with that church's services on both days. `src/domain/feastWeek.ts`.
- **Dušičky 2026 data check**: 395 churches in the 30 largest towns (Praha, Brno, Ostrava,
  Plzeň, Olomouc in full) checked against the parishes' own 2026 announcements — 121
  confirmed, 65 wrong, 209 unverifiable (`docs/review/2026-10-29-dusicky-check.json`).
  64 fixed through `data/corrections.json`: every change has its source URL and quote;
  missing Masses are added as dated one-offs, cancelled ones get "kromě D. M. YYYY" on the
  weekly row. `data/corrections.mjs` applies them (extract.mjs re-applies at every refresh);
  `data/corrections.test.mjs` fails if one doesn't land in the committed shards.
- notes: a full-date exclusion ("kromě 2. 11. 2026") excludes that one day, even when the
  rest of the note is unreadable.
- Native analytics guard: `scripts/check-analytics.mjs` now also runs on the native bundles —
  `android/app/src/main/assets/public` after `cap sync` in release-android.yml, and
  `ios/App/App/public` in the Fastfile's `sync_web` (CI and local), plus an early secrets
  check in release-ios.yml. A store build without the Supabase config fails instead of
  shipping an app that sends no events.
- **pozvat** on every service row (`docs/SIGNATURE.md` mechanic C): opens your messenger with
  "Půjdeš se mnou na mši svatou? V neděli 1. 11. v 9:00, kostel … (město)." and the church
  link (`utm_source=pozvani`). The date is the next one the service really runs (its note
  respected). Fires `key_action: invite`.
- **Titulární svátek (pouť)** on the church detail and the static church page (mechanic B):
  the church's title read from its name, with its day. Only titles with one unambiguous
  date; "sv. Jakuba" alone or a bare "Panny Marie" get nothing.
- `docs/SIGNATURE.md` (lineage: Schematismus, Ordo, rubrics, CIC 1218, growth by attraction)
  and `docs/research/competition-2026-10.md`.
- **Všech svatých a Dušičky pages**: `/dusicky/` (dates, the indulgence for the dead, how
  exact the times are) and `/dusicky/<city>/` for the 30 city pages — every service the
  registry gives for 1 and 2 November, by time, church linked, one-offs and old entries
  marked. Static HTML, no app on top (the app has no such route); the service worker lets
  them through. Each `/kostel/<id>/` page lists the two days in the month before and
  carries them as schema.org `Event`s. Sitemap `lastmod` for church pages is now the
  registry's own date (build date only while the feast section is on the page).
  `scripts/check-prerender.mjs` reads the new pages back. IndexNow key file added.
- **seznam · mapa moved to a bottom bar**, in thumb reach, in both views. It fills the old
  blank strip under the map and owns the bottom safe area. (Pavol 1A, 2026-10-25)
- **"7:30⁺²" on map chips**: the number of further services that day that the same filters
  let through. (Pavol 2A, 2026-10-25)
- **Photos nightly**: `refresh-photos.yml` matches one grid cell per night, so the whole
  country is covered in about 3 weeks.
- **Church photos for the Brno area**: photos for 218 more churches (grid cell 49-16, 38%
  of it), 341 in total. Central Brno has 12 of 22. The matcher now rejects photos with
  the right patron but the wrong subject (a view *from* the tower, the rectory) and
  anything that isn't a jpg. `--recheck` re-applies the rules offline and `--ids` re-matches
  single churches. The other cells (Olomouc/Ostrava, Bohemia) aren't matched yet.
- **Fixed: monthly services shown every week.** A bare "1. neděle", "2. a 4. sobota" or
  "první pátek" (without "v měsíci") wasn't parsed, so a first-Sunday chapel showed as
  "dnes" on every Sunday. 8 services affected. (Pavol, 2026-10-25)
- **Fixed: filtered-out groups "disappear" on zoom.** With a filter on, a group of churches
  with no match drew as a grey count circle and then split into tiny dots. It now draws as
  the same faded dot from the start.
- **iOS: swipe back from a church page**: the native edge swipe with the slide animation
  (`allowsBackForwardNavigationGestures`, `MainViewController` in `AppDelegate.swift`).
- **Map popover shows the church's whole day**: one row per service (time, type, language
  if not Czech), with the shown one bold. Services excluded by your filters stay listed,
  faded. More than four rows ends in "+N další ›". (friends' feedback, 2026-10-21)
- **Back from a church lands where you left the map**, with its popover open again. A new
  location (GPS fix, another city) still recentres. `src/lib/mapMemory.ts`, in memory
  only. (friends' feedback, 2026-10-21)
- **Fixed: the iOS home-indicator swipe panned the map.** In map mode the map now stops at
  the bottom safe area, so the app-switch gesture starts on paper.
- **Moje kostely**: ☆ on a church saves it on the device. Starred churches show their next
  mass above the nearby list, at any distance. No notifications. (#37)
- **No location needed**: the six towns with the most churches are one tap away. (#37)
- **Holy days, quietly**: one line on the eve or the day of a weekday solemnity, with
  tomorrow's masses one tap away. (#37)
- **Fixed: blank app on iOS 15–16.3.** A regex lookbehind made the bundle unparseable on
  WebKit < 16.4 (the deployment target is 15.0). Guarded by `src/compat.test.ts` and a CI
  bundle scan. (#36)
- **Fixed: shared links.** Native Share sent `capacitor://localhost/…`; shares and `.ics`
  now use the public URL. (#36)
- **Fixed: slow GPS.** A fix arriving after the 10 s deadline is no longer thrown away.
  Native failures get phone wording instead of browser advice. (#36)
- **Fixed: Advent/Lent notes.** "pouze/jen v adventu", "během adventu", "v době adventní"
  and their Lent forms were not parsed, so Advent-only masses showed every week. (#39)
- **Web: 4,000 church pages** (`/kostel/<id>/`, previously HTTP 404 to crawlers), with
  Church JSON-LD and in the sitemap; **parish embed** (`embed.js`, `docs/EMBED.md`). (#36, #39)
- Telemetry: bots excluded; page_view carries route, referrer host, utm, language and
  platform; `list_ready` and `geo_late` events. No new identifiers. (#36, #37)
- Ops:
  - CI gives each ref its own concurrency lane, so a PR can no longer cancel a deploy.
  - Play phone screenshots added.
  - iOS releases can run on GitHub's hosted Macs (`release-ios.yml`).
  (#38, #40)

## 1.2 — 2026-08-23 (iOS)
- Name "Kam na mši". Church photos (Wikimedia Commons), confession times at selected
  Prague churches, a smoother map, and a church detail with a large photo hero. Intro
  guide. Witness chips built but gated off.

## 1.1 — 2026-08-08 (iOS)
- Map chips no longer drift or flash on pan. Dead parish links are dropped from the data.
  The map leads the store listing. The feedback copy says corrections reach the registry.

## 1.0 — 2026-07-27 (iOS, READY_FOR_SALE) · web soft-launch 2026-07-03
- Nearest masses by location; city pages; day and time filters; language, rite and
  barrier-free filters; church detail with the weekly schedule; .ics export; reminders;
  offline data with monthly over-the-air refresh; English UI; stale-schedule warnings.
  Retro: `docs/RETRO-v1.0.md`.
