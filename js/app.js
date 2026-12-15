import { PARADAS, puntoRuta, uParada } from './terreno.js';

const raiz = document.documentElement;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const n2 = (i) => String(i + 1).padStart(2, '0');
const corto = (p) => p.corto.replace(' Technologies', '');

/* ── menú móvil ── */
const nav = $('#nav'), menuBtn = $('.menu-btn');
function cerrarMenu() { nav.classList.remove('abierto'); menuBtn.setAttribute('aria-expanded', 'false'); }
menuBtn.addEventListener('click', () => {
  const abrir = !nav.classList.contains('abierto');
  nav.classList.toggle('abierto', abrir);
  menuBtn.setAttribute('aria-expanded', String(abrir));
  if (abrir) $('a', nav).focus();
});
nav.addEventListener('click', (e) => { if (e.target.closest('a')) cerrarMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('abierto')) { cerrarMenu(); menuBtn.focus(); } });

/* ── sección actual en la barra ── */
const enlaces = new Map($$('a', nav).map((a) => [a.getAttribute('href').slice(1), a]));
const ioNav = new IntersectionObserver((ents) => {
  for (const e of ents) if (e.isIntersecting) {
    enlaces.forEach((a) => a.removeAttribute('aria-current'));
    enlaces.get(e.target.id)?.setAttribute('aria-current', 'true');
  }
}, { rootMargin: '-45% 0px -50% 0px' });
enlaces.forEach((_, id) => { const s = document.getElementById(id); if (s) ioNav.observe(s); });

