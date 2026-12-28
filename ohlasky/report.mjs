// findings.json → a list a diocese can act on: what the register says, what the parish says, where.
const DIOCESE = { 1: 'Arcidiecéze pražská', 2: 'Diecéze litoměřická', 3: 'Diecéze královéhradecká', 4: 'Diecéze českobudějovická', 5: 'Diecéze ostravsko-opavská', 6: 'Diecéze plzeňská', 7: 'Arcidiecéze olomoucká', 8: 'Diecéze brněnská' }
const day = (iso) => `${+iso.slice(8)}. ${+iso.slice(5, 7)}. ${iso.slice(0, 4)}`
const esc = (s) => String(s).replace(/\|/g, '\\|')
export const dioceseOf = (id) => DIOCESE[id[0]] ?? 'nezařazeno'

export function report({ items }, today) {
  const ask = items.filter((i) => i.verdict !== 'potvrzeno' && i.date >= today)
  const ok = items.filter((i) => i.verdict === 'potvrzeno' && i.date >= today).length
  const by = new Map()
  for (const i of ask) by.set(dioceseOf(i.id), [...(by.get(dioceseOf(i.id)) ?? []), i])
  const say = { jinak: 'jiné časy', navic: 'v rejstříku chybí', neni: 'píší, že není' }
  const out = [
    '# Rejstřík a weby farností: kde se liší',
    '',
    `Stav ${day(today)}. Porovnání časů v rejstříku bohoslužeb s tím, co zveřejnila farnost na svém webu nebo diecéze ve svém seznamu.`,
    '',
    '**Jsou to otázky, ne opravy.** Čte je program a ten se může splést; u každého řádku je odkaz, kde to ověřit. Rejstřík ani weby farností nikdo neměnil.',
    '',
    `Shoduje se: ${ok}. K ověření: ${ask.length}.`,
  ]
  for (const [d, list] of [...by].sort((a, b) => a[0].localeCompare(b[0], 'cs'))) {
    out.push('', `## ${d} (${list.length})`, '', '| Kostel | Den | Rejstřík | Zveřejněno | | Zdroj |', '| --- | --- | --- | --- | --- | --- |')
    for (const i of list.sort((a, b) => a.town.localeCompare(b.town, 'cs') || a.date.localeCompare(b.date)))
      out.push(`| ${esc(i.town)}, ${esc(i.church)} | ${day(i.date)} | ${i.register.join(', ') || '–'} | ${i.page.join(', ') || '–'} | ${say[i.verdict]} | [${i.list ? 'seznam diecéze' : 'web farnosti'}](${i.url}) |`)
  }
  return `${out.join('\n')}\n`
}
