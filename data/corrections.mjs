// Hand corrections on top of the registry, each with its source (data/corrections.json).
// The registry is the parishes' own word but often years old; for a feast weekend
// a parish's current announcement (ohlášky, bulletin, diocese listing) beats it.
// Per church and date a correction can
//   add:  ["HH:MM", type, note?, lang?] — a Mass the parish announces that the registry
//         lacks, written as a dated one-off (shard `x` row, shown as "mimořádná");
//   drop: ["HH:MM"] — a registry Mass the parish says doesn't take place that day.
//         The weekly row stays; its note gains "kromě D. M. YYYY", which
//         parseNote (src/domain/notes.ts) reads as that one date excluded, so the
//         list, detail, feast pages and .ics all skip it. A one-off dated that
//         day is removed instead.
// A notice that names weekdays over weeks (roráty: "po–pá v 6:30" all Advent) is one
// entry with "from"/"to"/"days" (registry digits, 1 = Monday … 7 = Sunday) and an
// optional "except" list, or with "dates": [...]. loadCorrections expands it to one
// dated entry per day, each carrying the same source, quote and checked fields.
// An add the registry already has (a weekly row that runs that day at that time) is not
// copied as a dated row: the notice confirms it ("confirmed"), and the season pages cite it.
// A confirmed add's note ("roráty") is marked on the entry as r: [[date, time, note]] for the app's
// seasonal views (public/data/views.json → match.mark).
// Applied by data/extract.mjs at transform (so a registry refresh keeps them)
// and runnable alone on the committed shards: node data/corrections.mjs
// Corrections for past dates are skipped; their source stays in the log.
//
// "standing" (same file) is for what a parish says holds every week, where the registry
// is years out of date (Stará Bělá's Sunday times, last registry update 2024; feedback
// #34, 9 Dec 2026), and for a website the registry lacks (Emauzy, feedback #35):
//   www:  the church's website (index row[7] and the shard's www contact);
//   days + set: the registry's weekly rows on those days (registry digits) are replaced
//         by `set`, ["HH:MM", type, note?, lang?]; a row that also runs on other days
//         keeps those. Applied before the dated corrections, so those still apply on top.
//   week: the parish's whole weekly schedule in shard row form [days, time, lang, greek, type, note]
//         (greek 1 = Greek-Catholic rite); replaces every weekly row but confession (Emauzy:
//         Ukrainian liturgies on Sunday, feedback 11 Dec 2026).
// Either marks the entry f: [days the parish page covers, checked, source], so the detail
// and the prerendered page say which times come from the parish (src/domain/churchPage.ts).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { parseNote } from '../src/domain/notes.ts'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// not new URL('.', import.meta.url): Vite (vitest) rewrites that pattern as an asset URL
const HERE = `${dirname(fileURLToPath(import.meta.url))}/`

export function loadStanding(file = `${HERE}corrections.json`) {
  return JSON.parse(readFileSync(file, 'utf8')).standing ?? []
}

/** Parish addresses that now belong to someone else (casinos, magazines): the registry still links them. */
export function dropTakenWww(index, shards, hosts) {
  const taken = new Set(hosts)
  const isTaken = (url) => {
    try {
      return taken.has(new URL(url).hostname.replace(/^www\./, ''))
    } catch {
      return false
    }
  }
  const out = []
  for (const row of index)
    if (isTaken(row[7])) {
      row[7] = ''
      out.push(row[0])
    }
  for (const data of Object.values(shards))
    for (const e of Object.values(data)) if (e.c?.some(([, v]) => isTaken(v))) e.c = e.c.filter(([, v]) => !isTaken(v))
  return out
}

/** Apply standing corrections to `index` (churches.json rows) and `shards` in place. */
export function applyStanding(index, shards, list) {
  const rows = new Map(index.map((r) => [r[0], r]))
  const applied = []
  const missing = []
  for (const c of list) {
    const row = rows.get(c.id)
    const entry = row && shards[row[6]]?.[c.id]
    if (!entry) {
      missing.push(`${c.id} (not in the dataset)`)
      continue
    }
    if (c.www) {
      row[7] = c.www
      entry.c = [['www', c.www], ...entry.c.filter(([type]) => type !== 'www')]
      applied.push(`${c.id} www`)
    }
    if (c.week) {
      entry.s = [...entry.s.filter((r) => CONFESSION.test(r[4])), ...c.week.map((r) => [...r])]
      mark(entry, '1234567', c)
      applied.push(`${c.id} week`)
    }
    if (c.days) {
      if (!/^[1-7]+$/.test(c.days) || !Array.isArray(c.set) || !c.set.length)
        throw new Error(`corrections: standing ${c.id}: days (digits 1–7) needs a non-empty set`)
      const day = new RegExp(`[${c.days}]`, 'g')
      entry.s = entry.s
        .map((r) => (CONFESSION.test(r[4]) ? r : [r[0].replace(day, ''), ...r.slice(1)]))
        .filter((r) => r[0])
      for (const [time, type, note = '', lang = 'česky'] of c.set) entry.s.push([c.days, time, lang, 0, type, note])
      mark(entry, c.days, c)
      applied.push(`${c.id} days ${c.days}`)
    }
  }
  return { applied, missing }
}

