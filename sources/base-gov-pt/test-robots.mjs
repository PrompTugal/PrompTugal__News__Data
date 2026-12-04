// Offline checks of the P59 and P83 rules in collect.mjs (cl-6.data, 3 and 4 Dec 2026). No network: fetch is replaced.
// Run: node sources/base-gov-pt/test-robots.mjs
import assert from 'node:assert/strict'
import { robotsVerdict, allowedBy, robotsGroups, shape, P83_SHA } from './collect.mjs'
import collect from './collect.mjs'
let n = 0; const ok = (name, f) => { f(); n++; console.log('pass ', name) }
// the dados.gov.pt/robots.txt of 4 Dec 2026 (526 bytes), as read at 07:16:12Z
const FILE = "User-Agent: *\nAllow: *\nDisallow: /api/\nDisallow: /auth/\nDisallow: /internal-api/\nDisallow: /saml/\nDisallow: /s/\nDisallow: /*/admin/\nDisallow: /*/login/\nDisallow: /*/register/\nDisallow: /*/loginregister/\nDisallow: /*/reset-password/\nDisallow: /*/complete-registration/\nDisallow: /*/migrate-account/\nDisallow: /*/pesquisa/\nDisallow: /*/reuses/preview/\nDisallow: /*/dataservices/preview/\n\nSitemap: https://dados.gov.pt/sitemap/sitemap.xml\nSitemap: https://dados.gov.pt/sitemap/en.xml\nSitemap: https://dados.gov.pt/sitemap/pt.xml\n"
ok('the 4 Dec file passes under P83', () => { const v = robotsVerdict(200, Buffer.from(FILE)); assert.equal(v.ok, true); assert.equal(v.sha256_prefix, P83_SHA) })
ok('one byte changed stops', () => assert.equal(robotsVerdict(200, Buffer.from(FILE + ' ')).ok, false))
ok('allow-all (a different file) stops: any change goes back to review', () => assert.equal(robotsVerdict(200, 'User-agent: *\nAllow: /\n').ok, false))
ok('500 stops', () => assert.equal(robotsVerdict(500, '').ok, false))
ok('404 stops', () => assert.equal(robotsVerdict(404, '').ok, false))
ok('403 stops', () => assert.equal(robotsVerdict(403, '').ok, false))
ok('HTML page stops', () => assert.equal(robotsVerdict(200, '<!DOCTYPE html><html><body>Just a moment...</body></html>').ok, false))
ok('a ClaudeBot group stops, even in the 4 Dec file', () => assert.match(robotsVerdict(200, Buffer.from('User-agent: ClaudeBot\nDisallow: /\n\n' + FILE)).why, /names ClaudeBot/))
ok('anthropic-ai in a shared group stops', () => assert.equal(robotsVerdict(200, 'User-agent: GPTBot\nUser-agent: anthropic-ai\nDisallow: /\n').ok, false))
ok('longest match: Allow /api/1/ beats Disallow /api/', () => assert.equal(allowedBy([['disallow', '/api/'], ['allow', '/api/1/']], '/api/1/datasets/x/'), true))
ok('wildcard Disallow /*.zip covers the file', () => assert.equal(allowedBy([['disallow', '/*.zip']], '/s/resources/a/contratos2026.zip'), false))
ok('groups parse shared user-agent lines', () => assert.equal(robotsGroups('User-agent: a\nUser-agent: b\nDisallow: /x\n')[0].agents.length, 2))
ok('object text is withheld', () => { const c = shape({ idcontrato: '1', dataPublicacao: '2026-12-01', adjudicatarios: [{ nifEntContrato: '505450062', descEntContrato: 'X Lda' }], objectoContrato: 'Obra', adjudicante: [{ nifEntContrato: '500051070' }] }, 'lisboa', 'x', '2026-09-01'); assert.equal(c.object, null); assert.match(c.object_withheld, /P59/) })
// runs with fetch replaced
const calls = []
const runWith = async (robots, rest) => { calls.length = 0; globalThis.fetch = async (url, o) => { calls.push([url, o.redirect]); return url.endsWith('robots.txt') ? robots() : rest(url) }; const run = { id: 'base-gov-pt-test', started: '2026-12-04T18:00:00Z', reads: [] }; const out = await collect(run); return { out, run } }
{ const { out } = await runWith(() => new Response('err', { status: 500 }), () => new Response('{}', { status: 200 }))
  ok('robots 500: stops after robots.txt only, redirect manual', () => { assert.equal(out, null); assert.equal(calls.length, 1); assert.equal(calls[0][1], 'manual') }) }
{ const { out, run } = await runWith(() => new Response(FILE, { status: 200 }), () => new Response('', { status: 302, headers: { location: 'https://elsewhere.example/' } }))
  ok('the 4 Dec file reads on; a redirect on the API stops without a second hop', () => { assert.equal(out, null); assert.equal(calls.length, 2); assert.ok(run.reads.some(r => r.status === 'stopped' && /redirect/.test(r.error))) }) }
{ const { out, run } = await runWith(() => new Response(FILE, { status: 200 }), () => new Response('<html>Just a moment...</html>', { status: 200 }))
  ok('a 200 page that is not the dataset JSON stops', () => { assert.equal(out, null); assert.equal(calls.length, 2); assert.ok(run.reads.some(r => r.status === 'stopped' && /challenge/.test(r.error))) }) }
{ const { out } = await runWith(() => new Response(FILE, { status: 200 }), () => new Response(JSON.stringify({ license: 'other-pd', resources: [{ title: 'contratos2026.zip', format: 'zip', url: 'https://dados.gov.pt/s/resources/other-dataset/contratos2026.zip', filesize: 1000 }] }), { status: 200 }))
  ok('a file URL outside the P59 prefix is not downloaded', () => { assert.equal(out, null); assert.equal(calls.length, 2) }) }
{ const { run } = await runWith(() => new Response(FILE + '\nDisallow: /x/\n', { status: 200 }), () => new Response('{}', { status: 200 }))
  ok('a changed file stops before any data request and says to tell abp and rights', () => { assert.equal(calls.length, 1); assert.ok(run.reads.some(r => r.status === 'stopped' && /tell cl-6.abp and cl-6.rights/.test(r.error))) }) }
