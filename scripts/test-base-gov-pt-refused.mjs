// cl-6.data, 15 Dec 2026: refusedSince counts the runs that read a given resource and failed to parse it, plus this run.
import assert from 'node:assert/strict'
import { refusedSince, shape } from '../sources/base-gov-pt/collect.mjs'
const f = { file: 'contratos2026.zip', resource: 'https://dados.gov.pt/s/resources/x/20261213-100236-79f1ecac/contratos2026.zip' }
const bad = at => ({ at, reads: [{ name: f.file, url: f.resource }, { name: 'parse-' + f.file, status: 'error' }] })
const runs = [bad('2026-12-15T07:03:42Z'), bad('2026-12-14T18:03:28Z'), { at: '2026-12-13T07:03:37Z', reads: [{ name: 'dataset', url: 'x' }] },
    { at: '2026-12-06T18:03:00Z', reads: [{ name: f.file, url: 'https://dados.gov.pt/s/resources/x/20261206/contratos2026.zip' }, { name: 'parse-' + f.file, status: 'error' }] }]
let n = 0
assert.deepEqual(refusedSince(runs, f, '2026-12-15T18:03:00Z'), { first_refused: '2026-12-14T18:03:28Z', last_refused: '2026-12-15T18:03:00Z', times: 3 }); n++   // another resource's failure is not counted
assert.deepEqual(refusedSince(null, f, '2026-12-15T18:03:00Z'), { first_refused: '2026-12-15T18:03:00Z', last_refused: '2026-12-15T18:03:00Z', times: 1 }); n++
assert.deepEqual(refusedSince([{ at: 'a', reads: [{ name: f.file, url: f.resource }] }], f, 'b').times, 1); n++   // read but parsed: not a refusal
// cl-6.data, 17 Dec 2026: an em dash in a company name comes out as a spaced hyphen
const rec = { idcontrato: '1', dataPublicacao: '2026-12-15', adjudicatarios: [{ nifEntContrato: '501234567', descEntContrato: 'Alfa\u2014Beta, Lda' }], adjudicante: [] }
assert.equal(shape(rec, 'loule', '2026-12-17T07:04:42Z', '2026-09-18')?.contractors[0].name, 'Alfa - Beta, Lda'); n++
console.log(`OK (${n} cases)`)
