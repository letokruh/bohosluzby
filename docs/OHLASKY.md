# Ohlášky — checking Mass times against what parishes publish

Pavol, 24 Dec 2026: something general for checking Mass times, considerate of the traffic it makes, that
could also be offered to the register's keepers. Code in `ohlasky/`, no dependencies beyond Node ≥ 22.6
(and `pdftotext` for PDF bulletins).

## What Christmas 2026 taught us
| What we saw | So |
| --- | --- |
| The register's weekday Mass was held on 25 Dec in 10 of 277 checked cases, on 26 Dec in 54 of 258 | feast days need their own check, never the weekly order |
| A whole diocese's feast list can be missing from the register while its parishes did everything right | look for a broken link between systems before asking parishes one by one |
| 90 of 622 parish sites refuse automated readers; they were left alone | a refusal is an answer |
| Three parish domains had been taken over (two by gambling sites) | check who answers, not only that someone does |
| Drops that rested on "the programme doesn't mention it" were the reviewers' most common correction | silence is not evidence |

## How it works
1. **Dioceses first** (`dioceses.mjs`, `cli.mjs dioceses`). Three diocesan lists, 1,072 churches, 17 requests: Prague (one
   page), Ostrava-Opava (an index and its deaneries), Hradec Králové (one page). Not read yet: Brno (paged by day, about
   47 pages a day) and Olomouc (a PDF per deanery, read by hand for Christmas 2026). A blank in a list says nothing: it is
   never reported as "no Mass".
2. **Each parish site has a memory** (`plan.mjs`, `state.json`): which page carries the schedule, its ETag,
   when to come back. 7 days, then 14, then 28 while nothing changes; one extra visit before Easter,
   All Saints and Christmas.
3. **Asking politely** (`fetch.mjs`): robots.txt; one request at a time and 5 s apart per server, shared
   platforms (webnode, farnost.cz…) count as one server; "changed since?" before the page itself; at most four
   pages per site and run; a refusal or bot check means 90 days of rest; an opt-out list. No workarounds, ever.
4. **Reading by rule** (`text.mjs`, `match.mjs`, `parse.mjs`): dates, weekdays inside a bulletin's week, tables with
   churches or dates in columns, village and patron names in their Czech cases, every church within 30 km so a
   neighbour's Mass stays the neighbour's. What it can't read it leaves out. No AI, so no cost per page.
5. **Comparing** (`compare.mjs`): `potvrzeno`, `jinak`, `navic`, `neni`, `nevime`.

## The rule
**The machine may confirm. A disagreement is a question for a person.** Nothing in `ohlasky/` writes to the app's data.
An answer goes into `data/corrections.json` with its source and a second reader, as before.

## How good is it
Measured without new traffic, on pages read for the Christmas pass.

| Test (24 Dec 2026) | Sites | Church-days answered | Times right |
| --- | --- | --- | --- |
| Pages it was tuned on, tables intact, against all confirmed data for 24–26 Dec | 285 | 46% | 92% |
| Other sites, from saved text that had lost its tables (a hard case) | 201 | 5% | 70% |
| First real runs, about 115 unseen sites: 193 agreements with our data; the 141 questions checked by a second reader | 115 | – | 75 questions right, 19 partly, 47 wrong |

So a confirmation is worth having and a question is worth a look; neither is worth an automatic correction. The usual
misreadings: a concert, carols or an open church without the word nearby, a weekday order or a "today's services" box
printed under a feast, a Mass in a care home or a second church in the same town.

What the first run was for: it made us look at churches that showed nothing at all. 181 with a weekly Sunday Mass had no
Christmas time in the app; the night's search had only covered churches with a doubtful weekday Mass. It also showed a bug
of our own: the comparison skipped times written as a span ("16:00 - 17:00"), so Praha-Nebušice looked empty and was not.
Some of the 75 "right" questions were such cases: the page was read correctly and the app already had the time.

The first run of the diocesan lists (24 Dec 2026) agreed with our data on 3,154 church-days. Its questions for 24–26 Dec led to
two Christmas Eve Masses we had missed (Bolatice 24:00, Stará Bělá 22:00). In one case the parish's page and our data were
right and the list was not. So here too, a question goes to the parish's page before anything changes.

## Traffic
909 parish sites. First week: about 150 sites a day, a robots.txt and one to four pages each. After that mostly
one "changed since?" per site every one to four weeks. In the sample 79 of 298 sites answer that question properly
(ETag or Last-Modified); the others send the page again, 55 kB in the middle case.

## Privacy
Bulletins name the people Masses are offered for, living and dead. `state.json` keeps no page text, and findings and
reports carry only times and the link.

## Run
```bash
node --experimental-strip-types ohlasky/cli.mjs plan              # what today would ask; no requests
OHLASKY_UA='…' node --experimental-strip-types ohlasky/cli.mjs run --max 20
node --experimental-strip-types ohlasky/cli.mjs dioceses          # the diocesan lists, about 2 minutes
node --experimental-strip-types ohlasky/cli.mjs report            # docs/ohlasky-nalezy.md (not committed)
```
Not scheduled yet. Before it is: Pavol picks the name and contact the reader introduces itself with (`OHLASKY_UA`),
and findings stay out of the public repository until a diocese has seen its own.
