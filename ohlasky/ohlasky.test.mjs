import { describe, expect, it } from 'vitest'
import { compareDay, findings } from './compare.mjs'
import { apha, bihk, doo, gotFrom, midnight, whichChurch } from './dioceses.mjs'
import { laneOf, robotsAllow, run } from './fetch.mjs'
import { placesFor } from './match.mjs'
import { yearOf } from './parse.mjs'
import { feastWindows, isDue, pagesFor, remember, schedulePages, slot } from './plan.mjs'
import { readSite } from './read.mjs'
import { report } from './report.mjs'
import { htmlToLines } from './text.mjs'

const TODAY = '2026-12-20'
const C = [
  { id: 'a', name: 'farní kostel sv. Jakuba Staršího', town: 'Dolní Lhota', lat: 49.8, lng: 15.5 },
  { id: 'b', name: 'filiální kostel sv. Anny', town: 'Kamenec', lat: 49.81, lng: 15.5 },
]
const NEAR = [{ id: 'n', name: 'farní kostel sv. Víta', town: 'Bukov', lat: 49.85, lng: 15.55 }, { id: 'k', name: 'farní kostel sv. Petra', town: 'Kostelec', lat: 49.85, lng: 15.5 }]
const read = (text, churches = C) => {
  const got = readSite({ pages: [{ url: 'https://x.cz/', text }], churches, all: [...churches, ...NEAR], today: TODAY, from: '2026-12-20', to: '2027-01-02' })
  return Object.fromEntries([...got].map(([k, v]) => [k, [...v.times.keys()].sort().join(' ') + (v.none ? ' none' : '')]))
}

describe('reading a schedule', () => {
  it('day heading, then time and church', () =>
    expect(read('Pátek 25. 12. Slavnost Narození Páně\n8:00 Dolní Lhota\n9:30 Kamenec - kostel sv. Anny')).toEqual({ 'a 2026-12-25': '08:00', 'b 2026-12-25': '09:30' }))
  it('several on one line, either order', () => {
    expect(read('Sobota 26. prosince: 8.00 hod. Kamenec, 10.30 hod. Dolní Lhota')).toEqual({ 'b 2026-12-26': '08:00', 'a 2026-12-26': '10:30' })
    expect(read('26. 12. 2026 Kamenec 8:00, Dolní Lhota 10:30')).toEqual({ 'b 2026-12-26': '08:00', 'a 2026-12-26': '10:30' })
  })
  it("a neighbour's Mass is the neighbour's, and an unknown place is nobody's", () => {
    expect(read('Pátek 25. 12.\n8:00 Bukov\n11:00 Dolní Lhota')).toEqual({ 'n 2026-12-25': '08:00', 'a 2026-12-25': '11:00' })
    expect(read('Pátek 25. 12.\n14:30')).toEqual({})
  })
  it('"kostel" is not the village of Kostelec', () => expect(read('Pátek 25. 12.\n9:00 kostel Kamenec')).toEqual({ 'b 2026-12-25': '09:00' }))
  it('midnight at the start of the 25th is 24:00 on the 24th', () => expect(read('Pátek 25. 12. 0:00 Kamenec půlnoční mše')).toEqual({ 'b 2026-12-24': '24:00' }))
  it('weekday names inside a bulletin week', () =>
    expect(read('Ohlášky 20. 12. 2026 – 27. 12. 2026\nPátek 8:00 Kamenec\nSobota 9:00 Kamenec')).toEqual({ 'b 2026-12-25': '08:00', 'b 2026-12-26': '09:00' }))
  it('a weekday that contradicts the date is last year’s page: nothing', () => expect(read('Čtvrtek 25. 12.\n8:00 Kamenec')).toEqual({}))
  it('concerts, confession and spans are not Masses; "nebude" is said as such', () => {
    expect(read('Pátek 25. 12.\n17:00 koncert Kamenec\n15:00 – 16:00 zpověď Kamenec')).toEqual({})
    expect(read('Sobota 26. 12. Kamenec mše svatá nebude')).toEqual({ 'b 2026-12-26': ' none' })
  })
  it('a table with a church in each column, and one with a date in each', () => {
    const t = (rows) => htmlToLines(`<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`).join('\n')
    expect(read(t([['', 'Dolní Lhota', 'Kamenec'], ['Pá 25. 12.', '8:00', '9:30'], ['So 26. 12.', '', '10:00']]))).toEqual({ 'a 2026-12-25': '08:00', 'b 2026-12-25': '09:30', 'b 2026-12-26': '10:00' })
    expect(read(t([['', '25. 12.', '26. 12.'], ['Dolní Lhota', '8:00', '–'], ['Kamenec', '', '9:00']]))).toEqual({ 'a 2026-12-25': '08:00', 'b 2026-12-26': '09:00' })
  })
  it('one church on the site: the place need not be written', () => expect(read('Pátek 25. 12. mše svatá v 9:00', [C[1]])).toEqual({ 'b 2026-12-25': '09:00' }))
  it('years', () => {
    expect(yearOf(1, 1, null, 5, TODAY)).toBe(2027)
    expect(yearOf(25, 12, null, 4, TODAY)).toBe(null)
    expect(yearOf(31, 2, null, null, TODAY)).toBe(null)
  })
  it('two churches of one saint: the name alone points to nobody', () => {
    const p = placesFor([{ id: '1', name: 'kostel sv. Jana', town: 'Lhotka' }, { id: '2', name: 'kaple sv. Jana', town: 'Vrbice' }])
    expect(p.find((x) => x.id === '?').re.test('u sv. jana')).toBe(true)
  })
})