/* ── reveals sutiles (títulos que se destapan, cifras que se asientan) ── */
if (!reducido) {
  raiz.classList.add('anim');
  $$('.sec__t, .caso__t, .proy__t, .contacto__t').forEach((el) => el.classList.add('rv-titulo'));
  $$('.cifra, .cotas b, .ia__n').forEach((el) => el.classList.add('rv-cifra'));
  const io = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) { e.target.classList.add('visto'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -12% 0px' });
  $$('.rv-titulo, .rv-cifra').forEach((el) => io.observe(el));
}

/* ── perfil de elevación (SVG) ── */
const perfil = $('#perfil'), marcas = $('#perfil-marcas');
const HMIN = -1.6, HMAX = 5.8;
const yPerfil = (h) => 112 - ((h - HMIN) / (HMAX - HMIN)) * 104;
let perfilPos, perfilClip, marcasEls = [];
(function construirPerfil() {
  let d = '';
  for (let i = 0; i <= 200; i++) { const p = puntoRuta(i / 200); d += (i ? 'L' : 'M') + (i * 5).toFixed(1) + ' ' + yPerfil(p[1]).toFixed(1); }
  perfil.innerHTML = `<defs><clipPath id="hecho"><rect x="0" y="-10" width="1000" height="140"/></clipPath></defs>
    <path class="area" d="${d}L1000 120L0 120Z"/><path class="linea" d="${d}"/><path class="hecho" clip-path="url(#hecho)" d="${d}"/>`;
  perfilClip = perfil.querySelector('clipPath rect');
  PARADAS.forEach((p, i) => {
    const x = uParada(i) * 100;
    const s = document.createElement('span'); s.style.left = x + '%'; s.textContent = `${n2(i)} ${corto(p)}`;
    const l = document.createElement('i'); l.style.left = x + '%';
    marcas.append(l, s); marcasEls.push(s);
  });
  perfilPos = document.createElement('b'); perfilPos.className = 'perfil__pos'; marcas.appendChild(perfilPos);
  const eje = document.createElement('div'); eje.className = 'perfil__eje';
  eje.innerHTML = '<span>2022 · salida</span><span>Perfil de la ruta</span><span>Hoy</span>';
  $('.perfil').appendChild(eje);
})();
function moverPerfil(u, activa) {
  perfilClip.setAttribute('width', (u * 1000).toFixed(1));
  const h = perfil.getBoundingClientRect().height || 64;
  perfilPos.style.left = u * 100 + '%';
  perfilPos.style.top = (yPerfil(puntoRuta(u)[1]) / 120) * h + 'px';
  marcasEls.forEach((m, i) => m.classList.toggle('activo', i === activa));
}

/* ── mapa en planta (modo fijo) ── */
function modoFijo() {
  raiz.classList.remove('m3d'); raiz.classList.add('mfijo');
  const ol = $('#planta-pines');
  if (!ol.children.length) PARADAS.forEach((p, i) => {
    const li = document.createElement('li');
    li.style.left = ((p.xz[0] + 10) / 20) * 100 + '%';
    li.style.top = ((p.xz[1] + 10) / 20) * 100 + '%';
    li.textContent = p.tipo === 'cima' ? `${n2(i)} ${p.corto} · hoy` : `${n2(i)} ${corto(p)}`;
    if (p.tipo === 'cima') li.className = 'cima';
    ol.appendChild(li);
  });
  moverPerfil(1, -1);
}

/* ── modo 3D ── */
async function modo3D() {
  // GSAP y ScrollTrigger solo se piden aquí: en móvil y con movimiento reducido no se descargan
  const cargar = (src) => new Promise((ok, mal) => { const t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = mal; document.head.appendChild(t); });
  const [{ crearMapa }] = await Promise.all([import('./mapa3d.js'), cargar('vendor/gsap.min.js').then(() => cargar('vendor/ScrollTrigger.min.js'))]);
  const lienzo = $('.lienzo'), canvas = $('.lienzo__gl');
  const mapa = crearMapa(canvas);
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);

  // pines HTML (se colocan proyectando los puntos 3D)
  const capa = $('#pines');
  const pines = PARADAS.map((p, i) => {
    const d = document.createElement('div');
    d.className = 'pin pin--' + p.tipo;
    d.innerHTML = `<i></i><span>${n2(i)} ${p.corto}</span>`;
    capa.appendChild(d); return d;
  });
  const fichas = new Map($$('.ficha').map((f) => [+f.dataset.i, f]));
  const guia = $('#guia'), guiaL = $('line', guia), guiaC = $('circle', guia);

  // tramos del scroll: cada parada tiene un peso (los proyectos pasan más rápido)
  const A = 0.06, B = 0.94;
  const pesos = PARADAS.map((p) => (p.tipo === 'cima' ? 1.2 : 1));
  const total = pesos.reduce((a, b) => a + b, 0);
  const cortes = [A]; pesos.forEach((w) => cortes.push(cortes[cortes.length - 1] + (w / total) * (B - A)));
  const MOV = 0.42; // fracción de cada tramo dedicada a moverse; el resto, parado en el hito
  const suave = (x) => { x = Math.min(Math.max(x, 0), 1); return x * x * (3 - 2 * x); };
  const ancla = [0, ...pesos.map((_, i) => cortes[i] + (cortes[i + 1] - cortes[i]) * (i === 0 ? 0.5 : (MOV + 1) / 2)), 1];

  const prox = { h: 0, r: 0 };
  const e = { h: 0, u: 0, k: 0, fin: 0, foco: -1, focoA: 0, prog: 1, rev: 1, desplaza: 0.24 };
  const mapaEl = $('.mapa');
  function calcular() {
    const { h, r } = prox;
    e.h = h; e.fin = 0; e.foco = -1; e.focoA = 0;
    e.desplaza = 0.24 - 0.08 * suave(h);
    if (r <= A) {
      e.k = suave(r / A); e.u = 0; e.prog = 1 - e.k; e.rev = 1 - e.k;
      if (r > A * 0.5) { e.foco = 0; e.focoA = suave((r - A * 0.5) / (A * 0.5)); }
    } else if (r >= B) {
      e.k = 1; e.u = 1; e.prog = 1; e.fin = suave((r - B) / (1 - B)); e.rev = 1; e.foco = PARADAS.length - 1; e.focoA = 1 - e.fin * 0.6;
    } else {
      e.k = 1;
      let i = 0; while (i < PARADAS.length - 1 && r > cortes[i + 1]) i++;
      const f = (r - cortes[i]) / (cortes[i + 1] - cortes[i]);
      const u0 = mapa.uParada(Math.max(i - 1, 0)), u1 = mapa.uParada(i);
      const m = i === 0 ? 1 : suave(f / MOV);
      e.u = u0 + (u1 - u0) * m;
      e.prog = e.u;
      e.foco = i; e.focoA = i === 0 ? 1 : suave((f - MOV * 0.8) / 0.2);
      e.rev = suave((e.u - 0.86) / 0.14);
    }
    return e;
  }

  let activa = -1, cajaFicha = null;
  function activar(i) {
    if (i === activa) return;
    fichas.get(activa)?.classList.remove('activa');
    pines[activa]?.classList.remove('activo');
    activa = i;
    const f = fichas.get(i);
    if (f) { f.classList.add('activa'); cajaFicha = null; }
    pines[i]?.classList.add('activo');
  }

  let pendiente = false, visible = true, primera = true;
  const pedir = () => { if (!pendiente && visible) { pendiente = true; requestAnimationFrame(pintar); } };
  function pintar() {
    pendiente = false;
    const st = calcular();
    mapa.aplicar(st);
    mapa.render();
    const pos = mapa.proyectar();
    // salida sincronizada: al final del pin se apagan perfil, ficha y etiquetas (el perfil primero)
    // y luego todo el bloque se va junto con el scroll
    mapaEl.style.setProperty('--salida', st.fin.toFixed(3));
    // sin etiquetas fantasma: ninguna etiqueta por encima del marco ni por debajo del borde superior del perfil
    const bordeInf = Math.min(limInf, perfilEl.getBoundingClientRect().top - canvas.getBoundingClientRect().top - 14);
    for (let i = 0; i < pines.length; i++) {
      const o = pos[i];
      if (o.y < limSup || o.y > bordeInf || st.fin > 0.35) o.ok = false;
      pines[i].classList.toggle('oculto', !o.ok);
      if (o.ok) pines[i].style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`;
    }
    const enRuta = prox.r > A * 0.5;
    activar(enRuta ? Math.max(st.foco, 0) : -1);
    moverPerfil(enRuta ? st.u : 0, enRuta ? activa : -1);
    // línea guía ficha → hito
    const o = activa >= 0 ? pos[activa] : null;
    if (o && o.ok && st.focoA > 0.6 && st.fin === 0) {
      if (!cajaFicha) { const b = fichas.get(activa).getBoundingClientRect(); const c = canvas.getBoundingClientRect(); cajaFicha = { x: b.right - c.left, y: b.top - c.top + 22 }; }
      guiaL.setAttribute('x1', cajaFicha.x); guiaL.setAttribute('y1', cajaFicha.y);
      guiaL.setAttribute('x2', o.x); guiaL.setAttribute('y2', o.y);
      guiaC.setAttribute('cx', cajaFicha.x); guiaC.setAttribute('cy', cajaFicha.y);
      guia.classList.add('on');
    } else guia.classList.remove('on');
    if (primera) { primera = false; setTimeout(() => lienzo.classList.add('listo'), 250); }
  }

  let limSup = 0, limInf = 9999;
  const perfilEl = $('.perfil');
  function medir() {
    mapa.tamano(lienzo.clientWidth, lienzo.clientHeight, e.desplaza); cajaFicha = null;
    limSup = 34;
    limInf = lienzo.clientHeight - 40;
    pedir();
  }
  medir();
  let tRes; addEventListener('resize', () => { clearTimeout(tRes); tRes = setTimeout(medir, 120); });

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) pedir(); }).observe($('.mapa'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir(); });

  gsap.to(prox, { h: 1, ease: 'none', onUpdate: pedir,
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.6 } });
  gsap.to(prox, { r: 1, ease: 'none', onUpdate: pedir,
    scrollTrigger: {
      trigger: '.ruta', start: 'top top', end: () => '+=' + Math.round(innerHeight * 6.2), pin: true, scrub: 0.8,
      snap: { snapTo: ancla, inertia: false, directional: true, duration: { min: 0.25, max: 0.6 }, delay: 0.12, ease: 'power1.inOut' },
    } });
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  pedir();
}

if (raiz.classList.contains('m3d')) {
  modo3D().catch((err) => { console.info('Mapa 3D no disponible, uso el mapa en planta.', err?.message || ''); modoFijo(); });
} else modoFijo();