// two standing entries for one church: the union of their days, the later check
function mark(entry, days, c) {
  const [had = '', checked = '', source = ''] = entry.f ?? []
  const all = [...new Set(had + days)].sort().join('')
  entry.f = c.checked >= checked ? [all, c.checked, c.source] : [all, checked, source]
}

export function loadCorrections(file = `${HERE}corrections.json`) {
  return expandCorrections(JSON.parse(readFileSync(file, 'utf8')).corrections)
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

/** Range entries (from/to/days[/except], or dates) → one dated entry per day. */
export function expandCorrections(list) {
  const out = []
  for (const c of list) {
    if (c.date) {
      out.push(c)
      continue
    }
    const { from, to, days, except = [], dates, ...rest } = c
    const who = `${c.id} ${c.church ?? ''}`.trim()
    let picked
    if (dates) {
      if (!Array.isArray(dates) || !dates.every((d) => ISO.test(d))) throw new Error(`corrections: ${who}: dates must be YYYY-MM-DD`)
      picked = dates
    } else {
      if (!ISO.test(from ?? '') || !ISO.test(to ?? '') || to < from || !/^[1-7]+$/.test(days ?? ''))
        throw new Error(`corrections: ${who}: a range needs from ≤ to (YYYY-MM-DD) and days (digits 1–7)`)
      picked = []
      const end = Date.parse(`${to}T00:00:00Z`)
      for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 86_400_000) {
        const d = new Date(t)
        const iso = d.toISOString().slice(0, 10)
        if (days.includes(String(d.getUTCDay() || 7)) && !except.includes(iso)) picked.push(iso)
      }
    }
    if (!picked.length) throw new Error(`corrections: ${who}: the range matches no date`)
    for (const date of picked) out.push({ ...rest, date })
  }
  return out
}

const toMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t)
  return m ? +m[1] * 60 + +m[2] : -1
}
const CONFESSION = /zpov/i

/** "2026-11-02" → "kromě 2. 11. 2026" */
export function exceptDate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return `kromě ${d}. ${m}. ${y}`
}

