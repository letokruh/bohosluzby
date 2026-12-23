// The seasonal pill on the map (Pavol, 4 Dec 2026: "add roráty to the map"): with a view on,
// a chip is a church's next service the view keeps over its days (the list's rule), and a
// church without one is a faded dot, as under any filter.
import { vi } from 'vitest'
vi.mock('./lib/supabase', () => ({ supabase: null }))
vi.mock('./lib/flags', () => ({ WITNESS_ENABLED: false }))
import { render, waitFor } from '@testing-library/react'
import MapView from './MapView'
import type { Church } from './domain/data'
import { NO_FILTERS } from './domain/filters'
import { parseViews } from './domain/views'
import viewsJson from '../public/data/views.json'

const roraty = parseViews(viewsJson).find((v) => v.id === 'roraty')!
const at = (id: string, lng: number): Church => ({ id, name: `kostel ${id}`, city: 'Praha 1', lat: 50.086, lng, barrierFree: false, cell: '50-14' })
const A = at('1', 14.417)
const B = at('2', 14.45)
// A: roráty Mon–Sat 6:30 in Advent, and an 18:00 every day; B: only the 18:00
const SHARD = {
  '1': { u: '2026-06-01', p: '', pa: '', c: [], s: [['123456', '06:30', 'česky', 0, 'rorátní mše sv.', 'v adventu'], ['1234567', '18:00', 'česky', 0, 'mše sv.', '']] },
  '2': { u: '2026-06-01', p: '', pa: '', c: [], s: [['1234567', '18:00', 'česky', 0, 'mše sv.', '']] },
}

describe('MapView with a seasonal view (roráty)', () => {
  const props = {
    origin: { lat: A.lat, lng: A.lng },
    churches: [A, B],
    filters: NO_FILTERS,
    cas: null,
    day: 'now' as const,
    onOpen: () => {},
    onNavigate: () => {},
  }
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(393)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(SHARD), { status: 200 })))
    vi.useFakeTimers({ toFake: ['Date'] })
    // Fri 4 Dec 2026, 10:00 Prague: today's 6:30 is past, the next roráty is Sat 6:30
    vi.setSystemTime(new Date('2026-12-04T09:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  const chips = (c: HTMLElement) => [...c.querySelectorAll('.map-chip')].map((e) => e.textContent)

  it('without the view: both churches show their 18:00', async () => {
    const { container } = render(<MapView {...props} now={new Date()} />)
    await waitFor(() => expect(chips(container)).toEqual(['18:00', '18:00']))
  })

  it('with roráty on: only the roráty church has a chip, at its next roráty; the other is a dot', async () => {
    const { container } = render(<MapView {...props} view={roraty} now={new Date()} />)
    await waitFor(() => expect(chips(container)).toEqual(['so 6:30']))
    expect(container.querySelectorAll('.map-dot--faded')).toHaveLength(1)
  })

  it('a roráty chip is not greyed as "another day": the view is a week by design', async () => {
    const { container } = render(<MapView {...props} view={roraty} now={new Date()} />)
    await waitFor(() => expect(chips(container)).toEqual(['so 6:30']))
    expect(container.querySelector('.map-chip--otherday')).toBeNull()
  })

  it('with roráty on, the legend has no "another day" row: no chip is grey', async () => {
    const { container } = render(<MapView {...props} view={roraty} now={new Date()} onToggleOtherDay={() => {}} />)
    await waitFor(() => expect(chips(container)).toEqual(['so 6:30']))
    expect(container.querySelector('.map-legend')?.textContent).not.toMatch(/jiný den/)
  })

  // Pavol, 4 Dec 2026 (TestFlight b99): a group said 7 where one church had roráty
  it('with roráty on, a group counts only the churches that have a chip', async () => {
    const near = (id: string, d: number): Church => ({ ...at(id, 14.417 + d), lat: 50.086 + d })
    const shard = { ...SHARD, '3': SHARD['2'], '4': SHARD['2'] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(shard), { status: 200 })))
    const churches = [A, near('2', 0.0004), near('3', 0.0008), near('4', 0.0012)]
    const off = render(<MapView {...props} churches={churches} now={new Date()} />)
    // without the view the four stack into one group of 4
    await waitFor(() => expect(off.container.querySelector('.map-stack')?.textContent).toMatch(/4/))
    off.unmount()
    const { container } = render(<MapView {...props} churches={churches} view={roraty} now={new Date()} />)
    // with it, the one roráty church is its own chip: no stack, no count
    await waitFor(() => expect(chips(container)).toEqual(['so 6:30']))
    expect(container.querySelector('.map-stack')).toBeNull()
  })
})


// Pavol, 23 Dec 2026: with Vánoce on, a chapel with Christmas Eve Masses at 16:00 and 24:00
// showed "thu 16:00" alone, as if it had no půlnoční. The +N counts what the view keeps that day.
describe('MapView with Vánoce on: a church with more Christmas Masses that day says so', () => {
  const vanoce = parseViews(viewsJson).find((v) => v.id === 'vanoce')!
  const C = at('9', 14.417)
  const X = (d: string, h: string, note: string) => [d, h, 'česky', 0, 'mše sv.', note]
  // a morning Advent Mass (not the view's), 16:00 and 24:00 on the 24th, two on the 25th
  const shard = {
    '9': {
      u: '2026-12-01', p: '', pa: '', c: [], s: [],
      x: [
        X('2026-12-24', '07:00', 'rorátní'),
        X('2026-12-24', '16:00', 'štědrovečerní, pro děti'),
        X('2026-12-24', '24:00', 'půlnoční'),
        X('2026-12-25', '09:00', 'slavnost Narození Páně'),
        X('2026-12-25', '11:00', 'slavnost Narození Páně'),
      ],
    },
  }
  const props = { origin: { lat: C.lat, lng: C.lng }, churches: [C], filters: NO_FILTERS, cas: null, day: 'now' as const, view: vanoce, onOpen: () => {}, onNavigate: () => {} }
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(393)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(shard), { status: 200 })))
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-23T21:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  const chip = (c: HTMLElement) => c.querySelector('.map-chip') as HTMLElement | null

  it('16:00 and 24:00 on the 24th: "čt 16:00+1", the 25th is not counted', async () => {
    const { container } = render(<MapView {...props} now={new Date()} />)
    await waitFor(() => expect(chip(container)?.textContent).toBe('čt 16:00+1'))
  })

  it('the last one that day has no count: "24:00" after the 16:00 has begun', async () => {
    vi.setSystemTime(new Date('2026-12-24T17:00:00Z'))
    const { container } = render(<MapView {...props} now={new Date()} />)
    await waitFor(() => expect(chip(container)?.textContent).toBe('24:00'))
  })

  it('a tap opens on the Mass the chip shows, not the morning one the view leaves out', async () => {
    const { container } = render(<MapView {...props} now={new Date()} />)
    await waitFor(() => expect(chip(container)).not.toBeNull())
    chip(container)!.click()
    await waitFor(() => expect(container.querySelector('.map-pop-row--next .map-pop-time')?.textContent).toBe('16:00'))
    expect([...container.querySelectorAll('.map-pop-time')].map((e) => e.textContent)).toContain('24:00')
    // what the view leaves out is dimmed, like any row a filter excludes
    expect([...container.querySelectorAll('.map-pop-row--off .map-pop-time')].map((e) => e.textContent)).toEqual(['07:00'])
  })
})
