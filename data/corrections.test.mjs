// Sourced corrections (data/corrections.json) must really land in the committed
// shards and in what the feast pages print: a correction that silently fails
// (a typo'd id, a weekly row whose note degrades to "uncertain") would leave
// the wrong time on the busiest weekend of the year.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyCorrections, applyStanding, exceptDate, expandCorrections, feastDays, loadCorrections, loadStanding, dropSuperseded, dropTakenWww, ESTIMATE, oneMidnight, sundayEstimates } from './corrections.mjs'
import { normUrls } from './extract.mjs'
import { servicesOn } from '../src/domain/feast.ts'
import { isEstimate, noteUncertain } from '../src/domain/notes.ts'

const entry = () => ({
  u: '2015-01-01', p: '', pa: '', c: [],
  s: [['17', '18:00', 'česky', 0, 'mše sv.', ''], ['1', '07:00', 'česky', 0, 'mše sv.', 've školním roce.']],
})

describe('expandCorrections', () => {
  // roráty: one notice names weekdays over four Advent weeks — one entry, ~20 dates
  const src = { id: 'a', church: 'k', town: 't', add: [['06:30', 'mše sv.', 'roráty']], source: 'https://f.cz/ohlasky', source_date: 'ohlášky 22. 11. 2026', quote: 'roráty po–pá v 6:30', checked: '2026-11-23' }

  it('a from/to/days entry becomes one dated entry per matching day, sources kept', () => {
    const out = expandCorrections([{ ...src, from: '2026-11-30', to: '2026-12-06', days: '135' }])
    expect(out.map((c) => c.date)).toEqual(['2026-11-30', '2026-12-02', '2026-12-04'])
    for (const c of out) {
      expect(c).toMatchObject({ id: 'a', source: src.source, source_date: src.source_date, quote: src.quote, add: src.add })
      expect(c).not.toHaveProperty('from')
      expect(c).not.toHaveProperty('days')
    }
  })

  it('except removes named dates (8 Dec, a parish’s own gap); dates lists them outright', () => {
    const out = expandCorrections([{ ...src, from: '2026-12-07', to: '2026-12-11', days: '12345', except: ['2026-12-08'] }])
    expect(out.map((c) => c.date)).toEqual(['2026-12-07', '2026-12-09', '2026-12-10', '2026-12-11'])
    expect(expandCorrections([{ ...src, dates: ['2026-12-05', '2026-12-12'] }]).map((c) => c.date)).toEqual(['2026-12-05', '2026-12-12'])
  })

  it('plain dated entries pass through unchanged', () => {
    const one = { ...src, date: '2026-11-02' }
    expect(expandCorrections([one])).toEqual([one])
  })

  it('refuses a range it cannot read rather than silently adding nothing', () => {
    expect(() => expandCorrections([{ ...src, from: '2026-12-01', days: '135' }])).toThrow(/a k/)
    expect(() => expandCorrections([{ ...src, from: '2026-12-01', to: '2026-11-30', days: '1' }])).toThrow(/a k/)
    expect(() => expandCorrections([{ ...src, from: '2026-12-01', to: '2026-12-03', days: '8' }])).toThrow(/a k/)
    expect(() => expandCorrections([{ ...src, from: '2026-12-01', to: '2026-12-03', days: '6' }])).toThrow(/no date/)
  })
})

