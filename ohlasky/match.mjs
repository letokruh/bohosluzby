// Which church does "u sv. Jakuba", "Bohumilice" or "v Žandově" mean? Only among the churches the
// site speaks for, by stems that survive Czech endings. Two that fit equally = none.
import { plain } from './text.mjs'

const SKIP = new Set(['farni', 'filialni', 'kostel', 'kaple', 'klasterni', 'rektoratni', 'dekansky', 'arcidekansky', 'byvaly', 'poutni', 'hrbitovni', 'zamecka', 'domov', 'pro', 'seniory', 'panny', 'marie', 'svateho', 'svate', 'svaty', 'svata', 'sv', 'a', 'nad', 'pod', 'u', 'v', 've', 'na', 'apostola', 'apostolu', 'biskupa', 'mucednika', 'mucednice', 'panny', 'krtitele', 'starsiho', 'mladsiho', 'arcibiskupa', 'knezky', 'opata', 'krale', 'blahoslavene', 'mesto', 'predmesti', 'obec'])
const words = (s) => plain(s).replace(/\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean)
const stem = (w) => (w.length <= 4 ? w : w.length <= 6 ? w.slice(0, -1) : w.slice(0, -2))
const rx = (ws) => ws.map((w) => `\\b${stem(w)}[a-z]{0,4}\\b`).join('[\\s,.-]+')

// everyday words of a parish page: a village whose stem swallows one ("Kostelec" → "kostel") must be spelled closer
const COMMON = 'kostel kostela kostele kostelu kaple kapli kapla fara fare fary farni farnost mse mši svata svate svaty nedele nedeli sobota sobotu patek ctvrtek streda utery pondeli vanoce vanocni slavnost svatek narozeni panny marie marii pane hod bozi vecer rano dopoledne odpoledne stepan stepana stedry den rodina rodiny rodice zivy zivou zemrele betlem betleme pulnocni pozehnani koledy cesky cesky polsky novy rok nova nove stary stara horni dolni velky velka maly mala krest svice hrbitov skola domov senioru klaster klastera zamek zamku hrad brana ulice obec mesto rynek namesti knez otec bratr jan jana josef petr pavel'.split(' ').map((w) => plain(w))
const swallows = (re) => COMMON.some((w) => new RegExp(`^(?:${re})$`).test(w))

// feasts and mysteries a church is named after, as parishes shorten them
const MYSTERY = [[/nanebevzeti/, 'nanebevzet\\w*'], [/narozeni p/, 'narozeni (?:p\\b|panny)\\w*'], [/neposkvrn/, 'neposkvrnen\\w*'], [/navstiveni/, 'navstiven\\w*'], [/povyseni|sv\w* kriz/, '(?:povysen\\w*|svat\\w* kriz\\w*|sv\\. krize)'], [/trojice/, 'trojic\\w*'], [/promeneni/, 'promenen\\w*'], [/zvestovani/, 'zvestovan\\w*'], [/bozskeho srdce|nejsvetejsiho srdce/, 'srdce'], [/vsech svatych/, 'vsech svatych|vsem svatym'], [/ducha svateho|svateho ducha/, 'ducha svateho|sv\\w*\\.? duch\\w*'], [/bolestn/, 'bolestn\\w*'], [/snezn/, 'snezn\\w*'], [/andel/, 'andel\\w*']]

/**
 * churches: [{id, name, town}] the site speaks for; nearby: other churches around, known by town only, so that
 * "11:00 Kámen" is Kámen and not the site's own church. → [{id, re}]; id '?' = a name that fits several.
 */
export function placesFor(churches, nearby = []) {
  const own = new Set(churches.map((c) => c.id))
  const cand = [...churches, ...nearby.filter((c) => !own.has(c.id))].map((c) => {
    const [nm, ...rest] = c.name.split(',')
    const towns = [...new Set([...c.town.split(','), ...rest].map((t) => t.trim()).filter((t) => t && !/^(?:apošt|bisk|muč|opat|pann|král|jáh|kněz|pap|arcib|poust|učitel|vyzn|archand|jezu)/i.test(t)))]
    const pats = new Set()
    for (const t of towns) {
      const w = words(t.replace(/^Praha-/, '')).filter((x) => !/^\d+$/.test(x))
      if (!w.length || w.join('').length < 3) continue
      const full = swallows(rx(w)) ? w.map((x) => `\\b${x.slice(0, -1)}[a-z]{1,3}\\b`).join('[\\s,.-]+') : rx(w)
      if (!swallows(full)) pats.add(`T:${full}`)
      if (w.length > 1 && w[0].length > 4 && !SKIP.has(w[0]) && !swallows(rx([w[0]])) && !/^(?:nov|star|velk|mal|horn|doln|cesk|cerven|cern|bil|vysok|svat|zlat|kralov|usti|brod|hrad|lazn|moravsk|kamen|dlouh|pusta|krasn|dobr|rychn|frydl|jablon)/.test(w[0])) pats.add(`T:${rx([w[0]])}`)
    }
    const pn = plain(nm)
    const saint = own.has(c.id) && /\bsv(?:ateho|ate|\.)?\s+((?:[a-z]+)(?:\s+(?:nepomuck|krtitel|evangelist|z\s|bosk)[a-z]*)?)/.exec(pn)
    if (saint && !/^(?:kriz|duch|trojic)/.test(saint[1])) {
      const w = saint[1].trim().split(/\s+/)
      pats.add(`S:(?:sv\\w*\\.?|svat\\w*)\\s*${rx([w[0]])}${w[1] ? `(?:[\\s,]+(?:${stem(w[1])}\\w*))?` : ''}`)
    }
    if (own.has(c.id)) for (const [is, re] of MYSTERY) if (is.test(pn)) pats.add(`S:(?:${re})`)
    return { id: c.id, own: own.has(c.id), main: /farní|děkansk|bazilik|katedr/i.test(nm) && !/fili/i.test(nm), pats }
  })
  // who a name points to: the site's own church before a neighbour's, the parish church before a chapel; else nobody
  const owners = new Map()
  for (const c of cand) for (const p of c.pats) owners.set(p, [...(owners.get(p) ?? []), c])
  const by = new Map()
  for (const [p, all] of owners) {
    const mine = all.filter((c) => c.own)
    const o = mine.length ? mine : all
    const main = o.filter((c) => c.main)
    const id = o.length === 1 ? o[0].id : p.startsWith('T:') && main.length === 1 ? main[0].id : '?'
    by.set(id, [...(by.get(id) ?? []), p.slice(2)])
  }
  return [...by].map(([id, pats]) => ({ id, re: new RegExp(pats.join('|'), 'g') }))
}

/** Churches within `km` of any of the site's (rows with lat/lng). */
export function around(churches, all, km = 30) {
  const near = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lng - b.lng) * 71.7) <= km
  const own = new Set(churches.map((c) => c.id))
  return all.filter((c) => !own.has(c.id) && churches.some((o) => near(o, c)))
}
