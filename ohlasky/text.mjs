// A parish page → plain lines, the way a person scans it. Table rows stay on one line
// ("Sobota 26. 12. | 9:00 | Bílovec"), so a time keeps its date and its church.
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', sbquo: '‚', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', yacute: 'ý', scaron: 'š', Scaron: 'Š', ccaron: 'č', zcaron: 'ž', rcaron: 'ř', ecaron: 'ě', uring: 'ů', times: '×', middot: '·', bull: '•' }
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '
    }
    const acc = /^([a-z])(acute|caron|ring|uml|grave|circ|cedil|tilde)$/i.exec(e)
    if (acc) return (acc[1] + { acute: '\u0301', caron: '\u030c', ring: '\u030a', uml: '\u0308', grave: '\u0300', circ: '\u0302', cedil: '\u0327', tilde: '\u0303' }[acc[2].toLowerCase()]).normalize('NFC')
    return ENT[e] ?? m
  })

export function htmlToLines(html) {
  const cell = (s) => s.replace(/<br\s*\/?>/gi, ' ; ').replace(/<\/(?:p|div|li)>/gi, ' ; ').replace(/<[^>]+>/g, ' ')
  const t = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|footer|form)\b[\s\S]*?<\/\1>/gi, '\n')
    // innermost rows first is enough: parish schedules rarely nest tables, and an outer row keeps its breaks
    .replace(/<tr\b[^>]*>((?:(?!<tr\b)[\s\S])*?)<\/tr>/gi, (_, row) => `\n${row.split(/<t[dh]\b[^>]*>/i).slice(1).map((c) => cell(c).replace(/\s+/g, ' ').replace(/^[ ;]+|[ ;]+$/g, '')).join(' | ')}\n`)
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|ul|ol|table|section|article|dt|dd|caption)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
  return cleanLines(decode(t))
}

export const cleanLines = (text) =>
  text
    .split(/\n/)
    .map((l) => l.replace(/[\s\u00a0\u200b\ufeff]+/g, ' ').trim())
    .filter((l) => l && !/^[|; ]+$/.test(l))

/** Lowercase without diacritics, for matching only. */
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
