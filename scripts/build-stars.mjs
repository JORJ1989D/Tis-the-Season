// Builds data/stars.json (compact [raDeg, decDeg, mag, bv] rows) from the d3-celestial star catalog (stars.6.json, magnitude <= 6.0,
// derived from Hipparcos/Tycho data, BSD-licensed package). Usage: node scripts/build-stars.mjs path/to/stars.6.json
import { readFileSync, writeFileSync } from 'node:fs';
const src = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rows = src.features.map(f => { const [lon, lat] = f.geometry.coordinates; const ra = lon < 0 ? lon + 360 : lon; return [Math.round(ra * 1000) / 1000, Math.round(lat * 1000) / 1000, Number(f.properties.mag), Number(f.properties.bv) || 0.6]; });
rows.sort((a, b) => a[2] - b[2]);
writeFileSync(new URL('../data/stars.json', import.meta.url), JSON.stringify(rows));
console.log('stars', rows.length, 'brightest', rows[0]);