describe('applyCorrections', () => {
  // Týn, 22 Nov: the parish notice confirms the roráty the registry already lists
  // (út, so 7:00 "v adventu"). A dated copy would show the same Mass twice in the app.
  it('adds nothing when a weekly row already runs that day at that time; reports it as confirmed', () => {
    const shards = { c: { a: { u: '2016-09-06', p: '', pa: '', c: [], s: [['26', '07:00', 'česky', 0, 'rorátní mše sv.', 'v adventu']] } } }
    const r = applyCorrections(shards, expandCorrections([{ id: 'a', from: '2026-12-01', to: '2026-12-05', days: '26', add: [['07:00', 'mše sv.', 'roráty']], source: 'https://x.cz', source_date: 'ohlášky' }]), '2026-11-22')
    expect(shards.c.a.x).toBeUndefined()
    expect(r.confirmed).toEqual(['a 2026-12-01 =07:00', 'a 2026-12-05 =07:00'])
    expect(r.missing).toEqual([])
  })

  // the app's "roráty" view (Pavol, 22 Nov: option B) must find these too: a confirmed
  // roráty is marked on the entry as `r` [date, time, note]; other confirmations aren't
  it('marks a confirmed roráty as r: [date, time, note]; a confirmed ordinary Mass is not marked', () => {
    const shards = { c: { a: { u: '2016-09-06', p: '', pa: '', c: [], s: [['1234', '06:45', 'česky', 0, 'mše sv.', '']] } } }
    applyCorrections(shards, [
      { id: 'a', date: '2026-11-30', add: [['06:45', 'mše sv.', 'roráty']], source: 'https://x.cz', source_date: 'o' },
      { id: 'a', date: '2026-12-01', add: [['06:45', 'mše sv.']], source: 'https://x.cz', source_date: 'o' },
    ], '2026-11-22')
    expect(shards.c.a.r).toEqual([['2026-11-30', '06:45', 'roráty']])
    applyCorrections(shards, [{ id: 'a', date: '2026-11-30', add: [['06:45', 'mše sv.', 'roráty']], source: 'https://x.cz', source_date: 'o' }], '2026-11-22')
    expect(shards.c.a.r).toHaveLength(1) // idempotent
  })

  it('still adds the dated row when the weekly row does not run that day (its note excludes it)', () => {
    const shards = { c: { a: { u: '2016-09-06', p: '', pa: '', c: [], s: [['2', '07:00', 'česky', 0, 'mše sv.', 'kromě adventu']] } } }
    applyCorrections(shards, [{ id: 'a', date: '2026-12-01', add: [['07:00', 'mše sv.', 'roráty']], source: 'https://x.cz', source_date: 'o' }], '2026-11-22')
    expect(shards.c.a.x).toEqual([['2026-12-01', '07:00', 'česky', 0, 'mše sv.', 'roráty']])
  })

  // Christmas pass, 14 Dec 2026: the registry already lists some Christmas Masses as dated rows
  // ("s koledami"). The notice's Mass name must reach that row, or the Vánoce view (which finds
  // rows by půlnoční/štědrovečerní/…) misses the Mass; the registry's note stays after it.
  it('a notice for a dated row the registry already has puts its Mass name first, keeps the registry note, once', () => {
    const shards = { c: { a: { u: '2026-11-01', p: '', pa: '', c: [], s: [], x: [['2026-12-24', '22:00', 'česky', 0, 'mše sv.', 's koledami'], ['2026-12-25', '9:00', 'česky', 0, 'mše svatá', '']] } } }
    const fix = [
      { id: 'a', date: '2026-12-24', add: [['22:00', 'mše sv.', 'vigilie']], source: 'https://x.cz', source_date: 'o' },
      { id: 'a', date: '2026-12-25', add: [['09:00', 'mše sv.', 'slavnost Narození Páně']], source: 'https://x.cz', source_date: 'o' },
    ]
    applyCorrections(shards, fix, '2026-12-14')
    expect(shards.c.a.x).toEqual([
      ['2026-12-24', '22:00', 'česky', 0, 'mše sv.', 'vigilie, s koledami'],
      ['2026-12-25', '9:00', 'česky', 0, 'mše svatá', 'slavnost Narození Páně'],
    ])
    applyCorrections(shards, fix, '2026-12-14')
    expect(shards.c.a.x[0][5]).toBe('vigilie, s koledami') // idempotent
  })

  // Christmas pass day 2 (20 Dec 2026): Olomouc sv. Michal has a weekly Saturday 9:00 AND a
  // dated "Vánoce" row on 26 Dec at 9:00. The notice matched the weekly row first, so the dated
  // row (the one the app shows on that day) kept "Vánoce" alone and the Vánoce view missed it.
  it('a dated row at that time wins over a weekly row: the Mass name goes onto the dated row', () => {
    const shards = { c: { a: { u: '2026-11-01', p: '', pa: '', c: [], s: [['67', '09:00', '', 0, '', '']], x: [['2026-12-26', '09:00', '', 0, '', 'Vánoce']] } } }
    const fix = [{ id: 'a', date: '2026-12-26', add: [['09:00', 'mše sv.', 'svátek sv. Štěpána']], source: 'https://x.cz', source_date: 'o' }]
    const { confirmed } = applyCorrections(shards, fix, '2026-12-20')
    expect(shards.c.a.x).toEqual([['2026-12-26', '09:00', '', 0, '', 'svátek sv. Štěpána, Vánoce']])
    expect(confirmed).toEqual([])
  })

  it('adds a dated one-off and drops a weekly Mass on that date only', () => {
    const shards = { c: { a: entry() } }
    const { applied, missing } = applyCorrections(
      shards,
      [{ id: 'a', date: '2026-11-02', add: [['17:00', 'mše sv.']], drop: ['18:00', '07:00'] }],
      '2026-10-29',
    )
    expect(missing).toEqual([])
    expect(applied).toHaveLength(3)
    const e = shards.c.a
    expect(e.s[0][5]).toBe('kromě 2. 11. 2026')
    expect(e.s[1][5]).toBe('ve školním roce, kromě 2. 11. 2026')
    expect(servicesOn(e, '2026-11-02').map((s) => s.time)).toEqual(['17:00'])
    expect(servicesOn(e, '2026-11-09').map((s) => s.time)).toEqual(['07:00', '18:00'])
    expect(servicesOn(e, '2026-11-01').map((s) => s.time)).toEqual(['18:00'])
  })
  it('is idempotent and reports what it cannot place', () => {
    const shards = { c: { a: entry() } }
    const fix = [{ id: 'a', date: '2026-11-02', add: [['17:00', 'mše sv.']], drop: ['18:00'] }]
    applyCorrections(shards, fix, '2026-10-29')
    const once = JSON.stringify(shards)
    applyCorrections(shards, fix, '2026-10-29')
    expect(JSON.stringify(shards)).toBe(once)
    const r = applyCorrections(shards, [{ id: 'zz', date: '2026-11-02' }, { id: 'a', date: '2026-11-02', drop: ['09:00'] }], '2026-10-29')
    expect(r.missing).toHaveLength(2)
  })
  it('skips past dates', () => {
    const shards = { c: { a: entry() } }
    expect(applyCorrections(shards, [{ id: 'a', date: '2026-11-02', drop: ['18:00'] }], '2026-11-03').applied).toEqual([])
  })
})