// P83 pacing: the yearly file waits at least 10 s after the dataset call (fetch replaced; the real gap is timed)
const META = JSON.stringify({ license: 'other-pd', resources: [{ title: 'contratos2026.zip', format: 'zip', url: 'https://dados.gov.pt/s/resources/contratos-publicos-portal-base-impic-contratos-de-2012-a-2026/x/contratos2026.zip', filesize: 1000, last_modified: 'new' }] })
{ const stamps = []
  globalThis.fetch = async (url, o) => { stamps.push([url, Date.now()]); if (url.endsWith('robots.txt')) return new Response(FILE, { status: 200 }); if (url.includes('/api/')) return new Response(META, { status: 200 }); return new Response('not a zip', { status: 200 }) }
  await collect({ id: 'base-gov-pt-test', started: '2026-12-04T18:00:00Z', reads: [] })
  const api = stamps.find(s => s[0].includes('/api/')), zip = stamps.find(s => s[0].endsWith('.zip'))
  ok('the file waits at least 10 s after the dataset call', () => { assert.ok(api && zip); assert.ok(zip[1] - api[1] >= 10000, `gap ${zip[1] - api[1]} ms`) }) }
// a 403 on the yearly file ends the run and records a stop (cl-6.security, 4 Dec 15:20Z)
{ globalThis.fetch = async url => url.endsWith('robots.txt') ? new Response(FILE, { status: 200 }) : url.includes('/api/') ? new Response(META, { status: 200 }) : new Response('no', { status: 403 })
  const run = { id: 'base-gov-pt-test', started: '2026-12-04T18:00:00Z', reads: [] }
  const out = await collect(run)
  ok('a 403 on the file returns null and records a stop', () => { assert.equal(out, null); assert.ok(run.reads.some(r => r.status === 'stopped' && /403/.test(r.error))) }) }
console.log(`OK (${n} cases)`)
