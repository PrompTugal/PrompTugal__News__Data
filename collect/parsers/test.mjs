// Offline checks for collect/parsers (cl-6.data, 3 Dec 2026). Synthetic files only; no network. Run: node collect/parsers/test.mjs
import assert from 'node:assert/strict'
import { parseCsv, detectSeparator, rows } from './csv.mjs'
import { parseGeoJson } from './geojson.mjs'
import { decode, typed, personalColumn, sha256 } from './common.mjs'
let n = 0; const ok = (name, f) => { f(); n++; console.log('pass ', name) }
const meta = (b, extra = {}) => ({ dataset_url: 'https://dados.gov.pt/pt/datasets/x/', resource_url: 'https://dados.gov.pt/s/resources/x/f', licence: 'cc-by', credit: 'Câmara Municipal de Exemplo', read_at: '2026-12-03T03:00:00Z', raw_sha256: sha256(b), municipality: 'faro', ...extra })
const latin1 = s => Buffer.from(s, 'latin1')

ok('UTF-8 detected', () => assert.equal(decode(Buffer.from('Olhão;Faro', 'utf8')).encoding, 'utf-8'))
ok('latin1 detected when not valid UTF-8', () => { const d = decode(latin1('Olhão;Faro')); assert.match(d.encoding, /1252/); assert.equal(d.text, 'Olhão;Faro') })
ok('BOM removed', () => assert.equal(decode(Buffer.from('﻿a,b', 'utf8')).text, 'a,b'))
ok('separator ; found over ,', () => assert.equal(detectSeparator('a;b;c\n1,5;2;3\n4;5,1;6\n'), ';'))
ok('separator , found', () => assert.equal(detectSeparator('a,b,c\n1,2,3\n'), ','))
ok('quoted field keeps separator, quotes and newline', () => assert.deepEqual(rows('a;b\n"x;y";"say ""hi""\nthere"\n', ';')[1], ['x;y', 'say "hi"\nthere']))
ok('Portuguese decimal comma', () => assert.deepEqual(typed('1.234,56'), { v: 1234.56, t: 'number' }))
ok('dd/mm/yyyy date to ISO', () => assert.deepEqual(typed('03/12/2026'), { v: '2026-12-03', t: 'date' }))
ok('leading-zero code stays text', () => assert.equal(typed('0801').t, 'text'))
ok('nome column dropped', () => assert.ok(personalColumn('Nome', ['Maria Silva'])))
ok('nome_rua column kept', () => assert.equal(personalColumn('nome_rua', ['Rua Direita']), null))
ok('email values dropped', () => assert.ok(personalColumn('contact_point', ['geral@cm-x.pt'])))
ok('designacao kept', () => assert.equal(personalColumn('designacao', ['Biblioteca']), null))

const csvBytes = latin1('Código;Designação;Nome;Comprimento (m);Data\n0101;Avenida da República;João Sousa;1.234,5;03/12/2026\n0102;Rua de Olhão;Ana Lima;87;04/12/2026\n')
const out = parseCsv(csvBytes, meta(csvBytes))
ok('csv: header carries source, licence, credit, sha', () => { assert.equal(out.header.licence, 'cc-by'); assert.equal(out.header.credit, 'Câmara Municipal de Exemplo'); assert.equal(out.header.raw_sha256, sha256(csvBytes)); assert.equal(out.header.separator, ';') })
ok('csv: personal column Nome dropped and listed', () => { assert.ok(!out.columns.some(c => c.name === 'Nome')); assert.equal(out.header.dropped[0].column, 'Nome'); assert.ok(!JSON.stringify(out.rows).includes('Sousa')) })
ok('csv: types', () => assert.deepEqual(out.columns.map(c => c.type), ['text', 'text', 'number', 'date']))
ok('csv: code keeps its leading zero', () => assert.equal(out.rows[0]['Código'], '0101'))
ok('csv: accents survive latin1', () => assert.equal(out.rows[1]['Designação'], 'Rua de Olhão'))
ok('csv: number parsed', () => assert.equal(out.rows[0]['Comprimento (m)'], 1234.5))
ok('csv: sha mismatch refused', () => assert.throws(() => parseCsv(csvBytes, meta(csvBytes, { raw_sha256: 'ab'.repeat(32) })), /does not match/))
ok('csv: unlisted licence refused', () => assert.throws(() => parseCsv(csvBytes, meta(csvBytes, { licence: 'other-at' })), /not on cl-6.rights/))
ok('csv: markup removed from text', () => { const b = Buffer.from('a,b\n<script>x</script>,1\n'); assert.equal(parseCsv(b, meta(b)).rows[0].a, 'scriptx/script') })
ok('csv: long text cut to 200', () => { const b = Buffer.from('a,b\n' + 'x'.repeat(500) + ',1\n'); assert.equal(parseCsv(b, meta(b)).rows[0].a.length, 200) })
ok('csv: share-alike kept separate', () => { const b = Buffer.from('a,b\n1,2\n'); const o = parseCsv(b, meta(b, { licence: 'odbl' })); assert.equal(o.header.share_alike, true); assert.match(o.header.merge, /separate/) })

