// Offline checks of the P59 rules in collect.mjs (cl-6.data, 3 Dec 2026). No network: fetch is replaced. Run: node sources/base-gov-pt/test-robots.mjs
import assert from 'node:assert/strict'
import { robotsVerdict, allowedBy, robotsGroups, shape } from './collect.mjs'
import collect from './collect.mjs'
let n = 0; const ok = (name, f) => { f(); n++; console.log('pass ', name) }
ok('404 means no rules', () => assert.equal(robotsVerdict(404, '').ok, true))
ok('500 reads on under rights 6a3a19b', () => assert.equal(robotsVerdict(500, '').ok, true))
ok('403 stops', () => assert.equal(robotsVerdict(403, '').ok, false))
ok('allow-all passes', () => assert.equal(robotsVerdict(200, 'User-agent: *\nAllow: /\n').ok, true))
ok('Disallow: / stops', () => assert.equal(robotsVerdict(200, 'User-agent: *\nDisallow: /\n').ok, false))
ok('Disallow: /api/ stops', () => assert.equal(robotsVerdict(200, 'User-agent: *\nDisallow: /api/\n').ok, false))
ok('Disallow: /s/ stops', () => assert.equal(robotsVerdict(200, 'User-agent: *\nDisallow: /s/\n').ok, false))
ok('Disallow /*.zip stops', () => assert.equal(robotsVerdict(200, 'User-agent: *\nDisallow: /*.zip\n').ok, false))
ok('robots 200 with an HTML page stops', () => assert.equal(robotsVerdict(200, '<!DOCTYPE html><html><body>Just a moment...</body></html>').ok, false))
ok('an unrelated Disallow passes', () => assert.equal(robotsVerdict(200, 'User-agent: *\nDisallow: /admin/\n').ok, true))
ok('a ClaudeBot group stops, even if it allows', () => assert.equal(robotsVerdict(200, 'User-agent: ClaudeBot\nAllow: /\n\nUser-agent: *\nAllow: /\n').ok, false))
ok('anthropic-ai in a shared group stops', () => assert.equal(robotsVerdict(200, 'User-agent: GPTBot\nUser-agent: anthropic-ai\nDisallow: /\n').ok, false))
ok('longest match: Allow /api/1/ beats Disallow /api/', () => assert.equal(allowedBy([['disallow', '/api/'], ['allow', '/api/1/']], '/api/1/datasets/x/'), true))
ok('wildcard Disallow /*.zip covers the file', () => assert.equal(allowedBy([['disallow', '/*.zip']], '/s/resources/a/contratos2026.zip'), false))
ok('groups parse shared user-agent lines', () => assert.equal(robotsGroups('User-agent: a\nUser-agent: b\nDisallow: /x\n')[0].agents.length, 2))
ok('object text is withheld', () => { const c = shape({ idcontrato: '1', dataPublicacao: '2026-12-01', adjudicatarios: [{ nifEntContrato: '505450062', descEntContrato: 'X Lda' }], objectoContrato: 'Obra feita pelo Senhor Fulano', adjudicante: [{ nifEntContrato: '500051070' }] }, 'lisboa', 'x', '2026-09-01'); assert.equal(c.object, null); assert.match(c.object_withheld, /P59/) })
// a run with fetch replaced: robots 500 reads on, and a 403 on the dataset API stops the run
const calls = []; globalThis.fetch = async (url, o) => { calls.push([url, o.redirect]); return url.endsWith('robots.txt') ? new Response('err', { status: 500 }) : new Response('no', { status: 403 }) }
const run = { id: 'base-gov-pt-test', started: '2026-12-03T03:00:00Z', reads: [] }
assert.equal(await collect(run), null)
ok('robots 500 reads on; a 403 stops; redirect manual', () => { assert.equal(calls.length, 2); assert.equal(calls[0][0], 'https://dados.gov.pt/robots.txt'); assert.equal(calls[0][1], 'manual'); assert.ok(run.reads.some(r => r.status === 'stopped' && /403/.test(r.error))) })
// a redirect on the dataset API stops the run
calls.length = 0; globalThis.fetch = async (url, o) => { calls.push([url, o.redirect]); return url.endsWith('robots.txt') ? new Response('User-agent: *\nAllow: /\n', { status: 200 }) : new Response('', { status: 302, headers: { location: 'https://elsewhere.example/' } }) }
const run2 = { id: 'base-gov-pt-test', started: '2026-12-03T03:00:00Z', reads: [] }
assert.equal(await collect(run2), null)
ok('redirect stops the run, no second hop', () => { assert.equal(calls.length, 2); assert.ok(run2.reads.some(r => r.status === 'stopped' && /redirect/.test(r.error))) })
// a 200 challenge page on the dataset API stops the run
calls.length = 0; globalThis.fetch = async (url, o) => { calls.push([url, o.redirect]); return url.endsWith('robots.txt') ? new Response('User-agent: *\nAllow: /\n', { status: 200 }) : new Response('<html>Just a moment...</html>', { status: 200 }) }
const run3 = { id: 'base-gov-pt-test', started: '2026-12-03T03:00:00Z', reads: [] }
assert.equal(await collect(run3), null)
ok('a 200 page that is not the dataset JSON stops the run', () => { assert.equal(calls.length, 2); assert.ok(run3.reads.some(r => r.status === 'stopped' && /challenge/.test(r.error))) })
// a resource URL outside the P59 prefix is not downloaded
calls.length = 0; globalThis.fetch = async (url, o) => { calls.push([url, o.redirect]); if (url.endsWith('robots.txt')) return new Response('User-agent: *\nAllow: /\n', { status: 200 }); return new Response(JSON.stringify({ license: 'other-pd', resources: [{ title: 'contratos2026.zip', format: 'zip', url: 'https://dados.gov.pt/s/resources/other-dataset/contratos2026.zip', filesize: 1000 }] }), { status: 200 }) }
const run4 = { id: 'base-gov-pt-test', started: '2026-12-03T03:00:00Z', reads: [] }
assert.equal(await collect(run4), null)
ok('a file URL outside the P59 prefix is not downloaded', () => assert.equal(calls.length, 2))
console.log(`OK (${n} cases)`)
