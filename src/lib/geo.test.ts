import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { logError, track } from '../analytics'
import { getCurrentPosition } from './geo'

vi.mock('../analytics', () => ({ logError: vi.fn(), track: vi.fn() }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(track).mockClear()
  vi.mocked(logError).mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const stubGeo = (impl: (ok: (p: unknown) => void, err: (e: unknown) => void) => void) =>
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition: vi.fn(impl) },
    configurable: true,
  })

it('resolves coordinates when the browser answers', async () => {
  stubGeo((ok) => ok({ coords: { latitude: 50.1, longitude: 14.4 } }))
  await expect(getCurrentPosition()).resolves.toEqual({ coords: { lat: 50.1, lng: 14.4 } })
})

it('reports denial with its reason', async () => {
  stubGeo((_ok, err) => err({ code: 1 }))
  await expect(getCurrentPosition()).resolves.toEqual({ coords: null, error: 'denied' })
})

it('OS location services off → unavailable (its own guidance)', async () => {
  stubGeo((_ok, err) => err({ code: 2 }))
  await expect(getCurrentPosition()).resolves.toEqual({ coords: null, error: 'unavailable' })
})

it('permission-prompt limbo: no callback ever → null at the hard deadline, no hang', async () => {
  stubGeo(() => {
    /* dismissed prompt / OS location off: the API never calls back */
  })
  const p = getCurrentPosition()
  await vi.advanceTimersByTimeAsync(10_000)
  await expect(p).resolves.toEqual({ coords: null, error: 'deadline' })
})

const stubPermissions = (state: string) =>
  Object.defineProperty(navigator, 'permissions', {
    value: { query: vi.fn(async () => ({ state })) },
    configurable: true,
  })

it('getPermissionState reads the Permissions API without prompting', async () => {
  const { getPermissionState } = await import('./geo')
  stubPermissions('denied')
  await expect(getPermissionState()).resolves.toBe('denied')
  stubPermissions('granted')
  await expect(getPermissionState()).resolves.toBe('granted')
  stubPermissions('prompt')
  await expect(getPermissionState()).resolves.toBe('prompt')
})

it('getPermissionState degrades to unknown without the API', async () => {
  const { getPermissionState } = await import('./geo')
  Object.defineProperty(navigator, 'permissions', { value: undefined, configurable: true })
  await expect(getPermissionState()).resolves.toBe('unknown')
})

// The late window. iOS delivers a coarse fix in ~10–12 s; the UI deadline
// (10 s) used to win the race and the real fix was thrown away — 12 of 14
// native visitors in Aug–Oct 2026 logged geo_deadline (docs/EVOLVE.md).
it('a fix that lands after the deadline still arrives — via onLate, not thrown away', async () => {
  stubGeo((ok) => {
    setTimeout(() => ok({ coords: { latitude: 50.1, longitude: 14.4 } }), 11_000)
  })
  const onLate = vi.fn()
  const p = getCurrentPosition({ deadlineMs: 10_000, onLate })
  await vi.advanceTimersByTimeAsync(10_000)
  await expect(p).resolves.toEqual({ coords: null, error: 'deadline' })
  expect(onLate).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(onLate).toHaveBeenCalledTimes(1)
  expect(onLate).toHaveBeenCalledWith({ coords: { lat: 50.1, lng: 14.4 } })
  // measured, so the next evolve run can see how many deadlines recover
  expect(track).toHaveBeenCalledWith('key_action', expect.objectContaining({ action: 'geo_late', ms: 11_000 }))
})

it('a fix in time never calls onLate', async () => {
  stubGeo((ok) => ok({ coords: { latitude: 50.1, longitude: 14.4 } }))
  const onLate = vi.fn()
  await expect(getCurrentPosition({ onLate })).resolves.toEqual({ coords: { lat: 50.1, lng: 14.4 } })
  await vi.advanceTimersByTimeAsync(120_000)
  expect(onLate).not.toHaveBeenCalled()
})

it('the late window closes: a read that never answers ends with one final deadline', async () => {
  stubGeo(() => {
    /* dismissed prompt: no callback, ever */
  })
  const onLate = vi.fn()
  const p = getCurrentPosition({ deadlineMs: 10_000, lateWindowMs: 60_000, onLate })
  await vi.advanceTimersByTimeAsync(10_000)
  await p
  await vi.advanceTimersByTimeAsync(49_000)
  expect(onLate).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(onLate).toHaveBeenCalledTimes(1)
  expect(onLate).toHaveBeenCalledWith({ coords: null, error: 'deadline' })
  await vi.advanceTimersByTimeAsync(120_000)
  expect(onLate).toHaveBeenCalledTimes(1)
})

it('a late failure is passed on (the caller stops "locating…"), reported once', async () => {
  stubGeo((_ok, err) => {
    setTimeout(() => err({ code: 3 }), 15_000)
  })
  const onLate = vi.fn()
  const p = getCurrentPosition({ deadlineMs: 10_000, onLate })
  await vi.advanceTimersByTimeAsync(15_000)
  await p
  expect(onLate).toHaveBeenCalledWith({ coords: null, error: 'timeout' })
  expect(track).toHaveBeenCalledTimes(1)
  expect(track).toHaveBeenCalledWith('key_action', expect.objectContaining({ action: 'geo_fail', reason: 'timeout' }))
})

it('the read itself waits longer than the UI deadline, so a slow fix has room to land', async () => {
  const getCurrent = vi.fn()
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: getCurrent }, configurable: true })
  void getCurrentPosition({ deadlineMs: 10_000 })
  await vi.advanceTimersByTimeAsync(0)
  const opts = getCurrent.mock.calls[0][2] as PositionOptions
  expect(opts.timeout).toBeGreaterThanOrEqual(25_000)
})

