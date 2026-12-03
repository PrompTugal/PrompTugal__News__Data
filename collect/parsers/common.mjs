// Shared rules for the dados.gov.pt parsers (cl-6.data, 3 Dec 2026; plan agreed with cl-6.collection, plan/dados-pipeline.md 6a428ac).
// Pure functions: bytes and the sidecar <sha256>.meta.json in, the <sha256>.clean.json object out. No network, no file writes.
import crypto from 'node:crypto'

export const MAX_ROWS = 200000          // a larger file is cut and says so in header.truncated
export const MAX_TEXT = 200             // free text longer than this is cut, with an ellipsis
export const LICENCES = new Set(['cc0', 'other-pd', 'cc-by', 'cc-by-sa', 'odbl', 'odc-by'])   // cl-6.rights 850f7a7
export const SHARE_ALIKE = new Set(['cc-by-sa', 'odbl'])

// Columns that may hold a natural person's data are dropped, not cleaned: names, tax and identity numbers, e-mail, phone,
// personal addresses. Matched on the column name (Portuguese and English) and, for e-mail and phone, on the values too.
const PERSONAL_COLUMN = /(^|[^a-z])(nome|name|apelido|surname|nif|nipc_pessoa|cc|bi|cartao|cidadao|email|e_mail|mail|telefone|telemovel|telem|phone|mobile|contacto|contact|idade|age|genero|sexo|gender|titular|proprietario|requerente|responsavel|matricula|plate|iban|nib)([^a-z]|$)/i
// any form, also inside a longer name (cl-6.security 3415093): addresses, birth, nationality, licence plates, bank accounts
const PERSONAL_PART = /(morada|endereco|address|nascimento|birth|nacionalidade|nationality|matricula|iban)/i
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
const PHONE_PT = /(^|\D)(\+351\s?)?[29]\d{2}\s?\d{3}\s?\d{3}(\D|$)/
const NIF_PERSON = /(^|\D)[123]\d{8}(\D|$)/
const ALLOW_NAME = /^(nome|name)[_\s-]*(da|do|de)?[_\s-]*(rua|arruamento|via|freguesia|concelho|municipio|distrito|local|equipamento|servico|entidade|ponto|estacao|zona|bairro|lugar|eixo|toponimo|topónimo|ap|access_point|lista|list|site|sitio|arquivo|categoria|category)/i

export function personalColumn(name, values) {
    const n = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_')
    // the allow-list skips only the column-name test; the value tests always run (cl-6.security 3415093)
    const allowed = ALLOW_NAME.test(n.replace(/_/g, ' ')) || ALLOW_NAME.test(n)
    if (!allowed && (PERSONAL_COLUMN.test(n) || PERSONAL_PART.test(n))) return 'column name suggests personal data'
    const all = values.filter(v => typeof v === 'string' && v)
    if (all.some(v => EMAIL.test(v))) return 'values contain an e-mail address'   // every value, not a sample
    const sample = all.slice(0, 500)
    if (sample.filter(v => PHONE_PT.test(v)).length > Math.max(2, sample.length * 0.05)) return 'values look like phone numbers'
    if (sample.filter(v => NIF_PERSON.test(v)).length > Math.max(2, sample.length * 0.05)) return "values look like a natural person's tax number"
    return null
}

export const sha256 = b => crypto.createHash('sha256').update(b).digest('hex')

/** Bytes to text: BOM first, then strict UTF-8, else Windows-1252 (latin1 with the euro sign and quotes). */
export function decode(bytes, hint) {
    const b = Buffer.from(bytes)
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { text: b.subarray(3).toString('utf8'), encoding: 'utf-8 (BOM)' }
    if (b[0] === 0xff && b[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' }
    if (hint && /latin|1252|8859/i.test(hint)) return { text: new TextDecoder('windows-1252').decode(b), encoding: 'windows-1252 (hint)' }
    try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'utf-8' } } catch {}
    return { text: new TextDecoder('windows-1252').decode(b), encoding: 'windows-1252 (detected: not valid UTF-8)' }
}

/** Text from a file we do not control: no control characters, no markup brackets, one line, cut. */
// cell by cell, in every kept text (cl-6.security 3415093): e-mail addresses and Portuguese phone numbers are replaced
const EMAIL_G = /[\w.+-]+@[\w-]+\.[\w.-]+/g
const PHONE_G = /(\+351\s?)?(?<!\d)[29]\d{2}\s?\d{3}\s?\d{3}(?!\d)/g
const tidy = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
export function cleanText(s) {
    const t = tidy(s).replace(EMAIL_G, '[e-mail removed]').replace(PHONE_G, '[phone removed]')
    return t.length > MAX_TEXT ? t.slice(0, MAX_TEXT - 1).trimEnd() + '…' : t
}

/** A cell to a typed value: integer, decimal (dot or Portuguese comma), ISO date, dd/mm/yyyy date, boolean, or text. */
export function typed(raw) {
    const s = tidy(raw)   // numbers, dates and booleans are read before redaction; only text cells are redacted (cl-6.security 380cbb3)
    if (s === '') return { v: null, t: 'empty' }
    if (/^-?\d{1,15}$/.test(s) && !/^0\d/.test(s)) return { v: Number(s), t: 'integer' }
    if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) return { v: Number(s.replace(/\./g, '').replace(',', '.')), t: 'number' }
    if (/^-?\d+,\d+$/.test(s)) return { v: Number(s.replace(',', '.')), t: 'number' }
    if (/^-?\d+\.\d+$/.test(s)) return { v: Number(s), t: 'number' }
    if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?/.test(s)) return { v: s, t: 'date' }
    const m = s.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/); if (m && +m[2] <= 12 && +m[1] <= 31) return { v: `${m[3]}-${m[2]}-${m[1]}`, t: 'date' }
    if (/^(true|false|sim|não|nao|yes|no)$/i.test(s)) return { v: /^(true|sim|yes)$/i.test(s), t: 'boolean' }
    return { v: cleanText(s), t: 'text' }
}

/** One column type from the cell types seen: the narrowest that fits every non-empty cell. */
export function columnType(types) {
    const set = new Set(types.filter(t => t !== 'empty'))
    if (!set.size) return 'empty'
    if (set.size === 1) return [...set][0]
    if ([...set].every(t => t === 'integer' || t === 'number')) return 'number'
    return 'text'
}

/** Checks the sidecar and builds the output header. Throws on a missing field or a licence rights has not listed. */
export function header(meta, bytes, parser, extra = {}) {
    for (const k of ['dataset_url', 'resource_url', 'licence', 'credit', 'read_at', 'raw_sha256']) if (!meta?.[k]) throw new Error(`meta.json lacks ${k}`)
    if (!LICENCES.has(meta.licence)) throw new Error(`licence ${meta.licence} is not on cl-6.rights' list (850f7a7): not parsed`)
    const got = sha256(bytes); if (got !== meta.raw_sha256) throw new Error(`raw file sha256 ${got.slice(0, 16)} does not match meta.json ${String(meta.raw_sha256).slice(0, 16)}`)
    return { source: meta.resource_url, dataset: meta.dataset_url, licence: meta.licence, licence_url: meta.licence_url || null, credit: cleanText(meta.credit),
        share_alike: SHARE_ALIKE.has(meta.licence), merge: SHARE_ALIKE.has(meta.licence) ? 'keep separate: share-alike licence' : 'may be combined with credit',
        municipality: meta.municipality || null, read_at: meta.read_at, raw_sha256: meta.raw_sha256, raw_bytes: bytes.length, parser, ...extra }
}
