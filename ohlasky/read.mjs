// One site's pages → what its churches have on each day, merged and cautious.
import { cleanLines } from './text.mjs'
import { around, placesFor } from './match.mjs'
import { parseSchedule } from './parse.mjs'

/** pages: [{url, lines}|{url, text}]; churches: the site's; → Map "id date" → {times: Map(time → {kind, url, line}), none} */
export function readSite({ pages, churches, all = [], today, from, to }) {
  const places = placesFor(churches, around(churches, all))
  const only = churches.length === 1 ? churches[0].id : null
  const out = new Map()
  for (const pg of pages) {
    const { services, none } = parseSchedule(pg.lines ?? cleanLines(pg.text), { places, today })
    const add = (id, date) => {
      const k = `${id} ${date}`
      if (!out.has(k)) out.set(k, { times: new Map(), none: false, url: pg.url })
      return out.get(k)
    }
    for (const s of services) {
      if (s.date < from || s.date > to || s.kind === 'jine') continue
      const id = s.place ?? only
      if (!id || id === '?') continue
      const e = add(id, s.date)
      const had = e.times.get(s.time)
      if (!had || (had.kind === 'nejiste' && s.kind !== 'nejiste')) e.times.set(s.time, { kind: s.kind, url: pg.url, line: s.line, sure: s.sure })
    }
    for (const n of none) if (n.place !== '?' && n.date >= from && n.date <= to) add(n.place, n.date).none = true
  }
  return out
}
