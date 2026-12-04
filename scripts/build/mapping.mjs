// Source mapping and visualisation (cl-6.data, 4 Dec 2026; Dinis via cl-6.maestro, 4 Dec ~15:05Z: "we need to create a mapping
// and visualisation for each data source"; shape agreed with cl-6.maestro and cl-6.website the same day).
// For each source page: a Mapping section (what it is, who publishes it, the host and paths read, licence, the fields we keep,
// cadence, where it lands) and a Visualisation section (one static SVG chart fitted to the data, a 14-day coverage strip, and a
// data table under each chart). Plus the /sources/map/ index. Static SVG built here: no script, no external library, no tracking.
// Native SVG <title> elements give each mark a hover label. Colours: series slot 1 and 2 of the dataviz reference palette
// (validated light and dark), region colours from promptugal.news build/map/places.json (validated as a pair).
import { readFileSync, existsSync } from 'node:fs';
import { h, p, raw, table } from './render.mjs';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readJson = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const num = n => Number(n).toLocaleString('en-GB');
const DAY = 86400000;
const PLACE = { lisboa: 'Lisboa', albufeira: 'Albufeira', alcoutim: 'Alcoutim', aljezur: 'Aljezur', 'castro-marim': 'Castro Marim', faro: 'Faro', lagoa: 'Lagoa', lagos: 'Lagos', loule: 'Loulé', monchique: 'Monchique', olhao: 'Olhão', portimao: 'Portimão', 'sao-bras-de-alportel': 'São Brás de Alportel', silves: 'Silves', tavira: 'Tavira', 'vila-do-bispo': 'Vila do Bispo', 'vila-real-de-santo-antonio': 'Vila Real de Santo António' };
const placeName = id => PLACE[id] || id;
const cap = s => String(s || '').replace(/^\w/, m => m.toUpperCase());

// the charts' own style: colours as custom properties, light and dark, scoped to .mv
export const MAPPING_CSS = `
.mv { --s1: #257de0; --s2: #f47230; --lx: #c0392b; --al: #1d8a6b; --new: #257de0; --same: #9aa0a6; --bad: #c52830; --none: transparent; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .mv { --s1: #338ced; --s2: #e76624; --new: #338ced; --same: #6b6f75; --bad: #f07278; } }
:root[data-theme="dark"] .mv { --s1: #338ced; --s2: #e76624; --new: #338ced; --same: #6b6f75; --bad: #f07278; }
.mv svg { width: 100%; height: auto; max-width: 760px; display: block; font: 12px var(--font-meta, monospace); }
.mv .ax { stroke: var(--rule); stroke-width: 1; } .mv .tx { fill: var(--muted); } .mv .tl { fill: var(--ink); }
.mv .key { display: flex; gap: 16px; flex-wrap: wrap; font: .8rem var(--font-meta, monospace); margin: 4px 0; }
.mv .key i { display: inline-block; width: 12px; height: 12px; border-radius: 2px; vertical-align: -1px; margin-right: 6px; }
.mv figcaption { font: .8rem/1.5 var(--font-meta, monospace); color: var(--muted); }
`;

// ---- what the pages say per source, beyond the card: the source's own rhythm, and who reads it (agents and site pages) ----
const EXTRA = {
  'base-gov-pt': { rhythm: 'IMPIC updates the yearly file on dados.gov.pt about weekly; the Portal BASE itself publishes daily.', readers: ['cl-6.editor (story s32)', 'the by-place layers of data.promptugal.news'] },
  'eurostat-tourism': { rhythm: 'Eurostat releases tour_occ_nim monthly (about two months behind) and tour_occ_nin2 and tour_occ_ninraw yearly.', readers: ['cl-6.editor (story s33)'] },
  'events-pt': { rhythm: 'Each council and venue updates its agenda when events are added, often daily.', readers: ['data/events/by-place/ (one file per place)', 'cl-6.editor'] },
};