/** Apply `corrections` to `shards` ({cell: {id: entry}}) in place; returns what changed. */
export function applyCorrections(shards, corrections, today = new Date().toISOString().slice(0, 10)) {
  const where = new Map()
  for (const [cell, data] of Object.entries(shards)) for (const id of Object.keys(data)) where.set(id, cell)
  const applied = []
  const missing = []
  // an `add` the registry already has (a weekly row that runs that day at that time):
  // the notice confirms it, and a dated copy would list the same Mass twice
  const confirmed = []
  for (const c of corrections) {
    if (c.date < today) continue
    const cell = where.get(c.id)
    if (!cell) {
      missing.push(`${c.id} (not in the dataset)`)
      continue
    }
    const entry = shards[cell][c.id]
    const [y, m, d] = c.date.split('-').map(Number)
    const dow = String(new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7)
    for (const time of c.drop ?? []) {
      const at = toMin(time)
      const before = entry.x?.length ?? 0
      if (entry.x) entry.x = entry.x.filter((r) => !(r[0] === c.date && toMin(r[1]) === at && !CONFESSION.test(r[4])))
      let hit = (entry.x?.length ?? 0) < before
      if (entry.x && !entry.x.length) delete entry.x
      const ex = exceptDate(c.date)
      for (const r of entry.s) {
        if (!r[0].includes(dow) || toMin(r[1]) !== at || CONFESSION.test(r[4])) continue
        hit = true
        if (r[5].includes(ex)) continue
        const note = r[5].trim().replace(/\.$/, '')
        r[5] = note ? `${note}, ${ex}` : ex
      }
      if (hit) applied.push(`${c.id} ${c.date} -${time}`)
      else missing.push(`${c.id} ${c.date} -${time} (no such row)`)
    }
    for (const [time, type, note = '', lang = 'česky'] of c.add ?? []) {
      // a dated row the registry (or an earlier run) already has at that time (checked before
      // the weekly rows: that dated row is what the app shows on the day, 20 Dec 2026): the notice's
      // Mass name goes first, the registry's note stays after it (Christmas pass, 14 Dec 2026:
      // "s koledami" alone hid the půlnoční from the Vánoce view, which finds rows by name)
      const dated = entry.x?.find((r) => r[0] === c.date && toMin(r[1]) === toMin(time) && !CONFESSION.test(r[4]))
      if (dated) {
        const had = dated[5].trim()
        if (note.trim() && !had.toLowerCase().includes(note.trim().toLowerCase())) {
          dated[5] = had ? `${note.trim()}, ${had}` : note.trim()
          applied.push(`${c.id} ${c.date} ~${time}`)
        }
        continue
      }
      const weekly = entry.s.some((r) => r[0].includes(dow) && toMin(r[1]) === toMin(time) && !CONFESSION.test(r[4]) && parseNote(r[5]).runsOn(y, m, d))
      if (weekly) {
        confirmed.push(`${c.id} ${c.date} =${time}`)
        // the notice's note for that day ("roráty") is marked for the app's seasonal views
        // (public/data/views.json, match.mark): r = [[date, time, note]]
        if (note.trim()) {
          entry.r ??= []
          if (!entry.r.some((r) => r[0] === c.date && toMin(r[1]) === toMin(time))) {
            entry.r.push([c.date, time, note.trim()])
            entry.r.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
          }
        }
        continue
      }
      const row = [c.date, time, lang, 0, type, note]
      entry.x ??= []
      entry.x.push(row)
      entry.x.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
      applied.push(`${c.id} ${c.date} +${time}`)
    }
  }
  return { applied, missing, confirmed }
}

/**
 * The registry writes the Christmas midnight Mass three ways: 24 Dec 24:00, 24 Dec 23:59 and 25 Dec 00:00. All become 24 Dec 24:00, the last Mass of Christmas Eve. As "25 Dec 00:00" 32 churches' půlnoční
 * was missing from the 24th and headed the list of the 25th (24 Dec 2026). Two rows for it become one.
 */
export function oneMidnight(shards) {
  const moved = []
  for (const data of Object.values(shards))
    for (const [id, e] of Object.entries(data)) {
      const night = (e.x ?? []).filter((r) => (/^0?0:00$/.test(r[1]) && r[0].endsWith('-12-25')) || (r[1] === '23:59' && r[0].endsWith('-12-24')))
      for (const r of night) {
        moved.push(`${id} ${r[0]} ${r[1]}`)
        const date = `${r[0].slice(0, 8)}24`
        if (e.x.some((o) => o !== r && o[0] === date && o[1] === '24:00')) e.x = e.x.filter((o) => o !== r)
        else [r[0], r[1]] = [date, '24:00']
      }
      if (night.length) e.x.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
    }
  return moved
}

const isMassRow = (type, note) => (
  type.trim() ? /mše|liturgi/i.test(type) : /mše/i.test(note.replace(/česk\S+ mš\S+/gi, '')) || !NOT_A_MASS.test(note)
)
// rows without a type say what they are in the note; these are the ones that aren't a Mass
const NOT_A_MASS = /slova|nešpor|koncert|adorac|pobožnost|betlém(?!sk[ée]\w* světl)|jesli|setkání|chvály|otevřen|rozdáv/i

/** The feast days of the Christmas season `today` belongs to, 24 Dec to 1 Jan; [] outside 1 Dec – 1 Jan. */
export function feastDays(today) {
  const y = Number(today.slice(0, 4)) - (today.slice(5) === '01-01' ? 1 : 0)
  if (today < `${y}-12-01` || today > `${y + 1}-01-01`) return []
  return [
    // from: weekly Masses before that hour stay; always: also where nothing is announced
    { iso: `${y}-12-24`, from: 15 * 60, always: true },
    { iso: `${y}-12-25`, sunday: 'slavnost Narození Páně' },
    { iso: `${y}-12-26`, sunday: 'svátek sv. Štěpána' },
    { iso: `${y}-12-31` },
    { iso: `${y + 1}-01-01`, sunday: 'slavnost Matky Boží, Panny Marie' },
  ]
    .filter((d) => d.iso >= today)
    .map((d) => ({ ...d, ymd: d.iso.split('-').map(Number), dow: String(new Date(`${d.iso}T12:00:00Z`).getUTCDay() || 7) }))
}

