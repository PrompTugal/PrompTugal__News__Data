// CSV (dados.gov.pt): detects encoding and separator, reads quoted fields (RFC 4180), types each column, drops personal columns.
// cl-6.data, 3 Dec 2026. Pure: parseCsv(bytes, meta) returns the <sha256>.clean.json object.
import { decode, typed, columnType, personalColumn, header, cleanText, MAX_ROWS } from './common.mjs'

export const VERSION = 'csv/1'

/** The separator that gives the most consistent column count over the first lines, among ; , tab and |. */
export function detectSeparator(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 50)
    let best = ',', score = -1
    for (const sep of [';', ',', '\t', '|']) {
        const counts = lines.map(l => splitLine(l, sep).length)
        if (!counts.length || counts[0] < 2) continue
        const same = counts.filter(c => c === counts[0]).length
        const s = same * 1000 + counts[0]
        if (s > score) { score = s; best = sep }
    }
    return best
}
const splitLine = (line, sep) => rows(line, sep)[0] || []

/** RFC 4180 rows: quoted fields may hold the separator, doubled quotes and line breaks. */
export function rows(text, sep) {
    const out = []; let row = [], field = '', q = false
    for (let i = 0; i < text.length; i++) {
        const c = text[i]
        if (q) { if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++ } else q = false } else field += c; continue }
        if (c === '"' && field === '') { q = true; continue }
        if (c === sep) { row.push(field); field = ''; continue }
        if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(field); out.push(row); row = []; field = ''; continue }
        field += c
    }
    if (field !== '' || row.length) { row.push(field); out.push(row) }
    return out.filter(r => r.some(x => String(x).trim() !== ''))
}

export function parseCsv(bytes, meta) {
    const { text, encoding } = decode(bytes, meta?.encoding)
    const sep = detectSeparator(text)
    const all = rows(text, sep)
    if (all.length < 1) throw new Error('no rows')
    const names = all[0].map((n, i) => cleanText(n) || `column_${i + 1}`)
    const seen = new Map(); const cols = names.map(n => { const k = seen.get(n) || 0; seen.set(n, k + 1); return k ? `${n}_${k + 1}` : n })
    const body = all.slice(1), truncated = body.length > MAX_ROWS, data = body.slice(0, MAX_ROWS)
    const ragged = data.filter(r => r.length !== cols.length).length
    const typedRows = data.map(r => cols.map((_, i) => typed(r[i])))
    const dropped = [], keep = []
    cols.forEach((name, i) => { const why = personalColumn(name, data.map(r => r[i])); if (why) dropped.push({ column: name, why }); else keep.push(i) })
    const columns = keep.map(i => ({ name: cols[i], type: columnType(typedRows.map(r => r[i].t)) }))
    const out = typedRows.map((r, k) => Object.fromEntries(keep.map((i, j) => {
        const c = r[i]
        return [cols[i], c.v === null ? null : columns[j].type === 'text' ? cleanText(data[k][i]) : c.v]   // a text column keeps each cell as written
    })))
    return { header: header(meta, bytes, VERSION, { format: 'csv', encoding, separator: sep === '\t' ? 'tab' : sep, rows: out.length, rows_in_file: body.length,
        truncated, ragged_rows: ragged, dropped }), columns, rows: out }
}