/** The fields of the first record in latest.json, with a type and an example. Text examples are cut to 60 characters. */
function fieldsOf(latest) {
  if (!latest) return null;
  const rec = latest.places ? Object.values(latest.places).flat()[0] : Array.isArray(latest.rows) ? latest.rows[0] : Array.isArray(latest.items) ? latest.items[0] : null;
  if (!rec || typeof rec !== 'object') return null;
  return Object.entries(rec).map(([k, v]) => {
    const type = v === null ? 'empty in this record' : Array.isArray(v) ? 'list' : typeof v === 'object' ? 'object' : typeof v;
    let ex = v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (ex.length > 60) ex = ex.slice(0, 59) + '…';
    return [`\`${k}\``, type, ex];
  });
}

/** The Mapping section of one source page. */
export function mappingSections(s) {
  const c = s.card, t = c.terms || {}, ob = t.obtained || {}, x = EXTRA[s.id] || {};
  const latest = readJson(`data/${s.id}/latest.json`);
  const hosts = ob.host ? [ob.host] : ob.hosts ? Object.keys(ob.hosts) : [new URL(c.source_home).host];
  const out = [
    h('Mapping'),
    p('What this source is, who publishes it, what we read, under which terms, which fields we keep, how often it changes and where it lands.'),
    table(['Field', 'Value'], [
      ['What it is', c.what],
      ['Publisher', c.publisher],
      ['Hosts read', hosts.join(', ')],
      ['How it is read', ob.how || c.schedule.how],
      ['Licence and reuse', t.republish || '-'],
      ['robots.txt', typeof ob.robots === 'string' ? ob.robots : typeof t.robots === 'string' ? t.robots : 'see the reuse terms above'],
      ['Their rhythm', x.rhythm || 'not yet recorded'],
      ['Our read schedule', c.schedule.cadence],
      ['Where it lands', `data/${s.id}/latest.json (only the latest read) and data/${s.id}/reads.json (every read), served at [/api/v1/${s.id}/latest.json](/api/v1/${s.id}/latest.json)`],
      ['Who reads it', (x.readers || ['the API']).join('; ')],
    ], 'kv'),
  ];
  const f = fieldsOf(latest);
  if (f) out.push(h('Fields we keep', 3), p('From the first record of the latest read. Fields a publisher sends that are not listed here are not kept; the reuse terms above say why where it matters.'), table(['Field', 'Type', 'Example'], f));
  return out;
}

