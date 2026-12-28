// Dioceses that publish everyone's feast times in one place: one request instead of hundreds, read first.
// Each reader returns [{name, town, lat?, lng?, days: {date: [[time, note]]}}].
// Measured 24 Dec 2026 against double-checked parish notices: Ostrava-Opava 309 of 325 church-days identical.
// A blank is weaker than a time: Hradec Králové's and Brno's tables leave out some Masses that are held.
import { cleanLines, htmlToLines, plain } from './text.mjs'

export const DIOCESES = [
  { id: 'praha', name: 'Arcidiecéze pražská', url: 'https://katalog.apha.cz/api.php/export/worshipFrame', reader: 'apha' },
  { id: 'ostrava', name: 'Diecéze ostravsko-opavská', url: 'https://doo.cz/bohosluzby/dekanaty', reader: 'doo', pages: /[^"']*guid=[0-9a-f-]{36}/g },
  { id: 'hradec', name: 'Diecéze královéhradecká', url: 'https://www.bihk.cz/biskupstvi/kancler-administrativni-odbor/svatecni-bohosluzby', reader: 'bihk' },
  { id: 'brno', name: 'Diecéze brněnská', url: 'https://katalog.biskupstvi.cz/bohosluzby_vanoce', reader: null, note: 'stránkováno po dnech (47 stran na den)' },
]

const strip = (h) => cleanLines(h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')).join(' ')

/** doo.cz: one table per deanery, a row per church, a column per date. `season` = 'Vánoční' | 'Velikonoční'. */
export function doo(html, season = 'Vánoční') {
  const at = html.indexOf(`${season} bohoslužby 20`)
  if (at < 0) return []
  const table = html.slice(at, html.indexOf('</table>', at))
  const dates = [...table.matchAll(/<th>(.*?)<\/th>/gs)].slice(1).map((m) => {
    const [d, mo, y] = strip(m[1]).match(/\d+/g) ?? []
    return y ? `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}` : null
  })
  return [...table.matchAll(/<tr>\s*<td>([\s\S]*?)<\/tr>/g)].map((m) => {
    const cells = m[1].split('<td>')
    const pos = /query=([\d.]+),([\d.]+)/.exec(cells[0])
    const days = {}
    dates.forEach((date, i) => {
      if (date) days[date] = [...(cells[i + 1] ?? '').matchAll(/(\d\d:\d\d)\s*<span[\s\S]*?tooltiptext">([\s\S]*?)<\/span>/g)].map((t) => [t[1], strip(t[2])])
    })
    return { name: strip(/<strong>([\s\S]*?)<\/strong>/.exec(cells[0])?.[1] ?? ''), town: strip(cells[0].replace(/<strong>[\s\S]*?<\/strong>/, '')), ...(pos ? { lat: +pos[1], lng: +pos[2] } : {}), days }
  })
}

/** bihk.cz: a card per church: "Farnost / Běstvina / Obec… / 24. 12. - Štědrý den / 21:30 …". `lines` from htmlToLines. */
export function bihk(lines, year) {
  const out = []
  let cur = null
  let date = null
  let expect = null
  for (const l of lines) {
    if (l === 'Farnost') { if (cur?.name) out.push(cur); cur = { parish: '', town: '', name: '', days: {} }; expect = 'parish'; date = null; continue }
    if (!cur) continue
    if (l === 'Obec/část obce') { expect = 'town'; continue }
    if (l === 'Kostel/kaple') { expect = 'name'; continue }
    const d = /^(\d{1,2})\. ?(\d{1,2})\. - /.exec(l)
    if (d) { const y = Number(d[2]) === 1 ? year + 1 : year; date = `${y}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`; cur.days[date] = []; expect = null; continue }
    if (expect) { cur[expect] = cur[expect] ? `${cur[expect]} ${l}` : l; continue }
    if (date) for (const t of l.matchAll(/(\d{1,2})[:.](\d\d)(\*?)/g)) cur.days[date].push([`${t[1].padStart(2, '0')}:${t[2]}`, t[3] ? 'poznámka v katalogu' : ''])
  }
  if (cur?.name) out.push(cur)
  return out
}

/** katalog.apha.cz: a heading row per church ("kostel, Praha-Hradčany" + address), then a row per service. The list
 *  appears twice (by place, by hour); 00:00 on the 25th is the midnight of the 24th (and so is
 *  a 00:00 someone wrote on the 24th itself). Only Masses are kept. */
export function apha(html) {
  const by = new Map()
  let cur = null
  for (const [, end, row] of html.matchAll(/(<\/table>)|<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
    if (end) { cur = null; continue } // the "by hour" table has no church headings: its rows belong to nobody
    const head = /<strong>([\s\S]*?)<\/strong>/.exec(row)
    if (head) {
      const full = strip(head[1])
      const address = strip(/<address>([\s\S]*?)<\/address>/.exec(row)?.[1] ?? '')
      const key = `${full}|${address}`
      cur = by.get(key) ?? { name: full, town: address.split(',')[0], days: {} }
      by.set(key, cur)
      continue
    }
    const d = /class="date">\s*(\d+)\. ?(\d+)\. ?(\d{4})/.exec(row)
    const t = /class="time">\s*(\d\d:\d\d)/.exec(row)
    if (!cur || !d || !t) continue
    const what = strip(row.slice(row.indexOf('</td>', t.index)))
    if (!/mše|liturgi/i.test(what)) continue
    const iso = `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`
    const [date, time] = midnight(iso, t[1])
    const list = (cur.days[date] ??= [])
    if (!list.some((x) => x[0] === time)) list.push([time, ''])
  }
  return [...by.values()].filter((r) => Object.keys(r.days).length)
}

/** A list row → our church: coordinates and name, else name and town, else nobody. */
export function whichChurch(row, all) {
  const key = (s) => plain(s).replace(/\W+/g, ' ').trim()
  const names = new Set([key(row.name), key(row.name.replace(/, [^,]*$/, ''))]) // Prague's list adds the place to the name
  const same = all.filter((c) => names.has(key(c.name)))
  const near = row.lat ? same.filter((c) => Math.abs(c.lat - row.lat) < 0.002 && Math.abs(c.lng - row.lng) < 0.002) : []
  const inTown = same.filter((c) => plain(c.town).includes(plain(row.town)) || plain(row.town).includes(plain(c.town)))
  const hit = near.length ? near : inTown
  return hit.length === 1 ? hit[0] : null
}

/** One diocese's page(s) → rows. `html` is one fetched page. */
export function rowsOf(diocese, html, today) {
  if (diocese.reader === 'apha') return apha(html)
  if (diocese.reader === 'bihk') return bihk(htmlToLines(html), Number(today.slice(0, 4)) - (today.slice(5, 7) === '01' ? 1 : 0))
  return doo(html, ['02', '03', '04'].includes(today.slice(5, 7)) ? 'Velikonoční' : 'Vánoční')
}

/** "0:00" on Christmas Day, "0:00" on Christmas Eve and "23:59" are all the same midnight: 24:00 on the 24th. */
export function midnight(date, t) {
  if (t === '23:59') return [date, '24:00']
  if (t !== '00:00') return [date, t]
  if (date.endsWith('-12-24')) return [date, '24:00']
  return [new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10), '24:00']
}

/** Rows → what compare.mjs takes: "id date" → {times, none, url}. A blank says nothing, so it is never "none". */
export function gotFrom(rows, all, url) {
  const got = new Map()
  const lost = []
  for (const r of rows) {
    const c = whichChurch(r, all)
    if (!c) { lost.push(`${r.town}, ${r.name}`); continue }
    for (const [date, times] of Object.entries(r.days)) {
      const add = (d, t) => {
        const k = `${c.id} ${d}`
        if (!got.has(k)) got.set(k, { times: new Map(), none: false, url })
        got.get(k).times.set(t, { kind: 'mse', url })
      }
      // Ostrava's notes also mark what isn't a Mass
      for (const [t, note] of times) if (!/bohoslužba slova|jesl|betl[ée]m|koncert|adorac|pobožnost|otevřen/i.test(note) || /mše/i.test(note)) add(...midnight(date, t))
    }
  }
  return { got, lost }
}