describe('good manners', () => {
  it('robots.txt: the longest rule wins, our own group beats *', () => {
    expect(robotsAllow('User-agent: *\nDisallow: /admin\n', '/ohlasky').ok).toBe(true)
    expect(robotsAllow('User-agent: *\nDisallow: /\nAllow: /bohosluzby', '/bohosluzby/').ok).toBe(true)
    expect(robotsAllow('User-agent: *\nDisallow: /\n', '/').ok).toBe(false)
    expect(robotsAllow('User-agent: *\nAllow: /\n\nUser-agent: ohlasky-reader\nDisallow: /', '/', 'ohlasky-reader/0.1').ok).toBe(false)
    expect(robotsAllow('User-agent: *\nDisallow:\nCrawl-delay: 10', '/x')).toEqual({ ok: true, delay: 10 })
  })
  const server = (pages) => {
    const log = []
    return { log, fetcher: async (url, o) => {
      log.push([new URL(url).pathname, o.headers['if-none-match']])
      const p = pages[new URL(url).pathname]
      if (!p) return new Response('', { status: 404 })
      if (p.etag && o.headers['if-none-match'] === p.etag) return new Response(null, { status: 304 })
      return new Response(p.body ?? '', { status: p.status ?? 200, headers: { 'content-type': p.type ?? 'text/html', ...(p.etag ? { etag: p.etag } : {}) } })
    } }
  }
  it('robots first, then the page; an unchanged page is a 304', async () => {
    const s = server({ '/b': { body: '<p>x</p>', etag: '"1"' } })
    const seen = []
    const waits = []
    const st = await run([{ url: 'https://x.cz/b', memo: { etag: '"1"' } }], (_, r) => seen.push(r.status), { fetcher: s.fetcher, wait: async (ms) => waits.push(ms) })
    expect(s.log).toEqual([['/robots.txt', undefined], ['/b', '"1"']])
    expect(seen).toEqual(['same'])
    expect(waits).toEqual([5000])
    expect(st).toMatchObject({ requests: 2, bytes: 0 })
  })
  it('a refusal or a bot check ends the visit, a forbidden robots.txt too', async () => {
    for (const page of [{ status: 403 }, { status: 429 }, { body: '<title>Just a moment...</title>' }]) {
      const s = server({ '/1': page, '/2': { body: 'x' } })
      const seen = []
      await run([{ url: 'https://x.cz/1' }, { url: 'https://x.cz/2' }], (_, r) => seen.push(r.status), { fetcher: s.fetcher, wait: async () => {} })
      expect(seen).toEqual(['refused'])
      expect(s.log.some(([p]) => p === '/2')).toBe(false)
    }
    const s = server({ '/robots.txt': { status: 403 }, '/1': { body: 'x' } })
    await run([{ url: 'https://x.cz/1' }], () => {}, { fetcher: s.fetcher, wait: async () => {} })
    expect(s.log).toHaveLength(1)
  })
  it('never more than four pages of a site in a run; one platform is one queue', async () => {
    const s = server(Object.fromEntries('123456'.split('').map((n) => [`/${n}`, { body: n }])))
    await run('123456'.split('').map((n) => ({ url: `https://x.cz/${n}` })), () => {}, { fetcher: s.fetcher, wait: async () => {} })
    expect(s.log).toHaveLength(5)
    expect([laneOf('farnost-a.webnode.cz'), laneOf('farnost-b.webnode.cz'), laneOf('farnost-c.cz')]).toEqual(['webnode.cz', 'webnode.cz', 'farnost-c.cz'])
  })
  it('a site rests 90 days after a refusal, and is asked less when nothing changes', () => {
    expect(remember({}, { refused: 'HTTP 403' }, TODAY)).toMatchObject({ rest: '2027-03-20' })
    expect(isDue('x.cz', { rest: '2027-03-20', next: '2026-12-01' }, TODAY)).toBe(false)
    let m = remember(undefined, { changed: true, found: 3, pages: [{ url: 'u' }] }, '2026-11-02')
    expect(m.next).toBe('2026-11-09')
    m = remember(m, { changed: false, pages: m.pages }, m.next)
    expect([m.every, remember(m, { changed: false, pages: m.pages }, m.next).every, m.next]).toEqual([14, 28, '2026-11-23'])
  })
  it('first visits are spread over the week; before a feast everyone once', () => {
    const days = Array.from({ length: 7 }, (_, i) => `2026-11-${String(9 + i).padStart(2, '0')}`)
    expect(days.filter((d) => isDue('farnostlhota.cz', undefined, d))).toHaveLength(1)
    expect(slot('farnostlhota.cz')).toBeLessThan(7)
    const m = { next: '2027-01-10', seen: '2026-12-13' }
    expect(isDue('x.cz', m, '2026-12-21')).toBe(true)
    expect(isDue('x.cz', { ...m, seen: '2026-12-21' }, '2026-12-22')).toBe(false)
    expect(feastWindows(2027)[0]).toEqual(['2027-03-21', '2027-03-25'])
  })
  it('asks the page that worked, and looks for it again after two empty bulletins', () => {
    expect(pagesFor('https://x.cz', { pages: [{ url: 'https://x.cz/ohlasky' }] })).toEqual([{ url: 'https://x.cz/ohlasky' }])
    expect(pagesFor('https://x.cz', { pages: [{ url: 'https://x.cz/ohlasky' }], dry: 2 })).toEqual([{ url: 'https://x.cz', home: true }])
    const html = '<a href="/o-nas">O nás</a><a href="/ohlasky">Ohlášky</a><a href="/vanoce-2024">Vánoce 2024</a><a href="/p.jpg">bohoslužby</a><a href="https://jinde.cz/bohosluzby">B</a><a href="/b">Pořad bohoslužeb</a>'
    expect(schedulePages(html, 'https://x.cz/', 2026)).toEqual([{ url: 'https://x.cz/b' }, { url: 'https://x.cz/ohlasky' }])
  })
})