/**
 * The parish's feast times replace its weekly ones (Pavol, 23 Dec 2026: "list masses that take
 * place and don't list those that don't"). On 24 (from 15:00), 25, 26 and 31 Dec and 1 Jan a weekly Mass gets
 * "kromě D. M. YYYY" when the church has a dated Mass that day at other times. A time a notice
 * confirms (`r`) or that is dated too stays. On Christmas Eve
 * this also holds where nothing is announced: notices kept 3 of 58 weekly evening Masses that day
 * (Roman rite; Greek-Catholic rows need a dated time). New Year (diocesan lists and parish notices, 24 Dec 2026):
 * churches with announced times kept 54 of 217 weekly Masses on 31 Dec and 49 of 337 on 1 Jan. A Mass at 22:00 or
 * later on 31 Dec is an extra one and replaces nothing.
 */
export function dropSuperseded(shards, today = new Date().toISOString().slice(0, 10)) {
  const dropped = []
  for (const { iso, dow, ymd, from = 0, always = false } of feastDays(today)) {
    const inScope = (time) => toMin(time) >= from
    for (const data of Object.values(shards))
      for (const [id, entry] of Object.entries(data)) {
        const listed = new Set([
          ...(entry.x ?? []).filter((r) => r[0] === iso && inScope(r[1]) && isMassRow(r[4], r[5])).map((r) => toMin(r[1])),
          ...(entry.r ?? []).filter((r) => r[0] === iso).map((r) => toMin(r[1])),
        ])
        if (!listed.size && !always) continue
        if (iso.endsWith('-12-31') && [...listed].every((t) => t >= 22 * 60)) continue
        for (const r of entry.s) {
          if (!listed.size && r[3]) continue // Greek-Catholic: its own Christmas Eve, no evidence here
          if (!r[0].includes(dow) || !inScope(r[1]) || listed.has(toMin(r[1])) || !isMassRow(r[4], '')) continue
          if (!parseNote(r[5]).runsOn(...ymd)) continue
          const note = r[5].trim().replace(/[.,;]$/, '')
          const next = note ? `${note}, ${exceptDate(iso)}` : exceptDate(iso)
          if (parseNote(next).runsOn(...ymd)) continue // a note the parser can't combine: leave it
          r[5] = next
          dropped.push(`${id} ${iso} ${r[1]}`)
        }
      }
  }
  return dropped
}

/**
 * 25 and 26 Dec and 1 Jan where nobody could confirm the weekday Mass: the church's Sunday times stand in for it,
 * marked as an estimate (Pavol, 24 Dec 2026). A feast goes by the Sunday order: where a notice settled such
 * a church that year, 82 % of its Sunday times were held on the 25th, 68 % on the 26th and 81 % on 1 Jan, but 4 %,
 * 21 % and 15 % of its weekday ones. `settled` = "id date" of every church and day a notice covers. A later notice or
 * registry date replaces the estimate: it is taken out and worked out again on every run.
 * src/domain/notes.ts › isEstimate reads the wording; the words "čas ověřte" make every app version
 * print the note as a warning.
 */