const gj = Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { OBJECTID: 1, TOPONIMO: 'Rua Augusta', FREGUESIA: 'Santa Maria Maior', EMAIL: 'a@b.pt' }, geometry: { type: 'LineString', coordinates: [[-9.13871234567, 38.7101234567], [-9.1380, 38.7110]] } },
    { type: 'Feature', properties: { OBJECTID: 2, TOPONIMO: 'Praça do Comércio', FREGUESIA: 'Santa Maria Maior', EMAIL: null }, geometry: null }] }))
const g = parseGeoJson(gj, meta(gj, { licence: 'cc0', municipality: 'lisboa' }))
ok('geojson: rows and geometry', () => { assert.equal(g.rows.length, 2); assert.equal(g.rows[0].geometry.type, 'LineString'); assert.equal(g.rows[1].geometry, null); assert.equal(g.header.without_geometry, 1) })
ok('geojson: coordinates rounded to 6 decimals', () => assert.deepEqual(g.rows[0].geometry.coordinates[0], [-9.138712, 38.710123]))
ok('geojson: EMAIL property dropped', () => { assert.ok(!g.columns.some(c => c.name === 'EMAIL')); assert.ok(!JSON.stringify(g.rows).includes('a@b.pt')) })
ok('geojson: integer column typed', () => assert.equal(g.columns.find(c => c.name === 'OBJECTID').type, 'integer'))
ok('geojson: ArcGIS error answer refused', () => { const b = Buffer.from('{"error":{"code":400}}'); assert.throws(() => parseGeoJson(b, meta(b)), /ArcGIS error/) })
ok('geojson: non-WGS84 crs refused', () => { const b = Buffer.from(JSON.stringify({ type: 'FeatureCollection', crs: { type: 'name', properties: { name: 'EPSG:3763' } }, features: [] })); assert.throws(() => parseGeoJson(b, meta(b)), /not WGS 84/) })
// cl-6.security 3415093
ok('allow-listed name still gets the value tests', () => assert.ok(personalColumn('nome_entidade', ['Junta', 'presidente@junta-x.pt'])))
ok('one e-mail anywhere in the column drops it', () => assert.ok(personalColumn('observacoes', [...Array(1000).fill('ok'), 'x@y.pt'])))
ok('e-mail and phone redacted cell by cell', () => { const b = Buffer.from('a,b\n"Ligue 912 345 678 ou +351 289000000",1\n'); const o = parseCsv(b, meta(b)); assert.equal(o.rows[0].a, 'Ligue [phone removed] ou [phone removed]') })
for (const c of ['Morada', 'endereco_postal', 'Address Line', 'titular', 'Proprietario', 'requerente', 'responsavel', 'matricula', 'plate', 'IBAN', 'nib', 'nacionalidade', 'local_nascimento']) ok(`column ${c} dropped`, () => assert.ok(personalColumn(c, ['x'])))
ok('geojson: object-valued property tested as JSON', () => { const b = Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { info: { contacto: 'a@b.pt' } }, geometry: null }] })); const o = parseGeoJson(b, meta(b)); assert.ok(!o.columns.some(c => c.name === 'info')); assert.ok(!JSON.stringify(o.rows).includes('a@b.pt')) })
// cl-6.security 380cbb3
ok('a 9-digit sum starting with 2 stays a number', () => assert.deepEqual(typed('245000000'), { v: 245000000, t: 'integer' }))
ok('a sum with decimal comma stays a number', () => assert.deepEqual(typed('912345678,50'), { v: 912345678.5, t: 'number' }))
ok('a phone in a text cell is still redacted', () => assert.deepEqual(typed('tel. 912 345 678'), { v: 'tel. [phone removed]', t: 'text' }))
console.log(`OK (${n} cases)`)
