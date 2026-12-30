// The Vánoce view against the real data (Pavol, 23 Dec 2026: "This cannot be happening next time").
// About 2,000 dated Christmas services were missing from it, because every check looked at rows the
// view showed and none at rows it left out. Here the raw shard rows and the parish notices are the
// truth, and each must come out of the pipeline the list and the map use.
import { readdirSync, readFileSync } from 'node:fs'
import VIEWS_FILE from '../public/data/views.json'
import { decodeIndex, decodeShard } from '../src/domain/data'
import { NO_FILTERS } from '../src/domain/filters'
import { selectUpcoming } from '../src/domain/ranking'
import { parseViews, viewDays, viewLabel } from '../src/domain/views'

const DATA = `${process.cwd()}/public/data`
const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const vanoce = parseViews(VIEWS_FILE).find((v) => v.id === 'vanoce')
const dates = 'dates' in vanoce.days ? vanoce.days.dates : []
const minutes = (t) => {
  const m = /(\d{1,2}):(\d{2})/.exec(t)
  return +m[1] * 60 + +m[2]
}
// a refresh run after a day has passed no longer carries that day's notices (applyCorrections skips past dates)
const built = json(`${DATA}/version.json`).generated
const inView = (date, time) => {
  const day = dates.find((d) => d.date === date)
  return !!day && (!day.from || minutes(time) >= minutes(day.from))
}
// rows without a type say what they are in the note; these are the ones that aren't a Mass
const NOT_MASS = /slova|nešpor|koncert|adorac|pobožnost|betlém|jesli|setkání|chvály|otevřen/i

describe('the Vánoce view leaves out no Christmas Mass in the data', () => {
  const index = decodeIndex(json(`${DATA}/churches.json`))
  const raw = {}
  const byId = new Map()
  for (const f of readdirSync(`${DATA}/services`)) {
    const shard = json(`${DATA}/services/${f}`)
    Object.assign(raw, shard)
    for (const [id, s] of decodeShard(shard)) byId.set(id, s)
  }
  const known = new Set(index.map((c) => c.id))
  const now = new Date(`${dates[0].date}T06:00:00Z`)
  const shown = new Set()
  for (const d of viewDays(vanoce, now))
    for (const u of selectUpcoming(now, { lat: 49.8, lng: 15.5 }, index, byId, NO_FILTERS, null, d, { limit: Infinity }))
      if (viewLabel(vanoce, u, byId.get(u.church.id)) !== null)
        shown.add(`${u.church.id} ${'date' in u.service ? u.service.date : u.start.toISOString().slice(0, 10)} ${minutes(u.service.time)}`)

  it('every Mass dated for its days in the shards', () => {
    const missing = []
    for (const [id, e] of Object.entries(raw))
      for (const [date, time, , , type, note] of e.x ?? []) {
        const mass = type.trim() ? /mše/i.test(type) : !NOT_MASS.test(note)
        if (known.has(id) && mass && inView(date, time) && !shown.has(`${id} ${date} ${minutes(time)}`)) missing.push(`${id} ${date} ${time} ${type} ${note}`)
      }
    expect(missing).toEqual([])
  })

  it('every Mass a parish notice adds (data/corrections.json)', () => {
    const missing = []
    for (const c of json(`${process.cwd()}/data/corrections.json`).corrections)
      for (const [time] of c.add ?? [])
        if (c.date >= built && known.has(c.id) && inView(c.date, time) && !shown.has(`${c.id} ${c.date} ${minutes(time)}`)) missing.push(`${c.id} ${c.date} ${time}`)
    expect(missing).toEqual([])
  })

  // ...and the other way round: no regular weekly Mass where the parish's Christmas times say otherwise
  it('lists no weekly Mass that the dated ones replace, with or without the view', () => {
    const wrong = []
    for (const [offset, { date }] of dates.entries()) {
      if (date < built) continue
      const from = date.endsWith('-12-24') ? '15:00' : undefined // dropSuperseded's own limit, not the view's start
      for (const u of selectUpcoming(now, { lat: 49.8, lng: 15.5 }, index, byId, NO_FILTERS, null, offset, { limit: Infinity })) {
        const s = u.service
        if ('date' in s || (s.type.trim() && !/mše|liturgi/i.test(s.type)) || (from && minutes(s.time) < minutes(from))) continue
        const e = raw[u.church.id]
        const dated = (e.x ?? []).filter((r) => r[0] === date && (r[4].trim() ? /mše|liturgi/i.test(r[4]) : !NOT_MASS.test(r[5])) && (!from || minutes(r[1]) >= minutes(from))).map((r) => minutes(r[1]))
        const confirmed = (e.r ?? []).filter((r) => r[0] === date).map((r) => minutes(r[1]))
        const listed = [...dated, ...confirmed]
        // Christmas Eve without any announced time: Roman-rite weekly Masses go too (data/corrections.mjs)
        if ((listed.length || (from && !s.greek)) && !listed.includes(minutes(s.time))) wrong.push(`${u.church.id} ${u.church.name} ${date} ${s.time}`)
      }
    }
    expect(wrong).toEqual([])
  })
})

// The filter started at 15:00 and hid about 40 children's Masses at 13:30, 14:00 and 14:30 (Bolatice, 24 Dec 2026).
// The test above takes the start time from the view itself, so it could not see that; this one reads only the data.
it('no Christmas Eve Mass from noon on falls before the time the view starts', () => {
  const from = VIEWS_FILE.views.find((v) => v.id === 'vanoce').days.dates.find((d) => d.date === '2026-12-24').from
  const early = readdirSync(`${DATA}/services`).flatMap((f) =>
    Object.entries(JSON.parse(readFileSync(`${DATA}/services/${f}`, 'utf8'))).flatMap(([id, e]) =>
      (e.x ?? [])
        .filter((r) => r[0] === '2026-12-24' && r[1] >= '12:00' && r[1].slice(0, 5) < from)
        .filter((r) => /mše|liturgi/i.test(r[4]) || (!r[4] && !/slova|rozdáv|otevřen|jesli|adventní/i.test(r[5])))
        .map((r) => `${id} ${r[1]} ${r[4]} ${r[5]}`)),
  )
  expect(early).toEqual([])
})
