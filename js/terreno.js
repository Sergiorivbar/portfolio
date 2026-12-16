// Relieve compartido: la MISMA función de altura que usa el vertex shader (mapa3d.js)
// y el generador del SVG estático (herramientas/generar-mapa.mjs).
export const TAM = 20;              // el plano va de -10 a 10 en x y z
export const CIMA = [5.4, -5.2];    // punto más alto: Fama 36

const fract = (x) => x - Math.floor(x);
function hash(px, py) {
  // hash sin seno (Dave Hoskins), idéntico al GLSL
  let x = fract(px * 0.1031), y = fract(py * 0.1031), z = fract(px * 0.1031);
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d; y += d; z += d;
  return fract((x + y) * z);
}
function ruido(px, py) {
  const ix = Math.floor(px), iy = Math.floor(py);
  const fx = px - ix, fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}
function fbm(px, py) {
  let a = 0.5, s = 0;
  for (let k = 0; k < 4; k++) {
    s += a * ruido(px, py);
    const nx = 1.6 * px - 1.2 * py, ny = 1.2 * px + 1.6 * py;
    px = nx; py = ny; a *= 0.5;
  }
  return s;
}
export function altura(x, z) {
  const dx = x - CIMA[0], dz = z - CIMA[1];
  const monte = 5.6 * Math.exp(-(dx * dx + dz * dz) / (2 * 5.2 * 5.2));
  const det = fbm(x * 0.23 + 3.7, z * 0.23 + 1.3);
  const cresta = 1 - Math.abs(fbm(x * 0.11 + 7.1, z * 0.11 + 2.9) * 2 - 1);
  return monte + det * 1.9 + cresta * 1.1 - 2.0;
}

export const GLSL_ALTURA = /* glsl */`
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1.,0.)), u.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), u.x), u.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int k=0;k<4;k++){ s += a*ruido(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
float altura(vec2 xz){
  vec2 d = xz - vec2(${CIMA[0].toFixed(2)}, ${CIMA[1].toFixed(2)});
  float monte = 5.6*exp(-dot(d,d)/(2.*5.2*5.2));
  float det = fbm(xz*.23 + vec2(3.7,1.3));
  float cresta = 1. - abs(fbm(xz*.11 + vec2(7.1,2.9))*2. - 1.);
  return monte + det*1.9 + cresta*1.1 - 2.0;
}`;

// Trazado del sendero: puntos de control (solo forma; no son paradas).
const RUTA = [[-7.6, 6.9], [-4.9, 5.6], [-5.6, 2.2], [-2.6, 0.4], [0.2, 2.2], [-0.4, -1.8], [2.6, -1.0], [1.6, -4.4], [CIMA[0], CIMA[1]]];

// Paradas: solo experiencia y formación (los proyectos van fuera de la ruta: no constan sus fechas).
// tipo: 'hito' (formación / empresa) o 'cima' (trabajo actual). idx = punto de control donde cae.
export const PARADAS = [
  { id: 'smr',  tipo: 'hito', corto: 'SMR',               idx: 0 },
  { id: 'abai', tipo: 'hito', corto: 'Abai Technologies', idx: 2 },
  { id: 'dam',  tipo: 'hito', corto: 'DAM',               idx: 4 },
  { id: 'bnp',  tipo: 'hito', corto: 'BNP Paribas',       idx: 6 },
  { id: 'utad', tipo: 'hito', corto: 'U-tad',             idx: 7 },
  { id: 'fama', tipo: 'cima', corto: 'Fama 36',           idx: 8 },
].map((p) => ({ ...p, xz: RUTA[p.idx] }));

// Catmull-Rom uniforme por los puntos de control: el punto k cae en u = k/(n-1)
export function puntoRuta(u) {
  const P = RUTA;
  const n = P.length - 1;
  const s = Math.min(Math.max(u, 0), 1) * n;
  const i = Math.min(Math.floor(s), n - 1), t = s - i;
  const p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, n)];
  const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const x = cr(p0[0], p1[0], p2[0], p3[0]), z = cr(p0[1], p1[1], p2[1], p3[1]);
  return [x, altura(x, z), z];
}
export const uParada = (i) => PARADAS[i].idx / (RUTA.length - 1);