export const ESTIMATE = 'pravděpodobně jako v neděli, čas ověřte ve farnosti'
export function sundayEstimates(shards, settled, today = new Date().toISOString().slice(0, 10)) {
  for (const data of Object.values(shards))
    for (const e of Object.values(data)) if (e.x?.some((r) => r[5].includes(ESTIMATE))) e.x = e.x.filter((r) => !r[5].includes(ESTIMATE))
  const out = []
  if (today.slice(5) > '01-01' && today.slice(5) < '12-20') return out
  for (const { iso, dow, ymd, sunday: feast } of feastDays(today)) {
    if (!feast || dow === '7') continue
    // an ordinary Sunday order: the Sunday after Christmas; for 1 Jan the two after it (one alone may be "1. neděle v měsíci")
    const sundays = ymd[1] === 1 ? [nextSunday(ymd), nextSunday(ymd, 7)] : [nextSunday([ymd[0], 12, 25])]
    for (const data of Object.values(shards))
      for (const [id, e] of Object.entries(data)) {
        if (settled.has(`${id} ${iso}`) || (e.r ?? []).some((r) => r[0] === iso)) continue
        if ((e.x ?? []).some((r) => r[0] === iso && isMassRow(r[4], r[5]))) continue
        if (e.f?.[0].includes(dow)) continue // the parish's own page gives that day
        if (e.s.some((r) => r[0].includes(dow) && /jen\s+slavnost/i.test(r[5]))) continue // its feast Mass is listed (Soběšice)
        const runs = (r) => parseNote(r[5].replace(exceptDate(iso), '')).runsOn(...ymd) // an earlier run took it out
        const weekday = e.s.filter((r) => r[0].includes(dow) && !r[3] && isMassRow(r[4], '') && runs(r))
        const usual = e.s.filter(
          (r) => r[0].includes('7') && !r[3] && isMassRow(r[4], '') && /^\d\d:\d\d$/.test(r[1]) && !parseNote(r[5]).uncertain &&
            sundays.every((d) => parseNote(r[5]).runsOn(...d)),
        )
        if (!weekday.length || !usual.length) continue
        for (const r of weekday) if (!r[5].includes(exceptDate(iso))) r[5] = r[5].trim() ? `${r[5].trim().replace(/[.,;]$/, '')}, ${exceptDate(iso)}` : exceptDate(iso)
        for (const time of [...new Set(usual.map((r) => r[1]))].sort()) {
          const r = usual.find((s) => s[1] === time)
          e.x = [...(e.x ?? []), [iso, time, r[2], 0, r[4], `${feast}, ${ESTIMATE}`]]
          out.push(`${id} ${iso} ${time}`)
        }
        e.x.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
      }
  }
  return out
}

/** The first Sunday on or after y-m-d, `plus` days later. */
function nextSunday([y, m, d], plus = 0) {
  const t = new Date(Date.UTC(y, m - 1, d))
  while (t.getUTCDay()) t.setUTCDate(t.getUTCDate() + 1)
  t.setUTCDate(t.getUTCDate() + plus)
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = `${HERE}../public/data`
  const dir = `${out}/services`
  const shards = {}
  for (const f of readdirSync(dir)) if (f.endsWith('.json')) shards[f.slice(0, -5)] = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))
  const index = JSON.parse(readFileSync(`${out}/churches.json`, 'utf8'))
  const before = Object.fromEntries(Object.entries(shards).map(([cell, data]) => [cell, JSON.stringify(data)]))
  const indexBefore = JSON.stringify(index)
  const takenHosts = (JSON.parse(readFileSync(`${HERE}corrections.json`, 'utf8')).taken_www ?? []).map((t) => t.host)
  const unlinked = dropTakenWww(index, shards, takenHosts)
  if (unlinked.length) console.log(`corrections: ${unlinked.length} church(es) unlinked from a taken-over address`)
  const standing = applyStanding(index, shards, loadStanding())
  // out first: a notice must not confirm an estimate, it replaces it
  for (const data of Object.values(shards)) for (const e of Object.values(data)) if (e.x) e.x = e.x.filter((r) => !r[5].includes(ESTIMATE))
  const { applied, missing, confirmed } = applyCorrections(shards, loadCorrections())
  const nights = oneMidnight(shards) // after the notices: some of them drop the registry's 00:00 by that name
  if (nights.length) console.log(`corrections: ${nights.length} midnight Mass(es) filed as 24 Dec 24:00`)
  const superseded = dropSuperseded(shards)
  const estimated = sundayEstimates(shards, new Set(loadCorrections().map((c) => `${c.id} ${c.date}`)))
  if (estimated.length) console.log(`corrections: ${estimated.length} estimated time(s) for 25–26 Dec and 1 Jan from the Sunday order`)
  missing.push(...standing.missing)
  if (missing.length) console.error(`corrections: not applied: ${missing.join('; ')}`)
  if (JSON.stringify(index) !== indexBefore) writeFileSync(`${out}/churches.json`, JSON.stringify(index))
  for (const [cell, data] of Object.entries(shards)) {
    const text = JSON.stringify(data)
    if (text !== before[cell]) writeFileSync(`${dir}/${cell}.json`, text)
  }
  if (confirmed.length) console.log(`corrections: ${confirmed.length} confirmed by a weekly row already (no dated copy)`)
  if (superseded.length) console.log(`corrections: ${superseded.length} weekly Mass(es) replaced by Christmas and New Year times`)
  console.log(`corrections: standing ${standing.applied.length}: ${standing.applied.join('; ')}`)
  console.log(`corrections: ${applied.length} change(s)${applied.length ? ': ' + applied.join('; ') : ''}`)
}
