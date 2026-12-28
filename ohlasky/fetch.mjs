// Asking parish websites, politely. Small sites on shared hosting, run by volunteers:
//  · robots.txt is honoured; a refusal (401/403/429/451, a bot check) ends it: the site rests for 90 days
//  · one request at a time per host, 5 s apart; hosts that share a server IP or a platform count as one
//  · "has it changed?" first: ETag / Last-Modified, so an unchanged page costs a few hundred bytes
//  · at most `perHost` requests per host per run, a size cap, no images, no scripts, no retries within a run
//  · an honest name (OHLASKY_UA) and an opt-out list (sources.json › optOut)
import { createHash } from 'node:crypto'

export const LIMITS = { gapMs: 5000, perHost: 4, hosts: Number(process.env.OHLASKY_LANES) || 6, maxBytes: 3_000_000, timeoutMs: 20_000, restDays: 90 }
const UA = process.env.OHLASKY_UA || 'ohlasky-reader/0.1'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const hostOf = (u) => {
  try {
    return new URL(u).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}
/** Sites on one platform share one queue: 60 webnode parishes are one server farm, not 60 neighbours. */
export const laneOf = (host) => {
  const p = host.split('.')
  const base = p.slice(-2).join('.')
  return p.length > 2 && ['webnode.cz', 'farnost.cz', 'estranky.cz', 'wz.cz', 'dpv.cz', 'rkf.cz', 'signaly.cz', 'webnode.page'].includes(base) ? base : host
}

const CLAUDE = /^(?:claude[\w-]*|anthropic[\w-]*)$/
const CLAUDE_LINE = /^[ \t]*user-agent[ \t]*:[ \t]*(?:claude[\w-]*|anthropic[\w-]*)[ \t]*$/gim
/** robots.txt → may `ua` read `path`? Longest matching rule wins (RFC 9309); no file = yes. */
export function robotsAllow(txt, path, ua = UA) {
  const name = ua.toLowerCase().split('/')[0]
  const groups = []
  let cur = null
  for (const raw of (txt ?? '').split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow|crawl-delay)\s*:\s*(.*?)\s*(?:#.*)?$/i.exec(raw)
    if (!m) continue
    const k = m[1].toLowerCase()
    if (k === 'user-agent') {
      if (!cur || cur.rules.length || cur.delay !== undefined) groups.push((cur = { agents: [], rules: [] }))
      cur.agents.push(m[2].toLowerCase())
    } else if (cur) {
      if (k === 'crawl-delay') cur.delay = Number(m[2]) || 0
      else cur.rules.push([k === 'allow', m[2]])
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && a && name.includes(a)))
  // a site that turns Claude away by name turns this reader away too, whatever it calls itself: Claude reads its findings
  const claude = groups.filter((g) => g.agents.some((a) => CLAUDE.test(a)))
  if (claude.length && !mine.length && name !== 'claude') {
    const r = robotsAllow(txt.replace(CLAUDE_LINE, 'user-agent: claude'), path, 'claude/1')
    if (!r.ok) return r
  }
  const use = mine.length ? mine : groups.filter((g) => g.agents.includes('*'))
  let best = [true, -1]
  for (const [ok, pat] of use.flatMap((g) => g.rules)) {
    if (!pat) continue
    const re = new RegExp(`^${pat.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$|\$$/, '$')}`)
    if (re.test(path) && (pat.length > best[1] || (pat.length === best[1] && ok))) best = [ok, pat.length]
  }
  return { ok: best[0], delay: Math.max(0, ...use.map((g) => g.delay ?? 0)) }
}

const WALL = /just a moment\.\.\.|cf-mitigated|challenge-platform|captcha|ddos-guard|access denied/i
const REFUSED = new Set([401, 403, 429, 451])

/** fetch → {status: 'changed'|'same'|'refused'|'error', body?, etag, modified, hash, bytes} */
export async function ask(url, memo = {}, { fetcher = fetch } = {}) {
  const headers = { 'user-agent': UA, accept: 'text/html,application/pdf;q=0.9,text/calendar;q=0.9', 'accept-language': 'cs' }
  if (memo.etag) headers['if-none-match'] = memo.etag
  if (memo.modified) headers['if-modified-since'] = memo.modified
  try {
    const r = await fetcher(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(LIMITS.timeoutMs) })
    if (r.status === 304) return { status: 'same', bytes: 0 }
    if (REFUSED.has(r.status)) return { status: 'refused', why: `HTTP ${r.status}` }
    if (!r.ok) return { status: 'error', why: `HTTP ${r.status}` }
    if (Number(r.headers.get('content-length') ?? 0) > LIMITS.maxBytes) return { status: 'error', why: 'too large' }
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length > LIMITS.maxBytes) return { status: 'error', why: 'too large' }
    const type = r.headers.get('content-type') ?? ''
    if (/html/.test(type) && buf.length < 60_000 && WALL.test(buf.toString('latin1').slice(0, 6000))) return { status: 'refused', why: 'bot check' }
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16)
    return { status: memo.hash === hash ? 'same' : 'changed', url: r.url, type, body: buf, bytes: buf.length, hash, etag: r.headers.get('etag') ?? undefined, modified: r.headers.get('last-modified') ?? undefined }
  } catch (e) {
    return { status: 'error', why: e.cause?.code ?? e.name }
  }
}

/** jobs: [{url, memo}] → onResult(job, result). One lane per server, politely spaced; robots first. */
export async function run(jobs, onResult, { fetcher = fetch, limits = LIMITS, wait = sleep, log = () => {}, robots = new Map() } = {}) {
  const lanes = new Map()
  for (const j of jobs) {
    const l = laneOf(hostOf(j.url))
    if (l) lanes.set(l, [...(lanes.get(l) ?? []), j])
  }
  const queue = [...lanes.values()]
  const stats = { requests: 0, bytes: 0, same: 0, changed: 0, refused: 0, error: 0, robots: 0 }
  const lane = async (list) => {
    const count = new Map()
    const stopped = new Set()
    let first = true
    const paced = async (url, memo, extra = 0) => {
      if (!first) await wait(Math.max(limits.gapMs, extra * 1000))
      first = false
      stats.requests++
      return ask(url, memo, { fetcher })
    }
    for (const j of list) {
      const h = hostOf(j.url)
      if (stopped.has(h) || (count.get(h) ?? 0) >= limits.perHost) continue
      const u = new URL(j.url)
      if (!robots.has(h)) {
        const r = await paced(`${u.origin}/robots.txt`)
        robots.set(h, r.status === 'changed' && !/html/.test(r.type ?? '') ? r.body.toString('utf8') : r.status === 'refused' ? null : '')
      }
      // a robots.txt we are refused is a refusal
      const rule = robots.get(h) === null ? { ok: false, delay: 0 } : robotsAllow(robots.get(h), u.pathname + u.search)
      if (!rule.ok) {
        stats.robots++
        onResult(j, { status: 'refused', why: 'robots.txt' })
        continue
      }
      count.set(h, (count.get(h) ?? 0) + 1)
      const r = await paced(j.url, j.memo, Math.min(rule.delay, 30))
      stats[r.status]++
      stats.bytes += r.bytes ?? 0
      if (r.status === 'refused') stopped.add(h)
      onResult(j, r)
      log(r.status, j.url)
    }
  }
  await Promise.all(Array.from({ length: limits.hosts }, async () => {
    while (queue.length) await lane(queue.shift())
  }))
  return stats
}