// not new URL(…, import.meta.url): Vite rewrites that pattern as an asset URL
const DATA = `${dirname(dirname(fileURLToPath(import.meta.url)))}/public/data`

describe('applyStanding', () => {
  // Stará Bělá (feedback #34): the registry's Sunday 10:00 is two years old; the parish's own
  // notices say 7:30 and 9:00 every Sunday since September
  const index = () => [['a', 'k', 't', 0, 0, 0, 'c', '']]
  const shards = () => ({ c: { a: { u: '2024-04-15', p: '', pa: '', c: [['email', 'f@f.cz']], s: [
    ['7', '10:00', '', 0, '', 'kromě 1. 11. 2026'], ['67', '18:00', '', 0, '', ''], ['7', '09:30', '', 0, 'zpověď', ''], ['1', '06:55', '', 0, '', ''],
  ] } } })
  const fix = { id: 'a', days: '7', set: [['07:30', 'mše sv.'], ['09:00', 'mše sv.']] }

  it("replaces the registry's rows on those days, keeps the other days of a shared row and confession", () => {
    const sh = shards()
    applyStanding(index(), sh, [fix])
    expect(sh.c.a.s).toEqual([
      ['6', '18:00', '', 0, '', ''], ['7', '09:30', '', 0, 'zpověď', ''], ['1', '06:55', '', 0, '', ''],
      ['7', '07:30', 'česky', 0, 'mše sv.', ''], ['7', '09:00', 'česky', 0, 'mše sv.', ''],
    ])
    expect(servicesOn(sh.c.a, '2026-12-13').filter((s) => s.type !== 'zpověď').map((s) => s.time)).toEqual(['07:30', '09:00'])
  })
  it('is idempotent', () => {
    const sh = shards()
    applyStanding(index(), sh, [fix])
    const once = JSON.stringify(sh)
    applyStanding(index(), sh, [fix])
    expect(JSON.stringify(sh)).toBe(once)
  })
  it('sets a website the registry lacks on the index row and the contacts (Emauzy, feedback #35)', () => {
    const ix = index(), sh = shards()
    const r = applyStanding(ix, sh, [{ id: 'a', www: 'https://opatstvi-emauzy.cz/bohosluzby/' }, { id: 'zz', www: 'https://x.cz' }])
    expect(ix[0][7]).toBe('https://opatstvi-emauzy.cz/bohosluzby/')
    expect(sh.c.a.c).toEqual([['www', 'https://opatstvi-emauzy.cz/bohosluzby/'], ['email', 'f@f.cz']])
    expect(r.missing).toEqual(['zz (not in the dataset)'])
  })
  it('marks the entry with the days the parish page covers, its check date and source (f), for the source line', () => {
    const sh = shards()
    applyStanding(index(), sh, [{ ...fix, checked: '2026-12-11', source: 'https://f.cz/ohlasky.pdf' }])
    expect(sh.c.a.f).toEqual(['7', '2026-12-11', 'https://f.cz/ohlasky.pdf'])
  })
  // Emauzy (feedback 11 Dec): the parish page gives the whole week, Greek-Catholic liturgies included
  it('week replaces every weekly row but confession with the parish’s own, rite and language kept', () => {
    const sh = shards()
    const week = [['1234567', '10:00', 'česky', 0, 'mše sv.', ''], ['7', '07:45', 'ukrajinsky', 1, 'sv. liturgie', '']]
    applyStanding(index(), sh, [{ id: 'a', week, checked: '2026-12-11', source: 'https://opatstvi-emauzy.cz/bohosluzby/' }])
    expect(sh.c.a.s).toEqual([['7', '09:30', '', 0, 'zpověď', ''], ...week])
    expect(sh.c.a.f).toEqual(['1234567', '2026-12-11', 'https://opatstvi-emauzy.cz/bohosluzby/'])
    const once = JSON.stringify(sh)
    applyStanding(index(), sh, [{ id: 'a', week, checked: '2026-12-11', source: 'https://opatstvi-emauzy.cz/bohosluzby/' }])
    expect(JSON.stringify(sh)).toBe(once)
  })
})

