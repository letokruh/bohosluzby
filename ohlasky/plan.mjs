// When to ask whom. Every site has its own memory: which page carries the schedule, whether it changed,
// when to come back. A site that rarely changes is asked rarely; before a feast everyone once more.
import { easterSunday } from '../src/domain/liturgical.ts'

const DAY = 86_400_000
const add = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10)
/** 0–6, stable per host: spreads the week's sites over seven days. */
export const slot = (host) => [...host].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 7

/** The windows in which parishes publish feast times: one extra visit in each. [from, to] */
export function feastWindows(year) {
  const e = easterSunday(year)
  const easter = `${year}-${String(e.month).padStart(2, '0')}-${String(e.day).padStart(2, '0')}`
  return [[add(easter, -7), add(easter, -3)], [`${year}-10-29`, `${year}-10-31`], [`${year}-12-20`, `${year}-12-23`]]
}

export function isDue(host, memo, today) {
  if (memo?.rest && memo.rest > today) return false
  if (!memo?.next) return new Date(today).getUTCDay() === slot(host) // first visit: its day of the week
  if (memo.next <= today) return true
  return feastWindows(Number(today.slice(0, 4))).some(([a, b]) => today >= a && today <= b && (memo.seen ?? '') < a)
}

/** What to ask on this visit: the pages that worked; the home page only to find them (again). */
export const pagesFor = (home, memo) => (memo?.pages?.length && (memo.dry ?? 0) < 2 ? memo.pages : [{ url: home, home: true }])

/** Memory after a visit. result: {refused, changed, found, pages}. Rests: 7 days → 14 → 28 while nothing changes. */
export function remember(memo, result, today) {
  if (result.refused) return { ...memo, seen: today, rest: add(today, 90), why: result.refused, next: add(today, 90) }
  if (result.error) return { ...memo, seen: today, fails: (memo?.fails ?? 0) + 1, next: add(today, Math.min(28, 7 * 2 ** (memo?.fails ?? 0))) }
  const every = result.changed ? 7 : Math.min(28, (memo?.every ?? 7) * 2)
  const m = { seen: today, every, next: add(today, every), pages: result.pages, dry: result.changed ? (result.found ? 0 : (memo?.dry ?? 0) + 1) : (memo?.dry ?? 0) }
  return m
}

const SCORE = [[9, /vanoc|velikon|svatecn|dusick/], [8, /porad.?bohosluz|bohosluz/], [7, /ohlask/], [5, /kalendar|rozpis|poradni/], [3, /aktual|oznamen/]]
/** Links on a home page worth one request each, best first; old years and pictures never. */
export function schedulePages(html, base, year, max = 3) {
  const best = new Map()
  for (const m of html.matchAll(/<a\b[^>]*?href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u
    try {
      u = new URL(m[1].replace(/&amp;/g, '&'), base)
    } catch {
      continue
    }
    if (u.hostname.replace(/^www\./, '') !== new URL(base).hostname.replace(/^www\./, '') || !/^https?:/.test(u.protocol)) continue
    if (/\.(?:jpe?g|png|gif|webp|docx?|xlsx?|zip|mp[34])$/i.test(u.pathname)) continue
    const k = `${decodeURI2(u.pathname)} ${m[2].replace(/<[^>]+>/g, ' ')}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const years = [...k.matchAll(/20\d\d/g)].map((y) => Number(y[0]))
    if (years.length && Math.max(...years) < year) continue
    const s = SCORE.find(([, re]) => re.test(k))?.[0] ?? 0
    if (s) best.set(u.href, Math.max(s + (years.includes(year) ? 1 : 0), best.get(u.href) ?? 0))
  }
  return [...best].sort((a, b) => b[1] - a[1]).slice(0, max).map(([url]) => ({ url }))
}
const decodeURI2 = (s) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