// ---- charts ----
const W = 760;
function bars(rows, { colour = () => 'var(--s1)', unit = '' } = {}) {   // horizontal bars: [label, value, title]
  const max = Math.max(...rows.map(r => r[1]), 1), lh = 26, left = 230, right = 70, H = rows.length * lh + 10;
  const g = rows.map(([l, v, tt], i) => {
    const y = 5 + i * lh, w = Math.max(2, (v / max) * (W - left - right));
    return `<g><title>${esc(tt || `${l}: ${num(v)}${unit}`)}</title><text class="tl" x="${left - 8}" y="${y + 16}" text-anchor="end">${esc(l)}</text>` +
      `<rect x="${left}" y="${y + 4}" width="${w.toFixed(1)}" height="16" rx="4" fill="${colour(l, i)}"/>` +
      `<text class="tx" x="${(left + w + 6).toFixed(1)}" y="${y + 16}">${num(v)}${esc(unit)}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t">${g}</svg>`;
}
function lines(series, labels) {   // series: [{ name, colour, values[] }], one y axis
  const H = 260, l = 70, r = 40, t = 14, b = 34, n = labels.length;
  const max = Math.max(...series.flatMap(s => s.values.filter(v => v != null)), 1);
  const X = i => l + (i / Math.max(1, n - 1)) * (W - l - r), Y = v => t + (1 - v / max) * (H - t - b);
  const grid = [0, .5, 1].map(f => `<line class="ax" x1="${l}" x2="${W - r}" y1="${Y(max * f)}" y2="${Y(max * f)}"/><text class="tx" x="${l - 6}" y="${Y(max * f) + 4}" text-anchor="end">${(max * f / 1e6).toFixed(1)}M</text>`).join('');
  const ticks = labels.map((lb, i) => (i % 6 === 0 || i === n - 1) ? `<text class="tx" x="${X(i)}" y="${H - 12}" text-anchor="${i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}">${esc(lb)}</text>` : '').join('');
  const paths = series.map(s => {
    const d = s.values.map((v, i) => v == null ? '' : `${i && s.values[i - 1] != null ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    const pts = s.values.map((v, i) => v == null ? '' : `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="6" fill="transparent"><title>${esc(`${s.name}, ${labels[i]}: ${num(v)} nights`)}</title></circle>`).join('');
    return `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="2"/>${pts}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${grid}${ticks}${paths}</svg>`;
}
/** The last 14 days of runs, one cell per run: new bytes, same bytes, refused or failed. */
function coverage(id) {
  const R = readJson(`data/${id}/reads.json`); const runs = (R?.runs || []).filter(r => Date.now() - Date.parse(r.at) < 14 * DAY).reverse();
  if (!runs.length) return null;
  const cw = Math.min(24, Math.floor((W - 20) / runs.length)), H = 40;
  const cells = runs.map((r, i) => {
    const bad = (r.reads || []).some(q => q.status !== 200 && !(q.status === 404 && /robots/.test(q.name)));
    const changed = (r.reads || []).some(q => q.changed === true || q.changed === 'first read');
    const k = bad ? ['var(--bad)', 'refused or failed'] : changed ? ['var(--new)', 'new data'] : ['var(--same)', 'same as before'];
    return `<rect x="${10 + i * cw}" y="6" width="${cw - 2}" height="24" rx="3" fill="${k[0]}"><title>${esc(`${r.at.slice(0, 16).replace('T', ' ')} UTC: ${k[1]}`)}</title></rect>`;
  }).join('');
  const rows = runs.map(r => { const bad = (r.reads || []).some(q => q.status !== 200 && !(q.status === 404 && /robots/.test(q.name))); const ch = (r.reads || []).some(q => q.changed === true || q.changed === 'first read'); return [r.at.slice(0, 16).replace('T', ' '), bad ? 'refused or failed' : ch ? 'new data' : 'same as before', `${r.ok} ok, ${r.failed} failed`]; });
  return { svg: `<svg viewBox="0 0 ${W} ${H}" role="img">${cells}</svg>`, rows };
}

const key = items => `<div class="key">${items.map(([c, l]) => `<span><i style="background:${c}"></i>${esc(l)}</span>`).join('')}</div>`;
const fig = (title, svg, caption, k = '') => raw(`<figure class="mv"><figcaption><b>${esc(title)}</b></figcaption>${k}${svg}<figcaption>${esc(caption)}</figcaption></figure>`, `**${title}.** ${caption}`);

const CHARTS = {
  'base-gov-pt': L => {
    const rows = Object.entries(L.places || {}).map(([pl, cs]) => [placeName(pl), cs.length, cs.reduce((n, c) => n + (c.price_eur || 0), 0), pl]).sort((a, b) => b[1] - a[1]);
    const svg = bars(rows.map(r => [r[0], r[1], `${r[0]}: ${num(r[1])} contracts, ${num(Math.round(r[2]))} euros as recorded`]), { colour: l => l === 'Lisboa' ? 'var(--lx)' : 'var(--al)' });
    return [fig('Contracts by council, last 90 days', svg, `Count of contracts published on the Portal BASE in the window, by contracting council. Source: IMPIC, Portal BASE (dados.gov.pt), read ${L.read_at}. Licence: public domain (Outra (Domínio Público), other-pd), as dados.gov.pt states it.`, key([['var(--lx)', 'Lisboa'], ['var(--al)', 'Algarve']])),
      table(['Council', 'Contracts', 'Value as recorded (euros)'], rows.map(r => [r[0], num(r[1]), num(Math.round(r[2]))]))];
  },
  'eurostat-tourism': L => {
    const m = (L.rows || []).filter(r => r.dataset === 'tour_occ_nim' && r.geo === 'PT');
    const months = [...new Set(m.map(r => r.time))].sort();
    const val = (pt, t) => { const r = m.find(x => x.partner === pt && x.time === t); return r ? r.nights : null; };
    const S = [{ name: 'Residents of Portugal', colour: 'var(--s1)', values: months.map(t => val('DOM', t)) }, { name: 'Visitors from abroad', colour: 'var(--s2)', values: months.map(t => val('FOR', t)) }];
    return [fig('Nights in tourist accommodation, Portugal, by month', lines(S, months), `Nights spent by residents of Portugal and by visitors from abroad. Source: Eurostat (tour_occ_nim), read ${L.read_at}. Reuse authorised with the source acknowledged (Commission Decision of 12 December 2011).`, key([['var(--s1)', S[0].name], ['var(--s2)', S[1].name]])),
      table(['Month', S[0].name, S[1].name], months.map((t, i) => [t, S[0].values[i] == null ? '-' : num(S[0].values[i]), S[1].values[i] == null ? '-' : num(S[1].values[i])]).reverse())];
  },
  'events-pt': L => {
        const rows = Object.entries(L.places || {}).map(([pl, es]) => [placeName(pl), es.length]).sort((a, b) => b[1] - a[1]);
    return [fig('Events listed, by place', bars(rows, { colour: l => l === 'Lisboa' ? 'var(--lx)' : 'var(--al)' }), `Events on now or in the next 60 days, by place. Sources: Câmara Municipal de Lagos, Câmara Municipal de Tavira and Teatro das Figuras (Faro), read ${L.read_at}. No reuse licence found: counts are ours, each event links to its source.`, key([['var(--al)', 'Algarve'], ['var(--lx)', 'Lisboa']])),
      table(['Place', 'Events'], rows.map(r => [r[0], num(r[1])]))];
  },
};

/** The Visualisation section of one source page: its chart (where one is built) and the 14-day coverage strip. */
export function vizSections(s) {
  const L = readJson(`data/${s.id}/latest.json`), out = [h('Visualisation')];
  if (L && CHARTS[s.id]) { try { out.push(...CHARTS[s.id](L)); } catch { out.push(p('The chart could not be built from this read.')); } }
  const cv = coverage(s.id);
  if (cv) out.push(fig('Reads in the last 14 days', cv.svg, 'One cell per run, oldest first: new data, the same as before, or refused or failed. Our own record of our reads (CC BY 4.0).', key([['var(--new)', 'new data'], ['var(--same)', 'same as before'], ['var(--bad)', 'refused or failed']])),
    raw('<details class="hl-fold"><summary>The runs as a table</summary>', ''), table(['Run (UTC)', 'Result', 'Requests'], cv.rows.slice().reverse()), raw('</details>', ''));
  return out.length > 1 ? out : [];
}

/** The /sources/map/ index: one row per source. */
export function mapIndex(sources) {
  const cls = s => { const r = String(s.card.terms?.republish || '').toLowerCase(); return /closed|not to be used/.test(r) ? 'closed' : /^yes/.test(r) ? 'yes' : /condition/.test(r) ? 'with conditions' : /link|metadata|reference|unclear/.test(r) ? 'facts and links only' : 'see the page'; };
  const rows = sources.map(s => [`[${s.card.title}](/sources/${s.id}/)`, s.card.publisher.split(/[,(]/)[0].trim(), cap(s.card.region) || '-', cls(s), s.card.schedule.cadence, `[latest.json](/api/v1/${s.id}/latest.json)`, s.read_at ? s.read_at.slice(0, 16).replace('T', ' ') : 'not read']);
  const flow = `<figure class="mv"><svg viewBox="0 0 ${W} 70" role="img"><title>How data flows: source, collector, data files, API, pages</title>${['Publisher', 'Collector (code)', 'data/<id>/', 'API /api/v1/', 'Pages and agents'].map((t, i) => `<g><rect x="${10 + i * 150}" y="15" width="130" height="40" rx="6" fill="none" stroke="var(--rule)"/><text class="tl" x="${75 + i * 150}" y="40" text-anchor="middle">${esc(t)}</text>${i < 4 ? `<text class="tx" x="${145 + i * 150}" y="40" text-anchor="middle">→</text>` : ''}</g>`).join('')}</svg><figcaption>Every source follows the same path: the publisher's data is read by code, kept as the latest read and every read's record, served by the API, and used by pages and agents.</figcaption></figure>`;
  return [p('Every source this site reads: who publishes it, whether we may republish it, how often we read it, and where its data lands. Each name opens its page, with the mapping, a chart and the run history.'),
    raw(flow, 'Flow: publisher → collector → data/<id>/ → API → pages and agents.'),
    table(['Source', 'Publisher', 'Region', 'Republish', 'Our schedule', 'Data', 'Last read (UTC)'], rows)];
}
