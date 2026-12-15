// Mapa 3D: un solo canvas, un plano desplazado en el vertex shader, render bajo demanda.
import * as THREE from '../vendor/three.module.min.js';
import { GLSL_ALTURA, PARADAS, puntoRuta, uParada, altura, CIMA } from './terreno.js';

THREE.ColorManagement.enabled = false; // colores hex tal cual, sin conversión lineal
const PAPEL = new THREE.Color('#E8EBE8'), TINTA = new THREE.Color('#111412'), ACENTO = new THREE.Color('#FF4D00');

export function crearMapa(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(PAPEL, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // sin conversión: el papel del canvas = el papel del CSS
  const escena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

  // ── Terreno: un plano 96×96 desplazado en GPU ──
  const geo = new THREE.PlaneGeometry(26, 26, 96, 96);
  geo.rotateX(-Math.PI / 2);
  const uniT = {
    uPapel: { value: PAPEL }, uTinta: { value: TINTA }, uAcento: { value: ACENTO },
    uFoco: { value: new THREE.Vector2(0, 0) }, uFocoA: { value: 0 }, uNiebla: { value: new THREE.Vector2(27, 48) },
  };
  const terreno = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: uniT,
    vertexShader: /* glsl */`
      ${GLSL_ALTURA}
      varying float vH; varying vec3 vN; varying vec2 vXZ; varying float vDist;
      void main(){
        vec3 p = position;
        float h = altura(p.xz);
        float e = .12;
        vN = normalize(vec3(h - altura(p.xz + vec2(e, 0.)), e, h - altura(p.xz + vec2(0., e))));
        p.y = h; vH = h; vXZ = p.xz;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uPapel, uTinta, uAcento; uniform vec2 uFoco, uNiebla; uniform float uFocoA;
      varying float vH; varying vec3 vN; varying vec2 vXZ; varying float vDist;
      float linea(float v, float w){ float d = fwidth(v); float f = abs(fract(v - .5) - .5); return (1. - smoothstep(d * (w - .6), d * (w + .6), f)) * (1. - smoothstep(.22, .5, d)); } // se apaga en ángulos rasantes (sin dientes)
      void main(){
        vec3 n = normalize(vN);
        float luz = clamp(dot(n, normalize(vec3(-.55, .75, -.35))), 0., 1.);
        vec3 col = uPapel * (.84 + .2 * luz);
        float fina = linea(vH / .2, 1.);
        float maestra = linea(vH, 1.9);
        float rej = max(linea(vXZ.x / 2., .7), linea(vXZ.y / 2., .7));
        col = mix(col, uTinta, rej * .07);
        col = mix(col, uTinta, fina * .26);
        col = mix(col, uTinta, maestra * .55);
        float d = length(vXZ - uFoco);
        float fw = fwidth(d);
        // un solo anillo fino (~1,5 px) al 60 %, que se asienta de 0,96 a 1 al llegar
        float rA = .46 * (.96 + .04 * uFocoA);
        float anillo = (1. - smoothstep(fw * .55, fw * 1.3, abs(d - rA))) * uFocoA * .6;
        col = mix(col, uAcento, anillo);
        float borde = smoothstep(8.5, 12.6, max(abs(vXZ.x), abs(vXZ.y)));
        float lejos = smoothstep(uNiebla.x, uNiebla.y, vDist);
        col = mix(col, uPapel, max(borde, lejos));
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  escena.add(terreno);

  // ── Sendero: tramo hecho (tubo naranja) + tramo pendiente (línea fina a trazos, tinta al 45 %) ──
  const pts = [];
  for (let i = 0; i <= 300; i++) { const p = puntoRuta(i / 300); pts.push(new THREE.Vector3(p[0], p[1] + 0.07, p[2])); }
  const curva = new THREE.CatmullRomCurve3(pts);
  // u de la ruta (parámetro de puntoRuta) → fracción de longitud del tubo, para que el naranja acabe justo en el hito
  const acum = [0]; for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const largo = acum[acum.length - 1];
  const fracLargo = (u) => { const x = Math.min(Math.max(u, 0), 1) * 300, i = Math.min(Math.floor(x), 299); return (acum[i] + (acum[i + 1] - acum[i]) * (x - i)) / largo; };
  const uniS = { uProg: { value: 1 }, uAcento: { value: ACENTO }, uTinta: { value: TINTA }, uPapel: { value: PAPEL } };
  const sendero = new THREE.Mesh(new THREE.TubeGeometry(curva, 400, 0.028, 5, false), new THREE.ShaderMaterial({
    uniforms: uniS,
    vertexShader: `varying float vU; void main(){ vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uProg; uniform vec3 uAcento; varying float vU;
      void main(){ if (vU > uProg + .001) discard; gl_FragColor = vec4(uAcento, 1.); }`,
  }));
  escena.add(sendero);
  const ptsL = curva.getSpacedPoints(900);
  const geoL = new THREE.BufferGeometry().setFromPoints(ptsL);
  geoL.setAttribute('u', new THREE.Float32BufferAttribute(ptsL.map((_, i) => i / (ptsL.length - 1)), 1));
  const pendiente = new THREE.Line(geoL, new THREE.ShaderMaterial({
    uniforms: uniS, transparent: true, depthWrite: false,
    vertexShader: `attribute float u; varying float vU; void main(){ vU = u; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uProg; uniform vec3 uTinta; varying float vU;
      void main(){ if (vU < uProg - .001 || fract(vU * 300.) > .5) discard; gl_FragColor = vec4(uTinta, .55); }`,
  }));
  pendiente.renderOrder = 1;
  escena.add(pendiente);

  // ── Bandera de la cima (Fama 36): mástil en tinta + paño naranja con "SR" en papel ──
  // Geometría fija (ondulación horneada en los vértices): no necesita animarse, así que el render sigue siendo bajo demanda.
  const cimaY = altura(CIMA[0], CIMA[1]);
  const ALTO_MASTIL = 2.1, PANO = [1.75, 1.08];
  const mastil = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, ALTO_MASTIL, 10),
    new THREE.MeshBasicMaterial({ color: TINTA }));
  mastil.position.set(CIMA[0], cimaY + ALTO_MASTIL / 2, CIMA[1]);
  escena.add(mastil);
  const remate = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ color: TINTA }));
  remate.position.set(CIMA[0], cimaY + ALTO_MASTIL + 0.03, CIMA[1]);
  escena.add(remate);

  const tela = document.createElement('canvas'); tela.width = 512; tela.height = 320;
  const t2 = tela.getContext('2d');
  const pintarTela = () => {
    t2.fillStyle = '#FF4D00'; t2.fillRect(0, 0, 512, 320);
    t2.fillStyle = '#111412'; t2.fillRect(0, 0, 34, 320);             // vaina junto al mástil
    t2.fillStyle = '#111412'; t2.textAlign = 'center'; t2.textBaseline = 'middle';
    t2.font = '800 200px Bricolage, "Arial Narrow", Arial, sans-serif';
    t2.fillText('SR', 274, 176);
  };
  pintarTela();
  const texTela = new THREE.CanvasTexture(tela);
  texTela.colorSpace = THREE.NoColorSpace; texTela.anisotropy = 4;
  if (document.fonts && document.fonts.load) document.fonts.load('800 200px Bricolage').then(() => { pintarTela(); texTela.needsUpdate = true; render(); }).catch(() => {});

  const geoPano = new THREE.PlaneGeometry(PANO[0], PANO[1], 28, 6);
  geoPano.translate(PANO[0] / 2, 0, 0);                              // borde izquierdo pegado al mástil
  const pos = geoPano.attributes.position, sombra = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), k = x / PANO[0];
    const onda = Math.sin(x * 5.2 - 0.6) * 0.09 * k + Math.sin(x * 9 + y * 3) * 0.018 * k;
    pos.setZ(i, onda);
    pos.setY(i, y - 0.06 * k * k);                                   // cae un poco en la punta
    sombra[i] = 0.84 + 0.16 * Math.cos(x * 5.2 - 0.6);                  // pliegues: luz horneada
  }
  geoPano.setAttribute('sombra', new THREE.BufferAttribute(sombra, 1));
  const uniA = { uTela: { value: texTela }, uRev: { value: 1 } };
  const pano = new THREE.Mesh(geoPano, new THREE.ShaderMaterial({
    uniforms: uniA, side: THREE.DoubleSide, transparent: true,
    vertexShader: `uniform float uRev; attribute float sombra; varying vec2 vUv; varying float vS;
      void main(){ vUv = uv; vS = sombra; vec3 p = position; p.x *= max(uRev, .001); p.z *= uRev;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D uTela; uniform float uRev; varying vec2 vUv; varying float vS;
      void main(){ vec2 uv = vUv; if (!gl_FrontFacing) uv.x = 1. - uv.x;     // el "SR" se lee igual por las dos caras
        vec3 c = texture2D(uTela, uv).rgb * vS;
        gl_FragColor = vec4(c, smoothstep(0., .08, uRev)); }`,
  }));
  pano.position.set(CIMA[0], cimaY + ALTO_MASTIL - PANO[1] / 2 - 0.02, CIMA[1]);
  pano.rotation.y = -0.55;                                            // de cara a la vista general de la ruta
  pano.renderOrder = 2;
  escena.add(pano);

  // ── Cámara ──
  const paradas3D = PARADAS.map((p) => new THREE.Vector3(p.xz[0], altura(p.xz[0], p.xz[1]) + 0.08, p.xz[1]));
  const objetivo = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const vista = { w: 1, h: 1, desplaza: 0.2 };
  const VISTA_GENERAL = { t: new THREE.Vector3(0.3, 2.3, -0.9), r: 31, pol: 0.96, az: -0.12 };
  const VISTA_FINAL = { t: new THREE.Vector3(3.8, 5.4, -4.0), r: 14, pol: 1.02, az: 0.1 };
  const esferica = (v, out) => out.set(Math.sin(v.pol) * Math.sin(v.az), Math.cos(v.pol), Math.sin(v.pol) * Math.cos(v.az)).multiplyScalar(v.r).add(v.t);
  function vistaSeguir(u) {
    const p = puntoRuta(u);
    return { t: new THREE.Vector3(p[0], p[1], p[2]), r: 13 - 1.5 * u, pol: 1.0 - 0.08 * u, az: -0.55 + 0.75 * u };
  }
  const mezclaVista = (A, B, k) => ({ t: A.t.clone().lerp(B.t, k), r: A.r + (B.r - A.r) * k, pol: A.pol + (B.pol - A.pol) * k, az: A.az + (B.az - A.az) * k });

  function colocar(v) {
    esferica(v, tmp);
    const suelo = altura(tmp.x, tmp.z) + 1.4;
    if (tmp.y < suelo) tmp.y = suelo;
    cam.position.copy(tmp);
    objetivo.copy(v.t);
    cam.lookAt(objetivo);
  }

  function tamano(w, h, desplaza) {
    vista.w = w; vista.h = h; vista.desplaza = desplaza;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.setViewOffset(w, h, -w * desplaza, 0, w, h);
    cam.updateProjectionMatrix();
  }

  // estado = { modo: 'general'|'ruta', h (0-1 salida del hero), u (posición en el sendero), k (mezcla general→seguir), fin (0-1), foco (índice o -1), prog }
  function aplicar(e) {
    let v;
    if (e.fin > 0) v = mezclaVista(vistaSeguir(1), VISTA_FINAL, e.fin);
    else if (e.k < 1) v = mezclaVista({ ...VISTA_GENERAL, r: VISTA_GENERAL.r - 1.6 * e.h, pol: VISTA_GENERAL.pol + 0.05 * e.h }, vistaSeguir(e.u), e.k);
    else v = vistaSeguir(e.u);
    colocar(v);
    uniS.uProg.value = e.prog >= 1 ? 1.01 : fracLargo(e.prog);
    uniA.uRev.value = e.rev;
    if (e.foco >= 0) { uniT.uFoco.value.set(PARADAS[e.foco].xz[0], PARADAS[e.foco].xz[1]); }
    uniT.uFocoA.value = e.focoA;
    if (Math.abs(vista.desplaza - e.desplaza) > 0.001) tamano(vista.w, vista.h, e.desplaza);
  }

  function render() { renderer.render(escena, cam); }

  // proyecta las paradas a píxeles CSS del canvas
  const salida = PARADAS.map(() => ({ x: 0, y: 0, ok: false }));
  function proyectar() {
    cam.updateMatrixWorld();
    for (let i = 0; i < paradas3D.length; i++) {
      tmp2.copy(paradas3D[i]).project(cam);
      const o = salida[i];
      o.ok = tmp2.z < 1 && tmp2.x > -1.1 && tmp2.x < 1.1 && tmp2.y > -1.1 && tmp2.y < 1.1;
      o.x = (tmp2.x * 0.5 + 0.5) * vista.w;
      o.y = (-tmp2.y * 0.5 + 0.5) * vista.h;
    }
    return salida;
  }

  function destruir() {
    escena.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    texM.dispose(); texA.dispose(); renderer.dispose();
  }

  return { tamano, aplicar, render, proyectar, destruir, uParada };
}