it('a site that refuses Claude by name refuses this reader too', () => {
  const txt = 'User-agent: *\nAllow: /\n\nUser-agent: ClaudeBot\nUser-agent: anthropic-ai\nDisallow: /'
  expect(robotsAllow(txt, '/ohlasky', 'ohlasky-reader/0.1').ok).toBe(false)
  expect(robotsAllow('User-agent: *\nDisallow:\n\nUser-agent: GPTBot\nDisallow: /', '/ohlasky', 'ohlasky-reader/0.1').ok).toBe(true)
  expect(robotsAllow('User-agent: *\nDisallow: /x\n\nUser-agent: ClaudeBot\nDisallow: /y', '/x', 'ohlasky-reader/0.1').ok).toBe(false)
})

describe('diocesan lists', () => {
  it('Ostrava-Opava: a row per church, a column per date', () => {
    const cell = (t) => `<td>${t.map(([h, n]) => `${h} <span class="tooltip"><span class="tooltiptext">${n}</span></span><br>`).join('') || '&nbsp;'}</td>`
    const html = `<h4>Vánoční bohoslužby 2026</h4><table><tr><th>Kostel</th><th>24. 12. 2026</th><th>1. 1. 2027</th></tr><tr><td><strong>farní kostel sv. Víta</strong><br><a href="https://m/?query=49.85,15.55">Bukov</a></td>${cell([['15:00', 'dětská'], ['24:00', '']])}${cell([])}</tr></table>`
    const [r] = doo(html)
    expect(r).toEqual({ name: 'farní kostel sv. Víta', town: 'Bukov', lat: 49.85, lng: 15.55, days: { '2026-12-24': [['15:00', 'dětská'], ['24:00', '']], '2027-01-01': [] } })
    expect(whichChurch(r, NEAR).id).toBe('n')
    expect(whichChurch({ ...r, name: 'kaple' }, NEAR)).toBe(null)
  })
  it('Hradec Králové: a card per church', () => {
    const [r] = bihk(['Farnost', 'Bukov', 'Obec/část obce', 'Bukov', 'Kostel/kaple', 'farní kostel sv. Víta', '24. 12. - Štědrý den', '21:30', '1. 1. - Nový rok', '9:00*'], 2026)
    expect(r.days).toEqual({ '2026-12-24': [['21:30', '']], '2027-01-01': [['09:00', 'poznámka v katalogu']] })
  })
})

