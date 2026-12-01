// Tests of the wording exemption (scripts/wording.mjs): a product name passes, the same word in our own text still fails.
import assert from 'node:assert';
import { HYPE, allowedNames, hypeExempt } from './wording.mjs';
const rec = { cves: [{ id: 'CVE-1', summary: 'a seamless thing', products: [{ vendor: 'GiveWP', product: 'Seamless Donations' }] }], new_by_vendor: [{ vendor: 'Seamless Corp' }] };
const text = JSON.stringify(rec, null, 1);
const f = '_site/api/v1/nvd-cve/latest.json';
const allowed = allowedNames(f, text);
const lines = text.split('\n').filter(l => HYPE.test(l));
const exempt = lines.filter(l => hypeExempt(l, allowed)), failing = lines.filter(l => !hypeExempt(l, allowed));
assert.equal(exempt.length, 2, 'product and new_by_vendor names pass');
assert.equal(failing.length, 1, 'our own text in the same record still fails'); assert.match(failing[0], /summary/);
assert.equal(hypeExempt('"title": "Seamless Donations"', allowed), false, 'same value under another key fails');
assert.equal(hypeExempt('"product": "Seamless Other"', allowed), false, 'a value not at an allowed path fails');
assert.equal(allowedNames('_site/api/v1/tfl-status/latest.json', text), null, 'other sources have no exemption');
assert.equal(hypeExempt('"product": "Seamless Donations"', allowedNames('_site/api/v1/cisa-kev/latest.json', text)), false);
const cons = JSON.stringify({ sources: { 'nvd-cve': { data: rec }, 'cisa-kev': { data: rec } } }, null, 1);
const ca = allowedNames('_site/api/v1/consolidated/cyber.json', cons);
assert.ok(ca.product.has('Seamless Donations') && !ca.vendor.has('x'));
console.log('OK wording exemption (7 cases)');