it('Android "Approximate only" counts as granted: coarse is all a low-accuracy fix needs', async () => {
  vi.useRealTimers()
  vi.resetModules()
  const perm = { location: 'denied', coarseLocation: 'granted' }
  const Geolocation = {
    checkPermissions: vi.fn(async () => perm),
    requestPermissions: vi.fn(async () => perm),
    getCurrentPosition: vi.fn(async () => ({ coords: { latitude: 49.2, longitude: 16.6 } })),
  }
  vi.doMock('./native', () => ({ isNative: true }))
  vi.doMock('@capacitor/geolocation', () => ({ Geolocation }))
  try {
    const geo = await import('./geo')
    await expect(geo.getPermissionState()).resolves.toBe('granted')
    await expect(geo.getCurrentPosition()).resolves.toEqual({ coords: { lat: 49.2, lng: 16.6 } })
    expect(Geolocation.requestPermissions).not.toHaveBeenCalled() // no re-prompt
  } finally {
    vi.doUnmock('./native')
    vi.doUnmock('@capacitor/geolocation')
    vi.resetModules()
  }
})

// Telemetry 2026-12-06: all 9 native visitors who logged geo_deadline got their list
// (the late fix arrived). Logged at the deadline, every slow fix read as an error.
// With a late window, geo_deadline is an error only if nothing ever arrives.
it('a deadline that a late fix rescues logs no error', async () => {
  stubGeo((ok) => {
    setTimeout(() => ok({ coords: { latitude: 50.1, longitude: 14.4 } }), 11_000)
  })
  const p = getCurrentPosition({ deadlineMs: 10_000, onLate: vi.fn() })
  await vi.advanceTimersByTimeAsync(10_000)
  await p
  await vi.advanceTimersByTimeAsync(5_000)
  expect(logError).not.toHaveBeenCalled()
})

// Telemetry 2026-12-30: every geo_deadline / geo_timeout visitor in 28 days either had
// the list already (last known position) or was shown the town picker with guidance;
// 18 of 20 then got a list. These are outcomes of the phone and the reader's choice, so
// they go out as key_action geo_fail, not as `error` — the error rate is for our faults.
const geoFail = (reason: string) =>
  expect(track).toHaveBeenCalledWith('key_action', expect.objectContaining({ action: 'geo_fail', reason }))

it('a deadline with no late fix reports geo_fail once, when the window closes — not an error', async () => {
  stubGeo(() => {})
  const p = getCurrentPosition({ deadlineMs: 10_000, lateWindowMs: 60_000, onLate: vi.fn() })
  await vi.advanceTimersByTimeAsync(10_000)
  await p
  expect(track).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(50_000)
  expect(track).toHaveBeenCalledTimes(1)
  geoFail('deadline')
  expect(logError).not.toHaveBeenCalled()
})

it('without a late window a deadline is reported at once', async () => {
  stubGeo(() => {})
  const p = getCurrentPosition({ deadlineMs: 10_000 })
  await vi.advanceTimersByTimeAsync(10_000)
  await p
  geoFail('deadline')
  expect(logError).not.toHaveBeenCalled()
})

it('a refused permission and a browser timeout are outcomes, not errors', async () => {
  stubGeo((_ok, err) => err({ code: 1 }))
  await getCurrentPosition()
  geoFail('denied')
  stubGeo((_ok, err) => err({ code: 3 }))
  await getCurrentPosition()
  geoFail('timeout')
  expect(logError).not.toHaveBeenCalled()
})

// The native plugin rejects with a code (OS-PLUG-GLOC-00NN). iOS says "Location services
// are not enabled." — no "disabled" in it, so services-off read as a timeout before.
async function nativeRead(rejection: unknown) {
  vi.useRealTimers()
  vi.resetModules()
  const perm = { location: 'granted', coarseLocation: 'granted' }
  const Geolocation = {
    checkPermissions: vi.fn(async () => perm),
    requestPermissions: vi.fn(async () => perm),
    getCurrentPosition: vi.fn(async () => {
      throw rejection
    }),
  }
  vi.doMock('./native', () => ({ isNative: true }))
  vi.doMock('@capacitor/geolocation', () => ({ Geolocation }))
  vi.doMock('../analytics', () => ({ logError, track }))
  try {
    const geo = await import('./geo')
    return await geo.getCurrentPosition()
  } finally {
    vi.doUnmock('./native')
    vi.doUnmock('@capacitor/geolocation')
    vi.resetModules()
  }
}

it('native: location services off (iOS and Android wording) → unavailable', async () => {
  const off = { code: 'OS-PLUG-GLOC-0007', message: 'Location services are not enabled.' }
  await expect(nativeRead(off)).resolves.toEqual({ coords: null, error: 'unavailable' })
  const both = { code: 'OS-PLUG-GLOC-0017', message: 'Unable to retrieve location because device has both Network and Location turned off.' }
  await expect(nativeRead(both)).resolves.toEqual({ coords: null, error: 'unavailable' })
  expect(logError).not.toHaveBeenCalled()
})

it('native: the plugin timing out is an outcome; a plugin fault stays an error', async () => {
  const slow = { code: 'OS-PLUG-GLOC-0010', message: 'Could not obtain location in time.' }
  await expect(nativeRead(slow)).resolves.toEqual({ coords: null, error: 'timeout' })
  expect(logError).not.toHaveBeenCalled()
  const fault = { code: 'OS-PLUG-GLOC-0015', message: 'Google Play Services error.' }
  await expect(nativeRead(fault)).resolves.toEqual({ coords: null, error: 'timeout' })
  expect(logError).toHaveBeenCalledWith(fault, expect.objectContaining({ where: 'geolocation', code: 'OS-PLUG-GLOC-0015' }))
})
