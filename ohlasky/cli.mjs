// node --experimental-strip-types ohlasky/cli.mjs plan   [--today YYYY-MM-DD]     what today's run would ask (no requests)
// node --experimental-strip-types ohlasky/cli.mjs run    [--max 150] [--host x]   ask the sites that are due, remember, write findings
// node --experimental-strip-types ohlasky/cli.mjs dioceses [--only praha]          the diocesan feast lists first: a few requests, whole dioceses
// node --experimental-strip-types ohlasky/cli.mjs report                           findings.json → docs/ohlasky-nalezy.md, by diocese
// Nothing here changes the app's data: findings are questions, data/corrections.json takes answers.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findings } from './compare.mjs'
import { DIOCESES, gotFrom, rowsOf } from './dioceses.mjs'
import { hostOf, LIMITS, run } from './fetch.mjs'
import { isDue, pagesFor, remember, schedulePages } from './plan.mjs'
import { readSite } from './read.mjs'
import { report } from './report.mjs'
import { cleanLines, htmlToLines } from './text.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const DATA = join(HERE, '../public/data')
const json = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d)
const save = (f, v) => writeFileSync(f, `${JSON.stringify(v, null, 1)}\n`)
const STATE = join(HERE, 'state.json')
const FOUND = join(HERE, 'findings.json')
const ABOUT = 'Published times vs. register, next nine days. "potvrzeno" = both agree. Everything else is a question for a person, not a correction.'
/** Hosts that are not a parish's own site: never asked. */
const NOT_A_SITE = /(?:^|\.)(?:facebook\.com|instagram\.com|youtube\.com|google\.com|cirkev\.cz|wikipedia\.org|apha\.cz|biskupstvi\.cz|bihk\.cz|doo\.cz|ado\.cz|dltm\.cz|bip\.cz|bcb\.cz)$/

export function sites(all, blocked, optOut) {
  const no = new Set([...blocked, ...optOut])
  const by = new Map()
  for (const c of all) {
    const h = hostOf(c.www ?? '')
    if (!h || no.has(h) || NOT_A_SITE.test(h)) continue
    if (!by.has(h)) by.set(h, { host: h, home: c.www, churches: [] })
    by.get(h).churches.push(c)
  }
  return [...by.values()]
}

