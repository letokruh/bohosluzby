// Lines of a parish page → dated services: {date, time, place, kind, line}. No AI, no guessing:
// a line it can't read is left out, and `place` is null when the text doesn't say where.
import { plain } from './text.mjs'

const MONTHS = ['ledna', 'unora', 'brezna', 'dubna', 'kvetna', 'cervna', 'cervence', 'srpna', 'zari', 'rijna', 'listopadu', 'prosince']
const DAYS = [/\bne(?:d|dele|deli)?\b/, /\bpo(?:n|ndeli)?\b/, /\but(?:ery)?\b/, /\bst(?:r|reda|redu)?\b/, /\bct(?:v|vrtek)?\b/, /\bpa(?:t|tek)?\b/, /\bso(?:b|bota|botu)?\b/]
const DATE = /(?<![\d:])(\d{1,2})\s?\.\s?(?:(1[0-2]|0?[1-9])(?:\s?\.(?!\s?\d{2}\s?h)|(?=\s+(?:v\b|ve\b|bozi|slavnost|svat|stedry|novy|nedele|sobota|patek|ctvrtek|v[: ]))|(?=\s*:))|(ledna|unora|brezna|dubna|kvetna|cervna|cervence|srpna|zari|rijna|listopadu|prosince)\b)\s?(20\d\d)?/g
const DATES = new RegExp(`${DATE.source}|\\b20\\d\\d-\\d\\d-\\d\\d\\b`, 'g')
const TIME = /(?<![\d.,:])([01]?\d|2[0-4])\s?(?:[:.]\s?([0-5]\d)(?!\s?\.\s?(?:\d|$))(?!\d)(?:\s?h(?:od)?\b\.?)?|\s?h(?:od(?:in)?)?\b\.?)/g
const LEAD = /^[^a-z0-9]*(pondeli|utery|streda|ctvrtek|patek|sobota|nedele|po|ut|st|ct|pa|so|ne)\b(?!\s*(?:–|-|—|az|a)\s*(?:pondeli|utery|streda|ctvrtek|patek|sobota|nedele|po|ut|st|ct|pa|so|ne)\b)/
const JUNK = /\bgmt\b|@|\+420|\bico\b|copyright|publikovano|vlozeno|aktualizovano/
const NOT_MASS = /koncert|adorac|zpoved|zpovid|svatost smireni|smireni|ruzenec|nespor|jeslick|betlem(?!sk[ae]\w* svetl)|divadl|besidk|otevren|uklid|setkani|vyuka|zkousk|kriz\w* cest|litanie|zpivani|vystav|pozehnani|modlitb|priprava na|naboz|katechez|pribeh|koled\w* (?:v|na|u|od|pro)\b|vanocni koledy|pasmo|roubenk|svetla\b|pruvod|senevida|kancelar|uredni|kancl|obrad|krest|svatb|pohreb|rozloucen/
const MASS = /\bmse|\bmsi\b|\bmsi |mse sv|liturgie/
const WORD = /bohosluzb\w* slova|\bbs\b/
const NONE = /(?:mse|bohosluzb\w*)(?: sv\w*)? (?:neni|nebude|se nekona|nejsou|odpada)|\bnebude\b|\bneni mse/

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const dowOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay()

/** The year of "25. 12." read on `today`: written out, or the nearest one; null when a named weekday disagrees. */
export function yearOf(d, m, written, weekday, today) {
  const [ty, tm] = today.split('-').map(Number)
  const near = written ?? (m - tm > 6 ? ty - 1 : tm - m > 6 ? ty + 1 : ty)
  if (d < 1 || d > new Date(Date.UTC(near, m, 0)).getUTCDate()) return null
  return weekday === null || dowOf(near, m, d) === weekday ? near : null
}

