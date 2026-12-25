// What a parish page says against what the register says, church by church and day by day.
// The rule that keeps us honest: a machine may CONFIRM. Anything else is a question for a person.
//   potvrzeno  every register time is on the page, and nothing else is
//   jinak      the page has this church that day at other times
//   navic      the page has a service, the register has none that day
//   neni       the page says there is none, the register has one
//   nevime     the page doesn't speak about this church on that day (never a finding)
import { servicesOn } from '../src/domain/feast.ts'

const isMass = (s) => !s.type || /mše|liturgi/i.test(s.type)
/** The register also writes spans: "16:00 - 17:00" starts at 16:00 (missing this made Nebušice look empty, 24 Dec 2026). */
const norm = (t) => {
  const s = (/^\s*(\d{1,2}:\d\d)/.exec(t)?.[1] ?? '').padStart(5, '0')
  return s === '23:59' ? '24:00' : s
}

export function compareDay({ entry, page, date }) {
  const reg = [...new Set(servicesOn(entry, date).filter(isMass).map((s) => norm(s.time)))].filter((t) => /^\d\d:\d\d$/.test(t)).sort()
  const read = [...(page?.times ?? [])].filter(([, s]) => s.kind !== 'slova').map(([t]) => t).sort()
  if (!page || (!read.length && !page.none)) return { verdict: 'nevime', register: reg, page: [] }
  if (!read.length) return { verdict: reg.length ? 'neni' : 'potvrzeno', register: reg, page: [] }
  if (!reg.length) return { verdict: 'navic', register: reg, page: read }
  return { verdict: reg.length === read.length && reg.every((t, i) => t === read[i]) ? 'potvrzeno' : 'jinak', register: reg, page: read }
}

/** Findings for the catalogue: no text of the page, only times and the link (pages name the dead and the living). */
export function findings({ got, churches, entries, dates }) {
  const out = []
  for (const c of churches)
    for (const date of dates) {
      const page = got.get(`${c.id} ${date}`)
      const r = compareDay({ entry: entries[c.id], page, date })
      if (r.verdict === 'nevime') continue
      out.push({ id: c.id, church: c.name, town: c.town, date, ...r, url: page.times.size ? [...page.times.values()][0].url : page.url, registerUpdated: entries[c.id]?.u ?? '' })
    }
  return out
}
