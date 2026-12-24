// Dioceses that publish everyone's feast times in one place: one request instead of hundreds, read first.
// Each reader returns [{name, town, lat?, lng?, days: {date: [[time, note]]}}].
// Measured 24 Dec 2026 against double-checked parish notices: Ostrava-Opava 309 of 325 church-days identical.
// A blank is weaker than a time: Hradec Králové's and Brno's tables leave out some Masses that are held.
import { cleanLines, plain } from './text.mjs'

export const DIOCESES = [
  { id: 'praha', name: 'Arcidiecéze pražská', url: 'https://katalog.apha.cz/api.php/export/worshipFrame', reader: null, note: 'čteno ručně při vánoční kontrole 2026' },
  { id: 'ostrava', name: 'Diecéze ostravsko-opavská', url: 'https://doo.cz/bohosluzby/dekanaty', reader: 'doo', pages: /guid=[0-9a-f-]{36}/g },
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

/** A list row → our church: coordinates and name, else name and town, else nobody. */
export function whichChurch(row, all) {
  const n = plain(row.name).replace(/\W+/g, ' ').trim()
  const same = all.filter((c) => plain(c.name).replace(/\W+/g, ' ').trim() === n)
  const near = row.lat ? same.filter((c) => Math.abs(c.lat - row.lat) < 0.002 && Math.abs(c.lng - row.lng) < 0.002) : []
  const inTown = same.filter((c) => plain(c.town).includes(plain(row.town)) || plain(row.town).includes(plain(c.town)))
  const hit = near.length ? near : inTown
  return hit.length === 1 ? hit[0] : null
}
