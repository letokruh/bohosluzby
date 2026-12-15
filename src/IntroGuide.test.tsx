// First-run intro guide: shown once, re-openable, forceable with ?intro=1.
// Driven through <App /> so the trigger + the introSeen flag are exercised end
// to end (the guide overlays before any data loads, so no async wait is needed).
import { vi } from 'vitest'
vi.mock('./lib/supabase', () => ({ supabase: null }))
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from './App'
import type { IndexRow } from './domain/data'

const INDEX: IndexRow[] = [['1', 'kostel sv. Havla', 'Praha 1', 50.086, 14.417, 0, '50-14']]

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo | URL) => {
      const path = String(url)
      const body = path.endsWith('/data/churches.json')
        ? INDEX
        : path.endsWith('/data/version.json')
          ? { generated: '2026-07-03', churches: INDEX.length }
          : null
      return body ? new Response(JSON.stringify(body), { status: 200 }) : new Response('x', { status: 404 })
    }),
  )
}

const INTRO_SEEN_KEY = 'bohosluzby:introSeen'
const dialog = () => screen.queryByRole('dialog')

beforeEach(() => {
  localStorage.clear()
  stubFetch()
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition: vi.fn() },
    configurable: true,
  })
  window.history.replaceState(null, '', '/')
})
afterEach(() => vi.unstubAllGlobals())

describe('first-run intro guide', () => {
  it('shows on first run when the flag is absent', () => {
    render(<App />)
    expect(dialog()).toBeInTheDocument()
  })

  it('does not show when the flag is already set', () => {
    localStorage.setItem(INTRO_SEEN_KEY, '1')
    render(<App />)
    expect(dialog()).toBeNull()
  })

  it('one click closes it onto the Masses and sets the flag', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ukázat mše' }))
    expect(dialog()).toBeNull()
    expect(localStorage.getItem(INTRO_SEEN_KEY)).toBe('1')
  })

  // Walk 2026-12-06: the tour covered the times on a Bing landing; 41 of 51 town
  // landers (28 d) did nothing after the list loaded. Deep links open on the times.
  it.each(['/mesto/praha/', '/kostel/1/'])('does not open over a deep link (%s); home still gets it later', (url) => {
    window.history.replaceState(null, '', url)
    const { unmount } = render(<App />)
    expect(dialog()).toBeNull()
    expect(localStorage.getItem(INTRO_SEEN_KEY)).toBeNull()
    unmount()
    window.history.replaceState(null, '', '/')
    render(<App />)
    expect(dialog()).toBeInTheDocument()
  })

  it('?intro=1 forces it even when the flag is set', () => {
    localStorage.setItem(INTRO_SEEN_KEY, '1')
    window.history.replaceState(null, '', '/?intro=1')
    render(<App />)
    expect(dialog()).toBeInTheDocument()
  })

  // Pavol 2026-12-15: one card, says it is a one-time tip, no paging.
  it('is a single card that says it shows once, with no paging', () => {
    render(<App />)
    const d = dialog()!
    expect(within(d).getByText(/jen jednou/)).toBeInTheDocument()
    expect(within(d).getAllByRole('listitem')).toHaveLength(3)
    expect(within(d).queryByRole('button', { name: 'Další' })).toBeNull()
  })

  it('explains the coloured-vs-grey map chip', () => {
    render(<App />)
    expect(within(dialog()!).getByText(/podle vašeho výběru/i)).toBeInTheDocument()
  })
})