export function linesOf(body, type) {
  if (/pdf/.test(type) || body.subarray(0, 4).toString() === '%PDF') {
    const dir = mkdtempSync(join(tmpdir(), 'ohl-'))
    try {
      writeFileSync(join(dir, 'a.pdf'), body)
      return cleanLines(execFileSync('pdftotext', ['-layout', join(dir, 'a.pdf'), '-'], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 20_000 }).toString())
    } catch {
      return []
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  if (!/html|xml|text/.test(type)) return []
  const cs = /charset=["']?([\w-]+)/i.exec(type + body.subarray(0, 3000).toString('latin1'))?.[1] ?? 'utf-8'
  let dec
  try {
    dec = new TextDecoder(cs)
  } catch {
    dec = new TextDecoder('utf-8')
  }
  return htmlToLines(dec.decode(body))
}

/** The diocesan lists: one page, or an index and its deaneries, one request at a time. */
export async function readDioceses(list, { today, all, entries, dates, ask = run }) {
  const items = []
  for (const d of list) {
    const rows = []
    let more = []
    let why = ''
    const take = (_, r) => {
      if (r.status !== 'changed') { why = r.why ?? r.status; return }
      const html = r.body.toString('utf8')
      if (d.pages) more.push(...[...new Set(html.match(d.pages) ?? [])].map((u) => new URL(u.replace(/&amp;/g, '&'), r.url).href))
      rows.push(...rowsOf(d, html, today).map((x) => ({ ...x, url: r.url })))
    }
    const limits = { ...LIMITS, perHost: 40, hosts: 1 }
    const robots = new Map()
    const total = await ask([{ url: d.url, memo: {} }], take, { limits, robots })
    const pages = [...new Set(more)].filter((u) => u !== d.url)
    more = []
    if (pages.length) await ask(pages.map((url) => ({ url, memo: {} })), take, { limits, robots })
    const { got, lost } = gotFrom(rows, all, d.url)
    const churches = all.filter((c) => dates.some((x) => got.has(`${c.id} ${x}`)))
    const found = findings({ got, churches, entries, dates }).map((f) => ({ ...f, host: hostOf(d.url), list: d.name, seen: today }))
    items.push(...found)
    const n = (v) => found.filter((f) => f.verdict === v).length
    console.log(`${d.name}: ${total.requests + pages.length} requests, ${rows.length} rows, ${lost.length} not matched; same ${n('potvrzeno')}, different ${n('jinak')}, missing here ${n('navic')}${why ? `; trouble: ${why}` : ''}`)
  }
  return items
}

async function main() {
  const args = process.argv.slice(2)
  const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
  const today = arg('--today', new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Prague' }))
  const all = json(join(DATA, 'churches.json')).map(([id, name, town, lat, lng, , cell, www]) => ({ id, name, town, lat, lng, cell, www }))
  if (args[0] === 'report') return writeFileSync(join(HERE, '../docs/ohlasky-nalezy.md'), report(json(FOUND, { items: [] }), today))
  const entries = {}
  for (const f of readdirSync(join(DATA, 'services'))) Object.assign(entries, json(join(DATA, 'services', f)))
  const dates = Array.from({ length: 9 }, (_, i) => new Date(Date.parse(today) + i * 86_400_000).toISOString().slice(0, 10))
  if (args[0] === 'dioceses') {
    const which = DIOCESES.filter((d) => d.reader && (!arg('--only') || d.id === arg('--only')))
    const fresh = await readDioceses(which, { today, all, entries, dates })
    const read = new Set(which.map((d) => hostOf(d.url)))
    save(FOUND, { about: ABOUT, items: [...json(FOUND, { items: [] }).items.filter((i) => i.date >= today && !read.has(i.host)), ...fresh] })
    return
  }
  const state = json(STATE, { about: 'What each parish site told us last time: which page has the schedule and whether it changed. No page text is kept.', optOut: [], sites: {} })
  const blocked = json(join(HERE, '../data/pass-blocked.json')).sites.map((s) => hostOf(s.site))
  const list = sites(all, blocked, state.optOut)
  const only = arg('--host')
  const file = arg('--hosts') // a JSON list: a one-off sweep, due or not (resting sites stay out)
  const wanted = file ? new Set(json(file, [])) : null
  const due = list.filter((s) => (wanted ? wanted.has(s.host) && !(state.sites[s.host]?.rest > today) : only ? s.host === only : isDue(s.host, state.sites[s.host], today))).slice(0, Number(arg('--max', 150)))
  if (args[0] !== 'run') {
    const known = list.filter((s) => state.sites[s.host]?.pages?.length).length
    console.log(`${list.length} sites, ${known} with a known schedule page; due ${today}: ${due.length}, at most ${due.length * LIMITS.perHost} pages`)
    return
  }
  const visits = new Map(due.map((s) => [s.host, { site: s, pages: [], keep: [], refused: null, error: true, changed: false }]))
  const onResult = (job, r) => {
    const v = visits.get(job.host)
    if (r.status === 'refused') v.refused = r.why
    if (r.status === 'same' || r.status === 'changed') v.error = false
    if (r.status === 'same') v.keep.push(job.page)
    if (r.status !== 'changed') return
    v.changed = true
    const page = { url: job.url, etag: r.etag, modified: r.modified, hash: r.hash }
    if (job.page.home) v.next = schedulePages(r.body.toString('utf8'), r.url, Number(today.slice(0, 4)))
    v.pages.push({ page, url: job.url, lines: linesOf(r.body, r.type) })
  }
  const jobsFor = (s, pages) => pages.map((page) => ({ url: page.url, memo: page, page, host: s.host }))
  const robots = new Map() // asked once per host and run
  const total = await run(due.flatMap((s) => jobsFor(s, pagesFor(s.home, state.sites[s.host]))), onResult, { robots })
  // first visit (or a lost page): one more round, only the links that look like a schedule
  const second = await run([...visits.values()].filter((v) => v.next?.length && !v.refused).flatMap((v) => jobsFor(v.site, v.next)), onResult, { robots })
  for (const k of Object.keys(total)) total[k] += second[k]
  const items = json(FOUND, { items: [] }).items.filter((i) => i.date >= today && !visits.get(i.host)?.changed)
  for (const [host, v] of visits) {
    const got = v.pages.length ? readSite({ pages: v.pages, churches: v.site.churches, all, today, from: dates[0], to: dates.at(-1) }) : new Map()
    const useful = new Set([...got.values()].flatMap((d) => [d.url, ...[...d.times.values()].map((t) => t.url)]))
    state.sites[host] = remember(state.sites[host], { refused: v.refused, error: v.error, changed: v.changed, found: got.size, pages: [...v.keep, ...v.pages.filter((p) => useful.has(p.url)).map((p) => p.page)] }, today)
    for (const f of findings({ got, churches: v.site.churches, entries, dates })) items.push({ ...f, host, seen: today })
  }
  save(STATE, state)
  save(FOUND, { about: ABOUT, items })
  console.log(total, `${items.length} findings`)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