function datesIn(p, today) {
  const out = []
  for (const m of p.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) out.push({ at: m.index, end: m.index + m[0].length, date: m[0], sure: true })
  for (const m of p.matchAll(DATE)) {
    const mon = m[2] ? Number(m[2]) : MONTHS.indexOf(m[3]) + 1
    if (mon < 1 || mon > 12) continue
    const before = p.slice(Math.max(0, m.index - 14), m.index)
    const after = p.slice(m.index + m[0].length, m.index + m[0].length + 12)
    const wd = DAYS.findIndex((r) => r.test(before.replace(/.*\d/, '')))
    const wd2 = wd >= 0 ? wd : DAYS.findIndex((r) => new RegExp(`^[\\s,(–-]*${r.source}`).test(after))
    const y = yearOf(Number(m[1]), mon, m[4] ? Number(m[4]) : null, wd2 >= 0 ? wd2 : null, today)
    out.push({ at: m.index, end: m.index + m[0].length, date: y ? iso(y, mon, Number(m[1])) : null, sure: Boolean(m[4]) || wd2 >= 0 })
  }
  return out
}

/**
 * places: [{id, re}] from match.mjs — the churches this site speaks for.
 * Returns {services, none}: services with place = id | null; none = {date, place} where the text says no Mass.
 */
