// The wording check's one exemption (cl-6.security ruling, 1 Dec 2026, after the nvd-cve product "Seamless Donations"):
// a third-party product or vendor NAME in a security record is not our wording. The exemption is by exact field path only:
//   in nvd-cve and euvd records:  products[].vendor, products[].product, new_by_vendor[].vendor
//   found in /api/v1/nvd-cve/latest.json, /api/v1/euvd/latest.json and, as sources.<id>.data, /api/v1/consolidated/cyber.json
// and only for the wording check (the hype words). The em dash, secret, contact and address checks still run on those fields.
// A line is exempt only when it is exactly such a field, its key is vendor or product, and its value is one that sits at an
// allowed path in the parsed file. The same word in any other key, or in our own text in the same record, still fails.
export const HYPE = /\b(revolutionary|cutting[- ]edge|seamless(?:ly)?|world[- ]class|game[- ]changing)\b/i;

const RECORD_FILES = [/^_site\/api\/v1\/(nvd-cve|euvd)\/latest\.json$/];
const CONSOLIDATED = /^_site\/api\/v1\/consolidated\/cyber\.json$/;

function nameValues(record) {
  const out = { vendor: new Set(), product: new Set() };
  if (!record || typeof record !== 'object') return out;
  const items = [...(Array.isArray(record.cves) ? record.cves : []), ...(Array.isArray(record.vulnerabilities) ? record.vulnerabilities : [])];
  for (const it of items) for (const p of (Array.isArray(it?.products) ? it.products : [])) {
    if (typeof p?.vendor === 'string') out.vendor.add(p.vendor);
    if (typeof p?.product === 'string') out.product.add(p.product);
  }
  for (const v of (Array.isArray(record.new_by_vendor) ? record.new_by_vendor : [])) if (typeof v?.vendor === 'string') out.vendor.add(v.vendor);
  return out;
}

/** The allowed name values for this file ({vendor:Set, product:Set}), or null when the file has no exemption. */
export function allowedNames(file, text) {
  let json; try { json = JSON.parse(text); } catch { return null; }
  if (RECORD_FILES.some(r => r.test(file))) return nameValues(json);
  if (CONSOLIDATED.test(file)) {
    const out = { vendor: new Set(), product: new Set() };
    for (const id of ['nvd-cve', 'euvd']) { const n = nameValues(json?.sources?.[id]?.data); n.vendor.forEach(x => out.vendor.add(x)); n.product.forEach(x => out.product.add(x)); }
    return out;
  }
  return null;
}

/** True when this line of this file is a vendor/product name field that holds an allowed value. */
export function hypeExempt(line, allowed) {
  if (!allowed) return false;
  const m = line.match(/^\s*"(vendor|product)":\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/);
  if (!m) return false;
  let v; try { v = JSON.parse(m[2]); } catch { return false; }
  return allowed[m[1]].has(v);
}