describe('normUrls', () => {
  it('keeps every site a registry field lists, so a dead first one can give way to the next', () => {
    expect(normUrls('http://www.farnostbrod.cz, https://www.farnostcbrod.cz')).toEqual(['http://www.farnostbrod.cz', 'https://www.farnostcbrod.cz'])
    expect(normUrls('http:\\\\www.a.cz; http:/b.cz nonsense')).toEqual(['http://www.a.cz', 'http://b.cz'])
    expect(normUrls(null)).toEqual([])
  })
})

describe('the committed data carries every standing correction', () => {
  const DATA = `${dirname(dirname(fileURLToPath(import.meta.url)))}/public/data`
  const index = JSON.parse(readFileSync(`${DATA}/churches.json`, 'utf8'))
  for (const c of loadStanding()) {
    it(`${c.id} (${c.church})`, () => {
      expect(c.source, 'every correction names its source').toMatch(/^https?:\/\//)
      const row = index.find((r) => r[0] === c.id)
      expect(row).toBeTruthy()
      const e = JSON.parse(readFileSync(`${DATA}/services/${row[6]}.json`, 'utf8'))[c.id]
      if (c.www) expect(row[7]).toBe(c.www)
      if (c.week) expect(e.s.filter((r) => !/zpov/i.test(r[4]))).toEqual(c.week)
      if (c.days || c.week) expect(e.f?.[1]).toBe(c.checked)
      if (c.days)
        for (const d of c.days) {
          const rows = e.s.filter((r) => r[0].includes(d) && !/zpov/i.test(r[4])).map((r) => r[1])
          expect(rows.sort()).toEqual(c.set.map(([t]) => t).sort())
        }
    })
  }
})

describe('the committed data carries every correction', () => {
  const index = JSON.parse(readFileSync(`${DATA}/churches.json`, 'utf8'))
  const cellOf = new Map(index.map((r) => [r[0], r[6]]))
  const shard = (cell) => JSON.parse(readFileSync(`${DATA}/services/${cell}.json`, 'utf8'))
  const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5)
  it('the log parses', () => expect(Array.isArray(loadCorrections())).toBe(true))
  // the transform skips corrections dated before its run (applyCorrections), so a fresh
  // refresh no longer carries last month's; check what was due when the data was built
  // (the 3 Nov and 4 Dec refreshes failed here on the 2 Nov rows)
  const built = JSON.parse(readFileSync(`${DATA}/version.json`, 'utf8')).generated
  for (const c of loadCorrections().filter((c) => c.date >= built)) {
    it(`${c.id} ${c.date} (${c.church})`, () => {
      expect(c.source, 'every correction names its source').toMatch(/^https?:\/\//)
      const e = shard(cellOf.get(c.id))[c.id]
      expect(e).toBeTruthy()
      const day = servicesOn(e, c.date)
      const shown = day.map((s) => toMin(s.time))
      for (const [t] of c.add ?? []) expect(shown).toContain(toMin(t))
      for (const t of c.drop ?? []) {
        // same hour, other service (a "Mass" that is a bohoslužba slova): one row, of the added type
        const swap = (c.add ?? []).find(([a]) => a === t)
        if (swap) expect(day.filter((s) => toMin(s.time) === toMin(t)).map((s) => s.type)).toEqual([swap[1]])
        else expect(shown).not.toContain(toMin(t))
      }
      const dow = String(new Date(`${c.date}T12:00:00Z`).getUTCDay() || 7)
      for (const t of c.drop ?? [])
        for (const r of e.s.filter((r) => r[0].includes(dow) && toMin(r[1]) === toMin(t) && !/zpov/i.test(r[4])))
          expect(r[5]).toContain(exceptDate(c.date))
    })
  }
})

// Pavol, 23 Dec 2026: "list masses that take place and don't list those that don't". Parish notices
// that Christmas: a regular weekly Mass was held in 3 of 58 cases on Christmas Eve from 15:00, 25 of
// 111 on the 25th, 30 of 86 on the 26th. Dated rows replace the weekly ones, unless a notice confirms.
describe('dropSuperseded: Christmas times replace the weekly ones', () => {
  const S = (days, time, note = '', type = 'mše sv.') => [days, time, 'česky', 0, type, note]
  const X = (date, time, type = 'mše sv.', note = '') => [date, time, 'česky', 0, type, note]
  const run = (e, today = '2026-12-23') => {
    const shards = { c: { a: { s: [], ...e } } }
    const dropped = dropSuperseded(shards, today)
    return { notes: shards.c.a.s.map((r) => r[5]), dropped, shards }
  }
  it('Nový Hradec Králové: a Mass whose note mentions the Betlémské světlo is still a Mass', () => {
    const e = { s: [S('3425', '18:30', '', '')], x: [X('2026-12-25', '08:30', '', 'slavnost Narození Páně, Vánoce, Betlémské světlo: 10-12h')] }
    expect(run(e).notes[0]).toContain('kromě 25. 12. 2026')
    // a Greek-Catholic row goes only for a dated Mass, so it shows which notes count as one
    const row = (note) => run({ s: [['5', '18:30', 'česky', 1, '', '']], x: [X('2026-12-25', '10:00', '', note)] }).notes[0]
    expect(row('vánoce, mše svatá a zpívání u jesliček')).toContain('kromě 25. 12. 2026')
    expect(row('vánoce, bohoslužba slova s Českou mší vánoční J. J. Ryby')).toBe('')
    expect(row('Vánoce, otevřený betlém')).toBe('')
    expect(row('vánoce, mezi 14.00-16.00 rozdávání Betlémského světla')).toBe('')
  })
  it('Petrovice: 16:30 and 24:00 are dated, so the Thursday 18:00 is not held on the 24th', () => {
    const { notes, dropped } = run({ s: [S('4', '18:00')], x: [X('2026-12-24', '16:30'), X('2026-12-24', '24:00')] })
    expect(notes).toEqual(['kromě 24. 12. 2026'])
    expect(dropped).toEqual(['a 2026-12-24 18:00'])
  })
  it('keeps a weekly Mass that a notice confirms, or that is dated at the same time', () => {
    expect(run({ s: [S('5', '18:00'), S('5', '09:00')], x: [X('2026-12-25', '10:30'), X('2026-12-25', '9:00 - 10:00')], r: [['2026-12-25', '18:00', 'slavnost Narození Páně']] }).dropped).toEqual([])
  })
  it('the morning of the 24th is still Advent: untouched', () => {
    expect(run({ s: [S('4', '07:00')], x: [X('2026-12-24', '16:00')] }).dropped).toEqual([])
  })
  it('Christmas Eve from 15:00 needs a dated time even where the parish announced nothing; the 25th does not', () => {
    expect(run({ s: [S('45', '18:00')] }).dropped).toEqual(['a 2026-12-24 18:00'])
  })
  it('a Greek-Catholic liturgy on Christmas Eve stays unless the church has a dated one', () => {
    const greek = ['4', '17:00', 'česky', 1, 'sv. liturgie', '']
    expect(run({ s: [[...greek]] }).dropped).toEqual([])
    expect(run({ s: [[...greek]], x: [X('2026-12-24', '15:00', 'sv. liturgie')] }).dropped).toHaveLength(1)
  })
  it('only a dated Mass replaces a Mass: not a concert or a bohoslužba slova, and adoration stays', () => {
    expect(run({ s: [['5', '18:00', 'česky', 1, 'sv. liturgie', '']], x: [X('2026-12-25', '15:00', 'duchovní koncert'), X('2026-12-25', '16:00', '', 'Vánoce, bohoslužba slova')] }).dropped).toEqual([])
    expect(run({ s: [S('5', '17:00', '', 'adorace')], x: [X('2026-12-25', '09:00')] }).dropped).toEqual([])
  })
  it('New Year: a dated Mass replaces the weekly ones on 31 Dec and 1 Jan, also when run on the day', () => {
    const e = () => ({ s: [S('45', '07:00'), S('45', '18:00')], x: [X('2026-12-31', '16:00'), X('2027-01-01', '09:00')] })
    const four = ['a 2026-12-31 07:00', 'a 2026-12-31 18:00', 'a 2027-01-01 07:00', 'a 2027-01-01 18:00']
    expect(run(e(), '2026-12-29').dropped).toEqual(four)
    expect(run(e(), '2027-01-01').dropped).toEqual(four.slice(2))
    expect(run(e(), '2027-01-02').dropped).toEqual([])
  })
  it('New Year: nothing announced, or only a Mass at midnight on the 31st, leaves the weekly ones', () => {
    expect(run({ s: [S('45', '18:00')] }, '2026-12-29').dropped).toEqual([])
    expect(run({ s: [S('4', '18:00')], x: [X('2026-12-31', '23:00')] }, '2026-12-29').dropped).toEqual([])
  })
  it('knows the days of one season across the year end', () => {
    expect(feastDays('2026-12-26').map((d) => [d.iso, d.dow])).toEqual([['2026-12-26', '6'], ['2026-12-31', '4'], ['2027-01-01', '5']])
    expect(feastDays('2027-01-01').map((d) => d.iso)).toEqual(['2027-01-01'])
    expect([feastDays('2027-01-02'), feastDays('2026-11-30')]).toEqual([[], []])
  })
  it('keeps the note, runs twice without change, and does nothing outside December', () => {
    const { notes, shards } = run({ s: [S('5', '18:00', 'mimo červenec až srpen')], x: [X('2026-12-25', '09:00')] })
    expect(notes).toEqual(['mimo červenec až srpen, kromě 25. 12. 2026'])
    expect(dropSuperseded(shards, '2026-12-23')).toEqual([])
    expect(run({ s: [S('5', '18:00')], x: [X('2026-12-25', '09:00')] }, '2026-10-01').dropped).toEqual([])
  })
})

describe('oneMidnight: every midnight Mass is filed last on Christmas Eve', () => {
  const e = (...x) => ({ s: [], x: x.map(([d, t]) => [`2026-12-${d}`, t, '', 0, '', 'Vánoce']) })
  const times = (entry) => entry.x.map((r) => `${r[0].slice(8)} ${r[1]}`)
  it('moves 25 Dec 00:00 and 24 Dec 23:59, keeps one of two, and changes nothing the second time', () => {
    const shards = { c: { a: e([24, '16:00'], [25, '00:00'], [25, '10:00']), b: e([24, '23:59']), c: e([24, '22:00'], [24, '24:00'], [25, '00:00']), d: e([26, '00:00'], [31, '23:59']) } }
    expect(oneMidnight(shards)).toHaveLength(3)
    expect(Object.values(shards.c).map(times)).toEqual([['24 16:00', '24 24:00', '25 10:00'], ['24 24:00'], ['24 22:00', '24 24:00'], ['26 00:00', '31 23:59']])
    expect(oneMidnight(shards)).toEqual([])
  })
  it('the committed data has no midnight Mass left under another name', () => {
    // "24 Dec 00:00" is removed by a notice, and a refresh run later skips past notices
    const { generated } = JSON.parse(readFileSync(`${DATA}/version.json`, 'utf8'))
    const wrong = readdirSync(`${DATA}/services`).flatMap((f) =>
      Object.entries(JSON.parse(readFileSync(`${DATA}/services/${f}`, 'utf8'))).flatMap(([id, x]) =>
        (x.x ?? []).filter((r) => (r[0].endsWith('-12-25') && /^0?0:00/.test(r[1])) || (r[0].endsWith('-12-24') && (r[1] === '23:59' || (r[0] >= generated && /^0?0:00/.test(r[1]))))).map((r) => `${id} ${r[0]} ${r[1]}`)),
    )
    expect(wrong).toEqual([])
  })
})

describe('taken-over parish addresses', () => {
  it('unlinks the church, keeps other contacts and other churches', () => {
    const index = [['a', '', '', 0, 0, 0, 'c', 'http://www.farnostbrod.cz'], ['b', '', '', 0, 0, 0, 'c', 'https://jina.cz']]
    const shards = { c: { a: { c: [['www', 'http://www.farnostbrod.cz'], ['tel', '123']] }, b: { c: [['www', 'https://jina.cz']] } } }
    expect(dropTakenWww(index, shards, ['farnostbrod.cz'])).toEqual(['a'])
    expect([index[0][7], index[1][7], shards.c.a.c, shards.c.b.c]).toEqual(['', 'https://jina.cz', [['tel', '123']], [['www', 'https://jina.cz']]])
  })
  it('no committed church links to one', () => {
    const hosts = JSON.parse(readFileSync(`${DATA}/../../data/corrections.json`, 'utf8')).taken_www.map((t) => t.host)
    const all = readFileSync(`${DATA}/churches.json`, 'utf8') + readdirSync(`${DATA}/services`).map((f) => readFileSync(`${DATA}/services/${f}`, 'utf8')).join('')
    expect(hosts.filter((h) => all.includes(h))).toEqual([])
  })
})

// Pavol, 24 Dec 2026: "yes to unconfirmed Sunday times" where nobody could confirm the weekday Mass
describe('sundayEstimates: an unconfirmed 25/26 Dec or 1 Jan shows the Sunday times, marked', () => {
  const S = (days, time, note = '', type = 'mše sv.', greek = 0) => [days, time, 'česky', greek, type, note]
  const run = (e, settled = [], today = '2026-12-24') => {
    const shards = { c: { a: { s: [], ...e } } }
    const out = sundayEstimates(shards, new Set(settled), today)
    return { out, e: shards.c.a, shards }
  }
  const church = () => ({ s: [S('5', '18:00'), S('7', '08:00'), S('7', '10:30', 'pro děti')] })
  const NY = ['a 2027-01-01 08:00', 'a 2027-01-01 10:30'] // the same church has no New Year time either
  it('Friday 18:00 gives way to the Sunday 8:00 and 10:30 on the 25th; the 26th has no weekday Mass and stays empty', () => {
    const { out, e } = run(church())
    expect(out).toEqual(['a 2026-12-25 08:00', 'a 2026-12-25 10:30', ...NY])
    expect(e.x.at(-1)[5]).toBe(`slavnost Matky Boží, Panny Marie, ${ESTIMATE}`)
    expect(servicesOn(e, '2026-12-25').map((s) => [s.time, s.uncertain, s.extra])).toEqual([['08:00', true, false], ['10:30', true, false]])
    expect(e.x[0][5]).toBe(`slavnost Narození Páně, ${ESTIMATE}`)
  })
  it('every app version prints the note as a warning, and the code knows an estimate', () => {
    expect(noteUncertain(`svátek sv. Štěpána, ${ESTIMATE}`)).toBe(true)
    expect([isEstimate(ESTIMATE), isEstimate('jako v neděli'), isEstimate(undefined)]).toEqual([true, false, false])
  })
  it('a notice, a registry date, a confirmed time or the parish page beats it', () => {
    expect(run(church(), ['a 2026-12-25']).out).toEqual(NY)
    expect(run({ ...church(), x: [['2026-12-25', '09:00', '', 0, '', 'Vánoce']] }).out).toEqual(NY)
    expect(run({ ...church(), r: [['2026-12-25', '18:00', 'slavnost Narození Páně']] }).out).toEqual(NY)
    expect(run({ ...church(), x: [['2027-01-01', '09:00', '', 0, '', 'Vánoce']] }, [], '2026-12-28').out).toEqual([])
    expect(run({ ...church(), f: ['1234567', '2026-12-12', 'https://x.cz'] }).out).toEqual([])
  })
  it('leaves alone: no Sunday Mass, Greek-Catholic, a summer-only Sunday, other seasons', () => {
    expect(run({ s: [S('6', '18:00')] }).out).toEqual([])
    expect(run({ s: [S('5', '18:00', '', 'sv. liturgie', 1), S('7', '09:00', '', 'sv. liturgie', 1)] }).out).toEqual([])
    expect(run({ s: [S('5', '18:00'), S('7', '09:00', 'letní čas')] }).out).toEqual([])
    expect(run(church(), [], '2026-11-24').out).toEqual([])
    expect(run({ s: [S('5', '07:00'), S('5', '18:00', 'nepravidelně, jen slavnosti'), S('7', '08:45')] }).out).toEqual([])
  })
  it('running again gives the same data; a notice that comes later removes it', () => {
    const { shards, e } = run(church())
    const once = JSON.stringify(shards)
    sundayEstimates(shards, new Set(), '2026-12-24')
    expect(JSON.stringify(shards)).toBe(once)
    sundayEstimates(shards, new Set(['a 2026-12-25', 'a 2027-01-01']), '2026-12-24')
    expect(e.x).toEqual([])
  })
  it('1 Jan: a Sunday Mass held only on the first Sunday of the month is no estimate; after New Year all are gone', () => {
    const { shards, e } = run({ s: [S('5', '18:00'), S('7', '08:00'), S('7', '15:00', '1x za měsíc, 1. neděle v měsíci')] }, [], '2026-12-28')
    expect(e.x.map((r) => r[1])).toEqual(['08:00'])
    sundayEstimates(shards, new Set(), '2027-01-02')
    expect(e.x).toEqual([])
  })
})

// bulletins name the people a Mass is offered for; the log is public, so a quote says "[úmysl]" instead
it('no quote carries a Mass intention with a name', () => {
  const NAMED = /(?:za|Za)\s+(?:[†+]|\p{L}*\s*(?:rodin|manžel|zemřel|živ))[^…;|]{0,40}\p{Lu}\p{Ll}+(?:u|a|ovu|ovy|ou)\b/u
  const named = loadCorrections().filter((c) => c.date >= '2026-12-22' && NAMED.test(c.quote ?? '')).map((c) => c.quote)
  expect(named).toEqual([])
})