describe('diocesan lists against the register', () => {
  const head = (n, a) => `<tr><td colspan="2"><strong>${n}</strong></td><td><address>${a}</address></td></tr>`
  const row = (d, t, w) => `<tr><td class="date">${d}</td><td class="time">${t}</td><td>${w}</td></tr>`
  const html = `<table>${head('farní kostel sv. Víta, Bukov', 'Bukov, náves')}${row('25. 12. 2026', '00:00', 'půlnoční mše sv. - Mons. Jan')}${row('25. 12. 2026', '10:00', 'mše sv.')}${row('25. 12. 2026', '16:00', 'možnost návštěvy jesliček')}</table><table>${row('25. 12. 2026', '07:00', 'mše sv., jinde')}</table>`
  it('Praha: Masses only, midnight on the 24th, and the "by hour" table belongs to nobody', () => {
    expect(apha(html)).toEqual([{ name: 'farní kostel sv. Víta, Bukov', town: 'Bukov', days: { '2026-12-24': [['24:00', '']], '2026-12-25': [['10:00', '']] } }])
    expect(whichChurch(apha(html)[0], NEAR).id).toBe('n')
  })
  it('three ways to write midnight are one (Bolatice, Broumov, Chotěboř 2026)', () => {
    expect([midnight('2026-12-25', '00:00'), midnight('2026-12-24', '00:00'), midnight('2026-12-24', '23:59')]).toEqual(Array(3).fill(['2026-12-24', '24:00']))
    expect(midnight('2026-12-24', '16:00')).toEqual(['2026-12-24', '16:00'])
  })
  it('a blank is not a "no", and a programme for children is not a Mass', () => {
    const rows = [{ name: 'farní kostel sv. Víta', town: 'Bukov', days: { '2026-12-24': [['15:00', 'bohoslužba slova'], ['22:00', '']], '2026-12-26': [] } }]
    const { got, lost } = gotFrom([...rows, { name: 'neznámý kostel', town: 'Nikde', days: {} }], NEAR, 'https://d.cz')
    expect([...got.get('n 2026-12-24').times.keys()]).toEqual(['22:00'])
    expect(got.has('n 2026-12-26')).toBe(false)
    expect(lost).toEqual(['Nikde, neznámý kostel'])
  })
})

describe('against the register', () => {
  const entry = { u: '2019-01-01', s: [['5', '18:00', 'česky', 0, 'mše sv.', '']], x: [] }
  const page = (times, none = false) => ({ times: new Map(times.map((t) => [t, { kind: 'mse', url: 'https://x.cz/o', line: 'za + Jana Nováka' }])), none, url: 'https://x.cz/o' })
  it('confirms only when both say the same', () => {
    const v = (p) => compareDay({ entry, page: p, date: '2026-12-25' }).verdict
    expect([v(page(['18:00'])), v(page(['09:00'])), v(page([], true)), v(undefined), v(page([]))]).toEqual(['potvrzeno', 'jinak', 'neni', 'nevime', 'nevime'])
    expect(compareDay({ entry, page: page(['09:00']), date: '2026-12-26' }).verdict).toBe('navic')
    const span = { ...entry, x: [['2026-12-26', '16:00 - 17:00', 'česky', 0, 'mše sv.', '']] }
    expect(compareDay({ entry: span, page: page(['16:00']), date: '2026-12-26' })).toMatchObject({ verdict: 'potvrzeno', register: ['16:00'] })
  })
  it('a finding and the report carry no text of the page: intentions name people', () => {
    const items = findings({ got: new Map([['5a 2026-12-25', page(['09:00'])]]), churches: [{ id: '5a', name: 'kostel', town: 'Lhota' }], entries: { '5a': entry }, dates: ['2026-12-25'] })
    const text = JSON.stringify(items) + report({ items }, TODAY)
    expect(text).not.toMatch(/Nov[aá]k/)
    expect(text).toContain('Diecéze ostravsko-opavská')
    expect(items[0]).toMatchObject({ verdict: 'jinak', register: ['18:00'], page: ['09:00'], url: 'https://x.cz/o' })
  })
})