export function parseSchedule(lines, { places = [], today }) {
  const services = []
  const none = []
  let day = null // the date the following lines belong to
  let head = null // a church named on a line of its own
  let headAge = 0
  let dayAge = 0
  // 00:00 on the 25th is the midnight Mass of the 24th: 24:00, as people say it
  const push = (d, time, place, kind, line) => {
    let date = d.date
    if (/^00:0[0-5]$/.test(time)) {
      date = new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10)
      time = '24:00'
    }
    services.push({ date, sure: d.sure, time: time === '23:59' ? '24:00' : time, place, kind, line })
  }
  const find = (s) => {
    const hits = places.flatMap((pl) => [...s.matchAll(pl.re)].map((m) => ({ id: pl.id, at: m.index, end: m.index + m[0].length, w: m[0].length })))
    // the longest name wins where two overlap ("Nový Jičín" over "Jičín")
    const kept = hits.filter((h) => !hits.some((o) => o !== h && o.at < h.end && o.end > h.at && (o.w > h.w || (h.id === '?' && o.id !== '?'))))
    // an ambiguous "sv. Jakuba" beside a clear "Sluštice" adds nothing
    return (kept.some((h) => h.id !== '?') ? kept.filter((h) => h.id !== '?') : kept).sort((a, b) => a.at - b.at)
  }
  // a time alone on its line (a calendar card, a table that lost its columns): the church is on the next two
  // lines or the one above, or it is unknown. Never the heading further up: columns hide there.
  const besideBare = (n) => {
    for (const k of [n + 1, n + 2, n - 1]) {
      const q = plain(lines[k] ?? '')
      if (k > n && new RegExp(TIME.source).test(q.replace(DATES, ' '))) break
      const w = [...new Set(find(q).map((x) => x.id))]
      if (w.length) return w.length === 1 ? w[0] : '?'
    }
    return new RegExp(TIME.source).test(plain(lines[n - 1] ?? '').replace(DATES, ' ')) ? '?' : head
  }
  const BARE = /^[|; ]*(?:[01]?\d|2[0-4])[:.][0-5]\d\s*(?:h(?:od)?\.?)?[|; ]*$/
  let carry = '' // "22:00" on its own line above "24. 12. Nasavrky": the time belongs to the line below
  let week = null // "Ohlášky 20. 12. – 27. 12."
  let cols = null // a table whose columns are churches or dates: [{place}|{date}|null]
  for (const [n, raw] of lines.entries()) {
    let line = raw
    if (raw.includes(' | ') || raw.startsWith('| ')) {
      const cells = raw.split('|').map((c) => c.trim())
      const info = cells.map((c) => {
        const q = plain(c)
        const ds = datesIn(q, today)
        const rest = q.replace(DATES, ' ')
        return { q: rest, ds, times: [...rest.matchAll(TIME)].filter((m) => m[2] !== undefined || Number(m[1]) >= 5), ws: [...new Set(find(rest).map((w) => w.id))] }
      })
      const none_ = info.every((c) => !c.times.length)
      const asPlace = info.map((c) => (c.ws.length === 1 && !c.ds.length ? { place: c.ws[0] } : c.q && c.ws.length ? { place: '?' } : null))
      const asDate = info.map((c) => (c.ds.length === 1 && c.ds[0].date ? { date: c.ds[0] } : null))
      const nPlaces = new Set(asPlace.filter(Boolean).map((c) => c.place)).size
      if (none_ && asDate.filter(Boolean).length >= 2) { cols = asDate; day = null; head = null; continue }
      // a header cell nobody recognises is still a column: its times stay unplaced, not the neighbour's
      if (none_ && nPlaces >= 2 && !info.some((c) => c.ds.length)) { cols = asPlace.map((c, i) => c ?? (i && info[i].q ? { place: '?' } : null)); day = null; continue }
      if (cols && cells.length === cols.length) {
        const rowDate = info.find((c, i) => !cols[i] && c.ds.length === 1)?.ds[0]
        const byPlace = cols.some((c) => c?.place)
        if (byPlace && rowDate) { day = rowDate; dayAge = 0 }
        const rowPlace = byPlace ? null : info.filter((c, i) => !cols[i]).flatMap((c) => c.ws)
        if (byPlace ? day?.date : rowPlace.length || places.length === 1) {
          for (const [i, c] of info.entries()) {
            if (!cols[i]) continue
            const d = byPlace ? day : cols[i].date
            const id = byPlace ? (c.ws.length ? (c.ws.length === 1 ? c.ws[0] : '?') : cols[i].place) : new Set(rowPlace).size === 1 ? rowPlace[0] : '?'
            for (const [k, m] of c.times.entries()) {
              if (k && /^\s*(?:–|-|—|do|az)\s*$/.test(c.q.slice(c.times[k - 1].index + c.times[k - 1][0].length, m.index))) continue
              const seg = c.q.slice(m.index, c.times[k + 1]?.index)
              push(d, `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`, id, WORD.test(seg) ? 'slova' : MASS.test(seg) ? 'mse' : NOT_MASS.test(seg) ? 'jine' : 'nejiste', raw)
            }
          }
          continue
        }
      } else if (cols && cells.length > 2 && cells.length !== cols.length) cols = null
    } else if (cols && !/\d/.test(raw) && raw.length > 60) cols = null
    const next = plain(lines[n + 1] ?? '')
    if (BARE.test(line) && !carry && datesIn(next, today).length === 1 && !new RegExp(TIME.source).test(next.replace(DATES, ' '))) {
      carry = line
      continue
    }
    if (carry) {
      line = `${raw} ${carry}`
      carry = ''
    }
    const isBare = BARE.test(raw)
    const p = plain(line)
    if (p.length > 1500 || JUNK.test(p)) continue
    const dates = datesIn(p, today)
    let masked = p
    for (const d of dates) masked = masked.slice(0, d.at) + ' '.repeat(d.end - d.at) + masked.slice(d.end)
    const times = [...masked.matchAll(TIME)].filter((m) => !(m[2] === undefined && Number(m[1]) < 5) && !(Number(m[1]) > 0 && Number(m[1]) < 5)).map((m) => ({ at: m.index, end: m.index + m[0].length, time: `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` }))
    const where = find(masked)
    // a range of dates ("20. 12. – 27. 12.") is a title, not a day
    const range = dates.length === 2 && /^\s*(?:–|-|—|do|az)\s*(?:\w+\s*)?$/.test(p.slice(dates[0].end, dates[1].at))
    if (range) {
      week = dates[0].date && dates[1].date ? [dates[0].date, dates[1].date] : null
      day = null
      continue
    }
    // "Sobota 9:00 …" with no date: that weekday after the last date read, or inside the bulletin's week
    if (!dates.length) {
      const w = LEAD.exec(p)
      const wd = w ? DAYS.findIndex((r) => r.test(w[1])) : -1
      if (wd >= 0) {
        const base = day?.date ?? null
        const from = base ?? week?.[0]
        if (base && new Date(base).getUTCDay() === wd) dayAge = 0
        else if (from) {
          let t = Date.parse(from)
          while (new Date(t).getUTCDay() !== wd) t += 86_400_000
          const date = new Date(t).toISOString().slice(0, 10)
          day = week && date > week[1] ? null : { date, sure: true }
          dayAge = 0
          if (!where.length) head = null
        } else day = null
      }
    }
    if (!times.length) {
      if (dates.length === 1) { day = dates[0]; dayAge = 0; if (!where.length) head = null }
      if (where.length === 1 && p.length < 90) { head = where[0].id; headAge = 0 }
      if (day?.date && NONE.test(p) && (where.length === 1 || head)) none.push({ date: day.date, place: where[0]?.id ?? head, line })
      if (++dayAge > 25) day = null
      if (++headAge > 12) head = null
      continue
    }
    // "18:00 mše se nekoná"
    if (NONE.test(p)) {
      if (dates.length === 1) { day = dates[0]; dayAge = 0 }
      if (day?.date && (where.length ? where : [{ id: head }]).length === 1) none.push({ date: day.date, place: where[0]?.id ?? head, line })
      continue
    }
    // "9:00 – 11:00": the end of a span is not a start
    const starts = times.filter((t, i) => !(i > 0 && /^\s*(?:–|-|—|do|az)\s*$/.test(masked.slice(times[i - 1].end, t.at))))
    const spans = new Set(times.filter((t, i) => i + 1 < times.length && /^\s*(?:–|-|—|do|az)\s*$/.test(masked.slice(t.end, times[i + 1].at))))
    if (dates.length === 1) { day = dates[0]; dayAge = 0 }
    for (const [i, t] of starts.entries()) {
      const d = dates.length > 1 ? [...dates].reverse().find((x) => x.at <= t.at) : day
      if (!d?.date) continue
      const from = i ? starts[i - 1].end : 0
      const to = i + 1 < starts.length ? starts[i + 1].at : masked.length
      const after = where.filter((w) => w.at >= t.end && w.at < to)
      const before = where.filter((w) => w.end <= t.at && w.at >= from)
      const first = where.filter((w) => w.end <= starts[0].at)
      const ids = (ws) => [...new Set(ws.map((w) => w.id))]
      const all = ids(where)
      const lone = all.length === 1
      let id = '?'
      if (!all.length) id = starts.length === 1 && isBare ? besideBare(n) : head
      // the row's own church ("Bílovec | 9:00 | 11:00"): named before the first time, no other on the line
      else if (lone && (starts.length === 1 || first.length)) id = all[0]
      // "9:00 Bílovec, 10:30 Bravantice" or "Bílovec 9:00, Bravantice 10:30": each time its nearest side, one style per line
      else if (!first.length) id = ids(after).length === 1 ? after[0].id : '?'
      else if (ids(before).length === 1 && !where.some((w) => w.at >= starts.at(-1).end)) id = before[0].id
      const seg = masked.slice(t.end, to)
      const own = all.length <= 1 && starts.length === 1 ? masked : seg
      const kind = WORD.test(own) ? 'slova' : MASS.test(own) ? 'mse' : NOT_MASS.test(own) || spans.has(t) ? 'jine' : MASS.test(masked) ? 'mse' : 'nejiste'
      push(d, t.time, id, kind, line)
    }
    if (++dayAge > 25) day = null
    if (++headAge > 12) head = null
  }
  return { services, none }
}
