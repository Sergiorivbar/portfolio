// Genera assets/mapa.svg (vista en planta) con la misma función de altura del 3D.
// Uso: node herramientas/generar-mapa.mjs
import { writeFileSync } from 'node:fs';
import { altura, puntoRuta, PARADAS } from '../js/terreno.js';

const N = 120, MIN = -10, MAX = 10, W = 1000;
const paso = (MAX - MIN) / N;
const X = (x) => ((x - MIN) / (MAX - MIN)) * W;
const H = [];
for (let j = 0; j <= N; j++) { H.push([]); for (let i = 0; i <= N; i++) H[j].push(altura(MIN + i * paso, MIN + j * paso)); }

function isolinea(nivel) {
  const segs = [];
  const interp = (x1, z1, h1, x2, z2, h2) => { const t = (nivel - h1) / (h2 - h1); return [x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x0 = MIN + i * paso, z0 = MIN + j * paso, x1 = x0 + paso, z1 = z0 + paso;
    const a = H[j][i], b = H[j][i + 1], c = H[j + 1][i + 1], d = H[j + 1][i];
    const pts = [];
    if ((a < nivel) !== (b < nivel)) pts.push(interp(x0, z0, a, x1, z0, b));
    if ((b < nivel) !== (c < nivel)) pts.push(interp(x1, z0, b, x1, z1, c));
    if ((c < nivel) !== (d < nivel)) pts.push(interp(x1, z1, c, x0, z1, d));
    if ((d < nivel) !== (a < nivel)) pts.push(interp(x0, z1, d, x0, z0, a));
    if (pts.length === 2) segs.push(pts);
    else if (pts.length === 4) { segs.push([pts[0], pts[1]]); segs.push([pts[2], pts[3]]); }
  }
  // encadenar segmentos en polilíneas
  const key = (p) => p[0].toFixed(4) + ',' + p[1].toFixed(4);
  const mapa = new Map();
  segs.forEach((s, k) => { for (const p of s) { const kk = key(p); if (!mapa.has(kk)) mapa.set(kk, []); mapa.get(kk).push(k); } });
  const usado = new Uint8Array(segs.length);
  const lineas = [];
  for (let k = 0; k < segs.length; k++) {
    if (usado[k]) continue;
    usado[k] = 1;
    const linea = [segs[k][0], segs[k][1]];
    for (const extremo of [1, 0]) {
      let seguir = true;
      while (seguir) {
        seguir = false;
        const p = extremo ? linea[linea.length - 1] : linea[0];
        for (const s of mapa.get(key(p)) || []) {
          if (usado[s]) continue;
          usado[s] = 1;
          const q = key(segs[s][0]) === key(p) ? segs[s][1] : segs[s][0];
          if (extremo) linea.push(q); else linea.unshift(q);
          seguir = true; break;
        }
      }
    }
    lineas.push(linea);
  }
  return lineas.map((l) => 'M' + l.filter((_, i) => i % 2 === 0 || i === l.length - 1).map((p) => X(p[0]).toFixed(1) + ' ' + X(p[1]).toFixed(1)).join('L')).join('');
}

let finas = '', maestras = '';
for (let k = -8; k <= 28; k++) {
  const nivel = k * 0.2;
  const d = isolinea(nivel);
  if (!d) continue;
  if (k % 5 === 0) maestras += d; else finas += d;
}
let ruta = '';
for (let i = 0; i <= 300; i++) { const p = puntoRuta(i / 300); ruta += (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + X(p[2]).toFixed(1); }
let rejilla = '';
for (let v = 100; v < W; v += 100) rejilla += `M${v} 0V${W}M0 ${v}H${W}`;
const marcas = PARADAS.map((p) => {
  const x = X(p.xz[0]).toFixed(1), y = X(p.xz[1]).toFixed(1);
  if (p.tipo === 'paso') return `<rect x="${x - 7}" y="${y - 7}" width="14" height="14" transform="rotate(45 ${x} ${y})" fill="#E8EBE8" stroke="#111412" stroke-width="3"/>`;
  if (p.tipo === 'cima') return `<path d="M${x} ${y - 16}L${+x + 14} ${+y + 10}H${x - 14}Z" fill="#FF4D00" stroke="#111412" stroke-width="3"/>`;
  return `<circle cx="${x}" cy="${y}" r="9" fill="#111412"/>`;
}).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" role="img" aria-label="Mapa de curvas de nivel con la ruta de Sergio Rivera: SMR, Abai Technologies, DAM, BNP Paribas y Fama 36 (trabajo actual)">
<rect width="${W}" height="${W}" fill="#E8EBE8"/>
<path d="${rejilla}" stroke="#111412" stroke-opacity=".08" stroke-width="1" fill="none"/>
<path d="${finas}" stroke="#111412" stroke-opacity=".26" stroke-width="1.1" fill="none" stroke-linejoin="round"/>
<path d="${maestras}" stroke="#111412" stroke-opacity=".55" stroke-width="2" fill="none" stroke-linejoin="round"/>
<path d="${ruta}" stroke="#E8EBE8" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<path d="${ruta}" stroke="#FF4D00" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
${marcas}
</svg>`;
writeFileSync(new URL('../assets/mapa.svg', import.meta.url), svg);
console.log('mapa.svg', (svg.length / 1024).toFixed(1), 'KB');
