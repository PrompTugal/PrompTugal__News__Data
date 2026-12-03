// GeoJSON (dados.gov.pt, including ArcGIS FeatureServer query output with f=geojson): each feature to one row of its
// properties plus its geometry, coordinates rounded to 6 decimals (about 0.1 m). Personal columns are dropped.
// cl-6.data, 3 Dec 2026. Pure: parseGeoJson(bytes, meta) returns the <sha256>.clean.json object.
import { decode, typed, columnType, personalColumn, header, cleanText, MAX_ROWS } from './common.mjs'

export const VERSION = 'geojson/1'
const GEOMS = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'])
const MAX_COORDS = 2000000

function round(c, budget) {
    if (typeof c === 'number') { budget.n++; if (!Number.isFinite(c)) throw new Error('a coordinate is not a number'); return Math.round(c * 1e6) / 1e6 }
    if (!Array.isArray(c)) throw new Error('bad coordinates')
    return c.map(x => round(x, budget))
}

export function parseGeoJson(bytes, meta) {
    const { text, encoding } = decode(bytes, meta?.encoding)
    let j; try { j = JSON.parse(text) } catch { throw new Error('not JSON') }
    if (j?.error) throw new Error('the file is an ArcGIS error answer, not data')
    const feats = j?.type === 'FeatureCollection' && Array.isArray(j.features) ? j.features : j?.type === 'Feature' ? [j] : null
    if (!feats) throw new Error('not a GeoJSON FeatureCollection')
    const truncated = feats.length > MAX_ROWS, use = feats.slice(0, MAX_ROWS)
    const props = use.map(f => (f && typeof f.properties === 'object' && f.properties) || {})
    const names = [...new Set(props.flatMap(p => Object.keys(p)))]
    const dropped = [], keep = []
    for (const n of names) { const why = personalColumn(n, props.map(p => p[n] == null ? '' : typeof p[n] === 'object' ? JSON.stringify(p[n]) : String(p[n]))); if (why) dropped.push({ column: n, why }); else keep.push(n) }
    const typedProps = props.map(p => Object.fromEntries(keep.map(n => [n, typeof p[n] === 'number' ? { v: p[n], t: Number.isInteger(p[n]) ? 'integer' : 'number' } : typeof p[n] === 'boolean' ? { v: p[n], t: 'boolean' } : typed(p[n] == null ? '' : typeof p[n] === 'object' ? JSON.stringify(p[n]) : p[n])])))
    const columns = keep.map(n => ({ name: cleanText(n), type: columnType(typedProps.map(p => p[n].t)) }))
    const budget = { n: 0 }, kinds = {}
    let noGeom = 0
    const rows = use.map((f, i) => {
        const g = f?.geometry
        let geometry = null
        if (g && GEOMS.has(g.type)) { geometry = { type: g.type, coordinates: round(g.coordinates, budget) }; kinds[g.type] = (kinds[g.type] || 0) + 1 } else noGeom++
        if (budget.n > MAX_COORDS) throw new Error(`more than ${MAX_COORDS} coordinates: not parsed`)
        return { ...Object.fromEntries(keep.map((n, k) => [columns[k].name, typedProps[i][n].v])), geometry }
    })
    const crs = j.crs?.properties?.name || null
    if (crs && !/4326|CRS84/i.test(crs)) throw new Error(`coordinates are in ${crs}, not WGS 84: not parsed`)
    return { header: header(meta, bytes, VERSION, { format: 'geojson', encoding, rows: rows.length, rows_in_file: feats.length, truncated,
        geometry_types: kinds, without_geometry: noGeom, coordinates: 'WGS 84 (EPSG:4326), rounded to 6 decimals', dropped }), columns, rows }
}
