{
const $ = id => document.getElementById(id);
const T = window.Trazos, H = window.Hojas, V = window.Vitral, TIPOS = window.Vidrio.TIPOS, MUESTRAS = window.MUESTRAS;
const enClaude = !!window.claude;

const v = (color, tipo, color2) => ({ color, tipo: tipo || 'catedral', color2: color2 || '#ffffff', precio: 0 });
const PALETAS = {
  'Clásica': [v('#1f3fa8', 'relieve'), v('#c81e3a'), v('#f0b323', 'martillado'), v('#2f8f6b'), v('#6b2fa0'), v('#8fc6ea', 'agua')],
  'Laguna':   [v('#0e6f8e', 'agua'), v('#46b3b0', 'veteado', '#d9f0e4'), v('#14407a'), v('#f2c879', 'opalescente'), v('#d9f0e4', 'burbujas'), v('#7fb7e0', 'nubes')],
  'Atardecer':[v('#e4572e', 'veteado', '#f6c04c'), v('#f6a03c'), v('#b3204d'), v('#5c1f5e'), v('#ffe0a3', 'opalescente'), v('#f7a7a0', 'nubes')],
  'Libélula': [v('#5f8f2f', 'veteado', '#c9d86a'), v('#b9cf5a'), v('#1f6a5c', 'agua'), v('#d58a2c', 'martillado'), v('#f3efc7', 'opalescente'), v('#7fc3b4', 'iridiscente')],
  'Glicina':  [v('#6a4bb5', 'veteado', '#c9b0f0'), v('#b79be8', 'nubes'), v('#35499e'), v('#e59ac4', 'opalescente'), v('#efe6ff', 'iridiscente'), v('#8ed0c6')],
  'Panal':    [v('#f0a01e', 'martillado'), v('#ffd257'), v('#c4621a', 'veteado', '#f3a53a'), v('#54301f', 'opalescente'), v('#dcedf0', 'iridiscente'), v('#ffb703')],
};
const CLAVE = 'trasluz-1', CLAVE_GUARDADOS = 'trasluz-guardados';
const MAX_VIDRIOS = 5000; // Puede haber uno por pieza.
const DE_PALETA = 6;      // Los primeros son los de la paleta y no se borran aunque no se usen.
const GEN = { familia: 'penrose', ancho: 40, alto: 50, pieza: 4, simetria: 10, semilla: 1, centrado: true, punta: 56, reparto: 'forma' };
const BASE = {
  nombre: '', patron: null, ancho: null, tolerancia: 1.5, espacio: 0, limites: V.LIMITES,
  vidrios: PALETAS['Clásica'], pincel: null, piezas: null, giros: {}, conColor: true, vista: 'luz', herramienta: 'elegir', solapa: 'dibujo',
  desperdicio: 30, plancha: [30, 30], gramos: 80, papel: 'a4', precioCinta: 0, precioEstanio: 0,
};
const copiar = x => JSON.parse(JSON.stringify(x));

// s es todo lo que se guarda. d es el dibujo, ya en piezas y en su tamaño final.
let s = null, base = null, d = null, claveBase = '', dificiles = [];
let atras = [], adelante = [], ultima = '';
// encima: la pieza bajo el puntero. foco: la del teclado. elegida: la que se tocó en Corte.
let encima = 0, foco = 0, elegida = 0, marcadas = [], elegidas = new Set(), luz = [0.4, 0.25], forma = 0;

const n1 = x => (Math.round(x * 10) / 10).toLocaleString('es-AR');
const n2 = x => (Math.round(x * 100) / 100).toLocaleString('es-AR');
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// Una pieza en blanco, sin vidrio todavía, lleva -1 en s.piezas.
const BLANCO = -1, SIN_VIDRIO = { color: '#ffffff', color2: '#ffffff', tipo: 'catedral', precio: 0, vacio: true };
const enBlanco = p => s.piezas[p.numero - 1] === BLANCO;
const todoEnBlanco = () => !!s.piezas?.length && s.piezas.every(i => i === BLANCO);
const vidrioDe = p => enBlanco(p) ? SIN_VIDRIO : s.vidrios[s.piezas[p.numero - 1]] || s.vidrios[0];
const giroDe = p => s.giros[p.numero] ?? (p.natural = p.natural ?? T.direccion(p));
const mismoVidrio = (a, b) => !a.vacio === !b.vacio && a.color === b.color && a.tipo === b.tipo && (!TIPOS[a.tipo].dos || a.color2 === b.color2);
const conVeta = p => !!TIPOS[vidrioDe(p).tipo].veta;
const esGen = () => s.patron.tipo === 'gen';

// ---------- calcular el dibujo ----------
let leidos = { svg: null, trazos: null };
function calcular() {
  const clave = JSON.stringify([esGen() ? s.patron.op : s.tolerancia, esGen() ? s.limites : 0]);
  if (clave !== claveBase || base?.patron !== s.patron) {
    base = null;
    if (esGen()) {
      const dis = V.generar(Object.assign({}, s.patron.op, { limites: s.limites }));
      if (dis) { base = T.desdeDiseno(dis); base.pieza = dis.pieza; base.redondo = dis.redondo; }
    } else {
      if (leidos.svg !== s.patron.svg) leidos = { svg: s.patron.svg, trazos: T.leerSvg(s.patron.svg)?.trazos };
      base = T.encontrar(leidos.trazos || [], s.tolerancia);
      if (!base.caja) base = null;
    }
    if (base) base.patron = s.patron;
    elegidas.clear(); elegida = 0;
    claveBase = clave;
  }
  const f = base && !esGen() && s.ancho ? s.ancho * 10 / base.caja.w : 1;
  d = base ? (f === 1 ? base : T.escalar(base, f)) : { piezas: [], unidas: [], abiertas: [], sobras: [], astillas: [], borde: [], caja: { x: 0, y: 0, w: 100, h: 100 }, vacio: true };
  d.piezas.forEach(p => { p.ruta = new Path2D(T.camino(p.curvas)); });
  // Un dibujo en blanco sigue en blanco aunque cambien sus piezas.
  if (todoEnBlanco() && s.piezas.length !== d.piezas.length) { s.piezas = d.piezas.map(() => BLANCO); s.giros = {}; }
  if (!s.piezas || s.piezas.length !== d.piezas.length || s.piezas.some(i => !(i < s.vidrios.length))) { s.piezas = repartir(); s.giros = {}; }
  dificiles = revisarCorte();
  forma++;
}

function repartir() {
  if (esGen()) return d.piezas.map(indiceGen);
  // A cada pieza, el vidrio menos usado que no tenga una vecina.
  const res = [], usos = s.vidrios.map(() => 0);
  for (const p of d.piezas) {
    const vecinos = new Set(p.vecinas.filter(n => n < p.numero).map(n => res[n - 1]));
    const orden = usos.map((u, i) => [u, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[1]);
    const i = orden.find(x => !vecinos.has(x)) ?? orden[0];
    usos[i] += p.area; res.push(i);
  }
  return res;
}
function indiceGen(p) {
  const o = s.patron.op, n = Math.min(6, s.vidrios.length), { w, h } = d.caja, [x, y] = p.centro;
  if (o.reparto === 'centro') return Math.min(n - 1, Math.floor(n * Math.hypot((x - w / 2) / w, (y - h / 2) / h) / (o.familia === 'roseton' ? 0.48 : 0.62)));
  if (o.reparto === 'caida') return Math.min(n - 1, Math.floor(n * y / h));
  if (o.reparto === 'mezcla') return Math.floor(V.azar(p.numero * 977 + o.semilla)() * n);
  const suerte = V.azar(o.semilla * 31 + 7), orden = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(suerte() * (i + 1)); [orden[i], orden[j]] = [orden[j], orden[i]]; }
  if (o.familia === 'penrose') {
    const anillo = Math.floor(Math.hypot(x - w / 2, y - h / 2) / (base.pieza * 26));
    return orden[(p.tipo * 2 + (o.centrado ? anillo : p.giro)) % n];
  }
  return orden[(p.tipo + (p.giro ? 3 : 0)) % n];
}

function revisarCorte() {
  const L = s.limites, res = [];
  for (const p of d.piezas) {
    const m = V.medir({ p: p.anillos[0] }), t = [];
    if (p.anillos.length > 1) t.push('tiene un agujero en el medio, y eso no se corta');
    if (m.roto) t.push('tiene una punta o un rincón muy cerrado');
    else if (!esGen()) {
      if (m.angulo < L.angulo - 0.5) t.push(`punta de ${Math.round(m.angulo)}°`);
      if (m.ancho < L.ancho - 0.05) t.push(`${n1(m.ancho)} mm en lo más angosto`);
      if (m.area < L.area - 0.005) t.push(`mide solo ${n1(m.area)} cm²`);
      if (m.hundido > L.hundido + 0.5) t.push('curva muy honda hacia adentro');
    }
    if (t.length) res.push({ numero: p.numero, t: t.join(', ') });
  }
  return res;
}

// Une los vidrios iguales y saca los que ya no se usan, así la compra los cuenta juntos.
function ordenarVidrios(q) {
  const primero = q.vidrios.map(g => q.vidrios.findIndex(x => mismoVidrio(x, g)));
  primero.forEach((j, i) => { if (!q.vidrios[j].precio) q.vidrios[j].precio = q.vidrios[i].precio; });
  const piezas = q.piezas.map(i => primero[i] ?? BLANCO), usados = new Set(piezas);
  const quedan = q.vidrios.map((_, i) => i).filter(i => i < DE_PALETA || usados.has(i));
  const nuevo = new Map(quedan.map((viejo, i) => [viejo, i]));
  q.piezas = piezas.map(i => nuevo.get(i) ?? BLANCO);
  q.vidrios = quedan.map(i => q.vidrios[i]);
}

// ---------- cambios y deshacer ----------
const foto = () => ({ nombre: s.nombre, patron: s.patron, ancho: s.ancho, tolerancia: s.tolerancia, vidrios: copiar(s.vidrios), piezas: s.piezas.slice(), giros: Object.assign({}, s.giros), espacio: s.espacio });
// `grupo` junta los pasos de un mismo control que se arrastra en un solo deshacer.
function cambiar(fn, o = {}) {
  if (!o.grupo || o.grupo !== ultima) { atras.push(foto()); if (atras.length > 100) atras.shift(); }
  ultima = o.grupo || ''; adelante = [];
  fn();
  if (o.dibujo) calcular();
  ordenarVidrios(s);
  actualizar();
}
document.addEventListener('change', () => { ultima = ''; });
function mover(desde, hacia) {
  if (!desde.length) return;
  hacia.push(foto()); Object.assign(s, desde.pop());
  ultima = '';
  calcular(); actualizar();
}

// ---------- validar lo que viene de afuera ----------
const esColor = c => /^#[0-9a-f]{6}$/i.test(c);
const entre = (x, a, b, si) => Number.isFinite(+x) && x !== null && x !== '' ? Math.min(b, Math.max(a, +x)) : si;
function sanear(q) {
  if (!q || typeof q !== 'object' || !q.patron) return null;
  const r = Object.assign(copiar(BASE), { nombre: String(q.nombre || '').slice(0, 60) });
  if (q.patron.tipo === 'gen') {
    const o = q.patron.op || {}, f = Object.hasOwn(V.FAMILIAS, String(o.familia)) ? o.familia : 'penrose', sim = V.FAMILIAS[f].simetrias;
    r.patron = { tipo: 'gen', op: { familia: f, ancho: entre(o.ancho, 15, 80, 40), alto: entre(o.alto, 15, 80, 50), pieza: entre(o.pieza, 2, 10, 4), simetria: sim.includes(o.simetria) ? o.simetria : sim[0], semilla: Math.round(entre(o.semilla, 1, 99999, 1)), centrado: !!o.centrado, punta: entre(o.punta, 46, 64, 56), reparto: ['forma', 'centro', 'caida', 'mezcla'].includes(o.reparto) ? o.reparto : 'forma' } };
  } else if (typeof q.patron.svg === 'string') r.patron = { tipo: 'svg', svg: q.patron.svg };
  else return null;
  const vidrio = g => g && esColor(g.color) ? { color: g.color, color2: esColor(g.color2) ? g.color2 : '#ffffff', tipo: Object.hasOwn(TIPOS, g.tipo) ? g.tipo : 'catedral', precio: entre(g.precio, 0, 1e9, 0) } : null;
  if (Array.isArray(q.vidrios)) {
    const l = q.vidrios.slice(0, MAX_VIDRIOS).map(vidrio).filter(Boolean);
    if (l.length) r.vidrios = l;
  }
  if (Array.isArray(q.piezas) && q.piezas.every(i => Number.isInteger(i) && i >= BLANCO && i < r.vidrios.length)) r.piezas = q.piezas.slice(0, 5000);
  if (q.giros && typeof q.giros === 'object') for (const [k, g] of Object.entries(q.giros).slice(0, 5000)) if (/^\d+$/.test(k) && Number.isFinite(+g)) r.giros[k] = ((Math.round(+g) % 180) + 180) % 180;
  r.ancho = q.ancho ? entre(q.ancho, 3, 200, null) : null;
  r.tolerancia = entre(q.tolerancia, 0, 5, 1.5); r.espacio = entre(q.espacio, 0, 3, 0);
  // Antes de que existieran los gramos, el espacio venía en 1 mm sin que nadie lo eligiera.
  if (q.gramos === undefined && r.espacio === 1) r.espacio = 0;
  const l = q.limites || {}; r.limites = { angulo: entre(l.angulo, 15, 60, 30), ancho: entre(l.ancho, 3, 30, 8), area: entre(l.area, 0.5, 10, 1.5), hundido: entre(l.hundido, 7, 40, 13) };
  r.pincel = vidrio(q.pincel) || copiar(r.vidrios[0]); r.conColor = q.conColor !== false;
  r.desperdicio = entre(q.desperdicio, 0, 100, 30);
  r.gramos = entre(q.gramos, 10, 400, 80);
  r.precioCinta = entre(q.precioCinta, 0, 1e9, 0); r.precioEstanio = entre(q.precioEstanio, 0, 1e9, 0);
  if (Object.hasOwn(H.PAPELES, String(q.papel))) r.papel = q.papel;
  if (Array.isArray(q.plancha)) r.plancha = [entre(q.plancha[0], 5, 200, 30), entre(q.plancha[1], 5, 200, 30)];
  if (['luz', 'frente', 'plantilla'].includes(q.vista)) r.vista = q.vista;
  if (['dibujo', 'vidrios', 'corte', 'compra'].includes(q.solapa)) r.solapa = q.solapa;
  return r;
}
// Solo lo que hace falta para rehacer el diseño, para archivos y enlaces.
const paraGuardar = () => { const { nombre, patron, ancho, tolerancia, espacio, limites, vidrios, piezas, giros, desperdicio, plancha, gramos, papel, precioCinta, precioEstanio } = s; return { trasluz: 1, nombre, patron, ancho, tolerancia, espacio, limites, vidrios, piezas, giros, desperdicio, plancha, gramos, papel, precioCinta, precioEstanio }; };

// Lo que cada uno elige una vez y sigue igual en el dibujo siguiente.
const ajustes = () => { const { desperdicio, plancha, gramos, papel, precioCinta, precioEstanio, espacio, limites } = s; return { desperdicio, plancha, gramos, papel, precioCinta, precioEstanio, espacio, limites }; };

// Abre un diseño y conserva lo que es de la persona y no del dibujo.
function abrir(q) {
  const r = sanear(q); if (!r) return 'Ese archivo no es un diseño de Trasluz.';
  if (r.patron.tipo === 'svg') {
    let l = null; try { l = T.leerSvg(r.patron.svg); } catch (_) { l = null; }
    if (!l || !l.trazos.length) return 'No encontré líneas en ese archivo. Tiene que ser un SVG con trazos, no una foto adentro de un SVG.';
    if (l.trazos.reduce((n, t) => n + t.length, 0) > 4000) return 'Ese dibujo tiene demasiadas líneas para esta página.';
  }
  if (s) { atras.push(foto()); adelante = []; ultima = ''; r.vista = s.vista === 'frente' ? 'frente' : 'luz'; r.solapa = s.solapa; }
  s = r; foco = encima = elegida = 0; elegidas.clear(); calcular(); ordenarVidrios(s);
  return '';
}

// ---------- dibujar ----------
const pintor = window.Vidrio.crear(), muestrario = window.Vidrio.crear();
let marco = null, pedido = 0;
const redibujar = () => { cancelAnimationFrame(pedido); pedido = requestAnimationFrame(dibujar); };

function dibujar() {
  const z = $('lienzo'); if (!d || !z.clientWidth || !z.clientHeight) return;
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  dpr = Math.min(dpr, Math.max(1, Math.sqrt(2.6e6 / (z.clientWidth * z.clientHeight))));
  const w = Math.round(z.clientWidth * dpr), h = Math.round(z.clientHeight * dpr);
  if (z.width !== w || z.height !== h) { z.width = w; z.height = h; }
  const c = z.getContext('2d'), { caja } = d, aire = Math.max(caja.w, caja.h) * 0.05;
  const k = Math.min(w / (caja.w + 2 * aire), h / (caja.h + 2 * aire));
  const x = w / 2 - (caja.x + caja.w / 2) * k, y = h / 2 - (caja.y + caja.h / 2) * k;
  marco = { k, x, y, dpr };
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  if (!d.piezas.length) return marcas(c);
  if (s.vista === 'plantilla') plantilla(c); else vitral(c, w, h);
  c.setTransform(k, 0, 0, k, x, y);
  // Blanco sobre los vidrios; rojo donde el blanco no se vería.
  const resalte = p => s.vista === 'plantilla' || enBlanco(p) ? '#c81e3a' : '#fff';
  const viendoVidrios = s.solapa === 'vidrios';
  if (viendoVidrios) for (const n of elegidas) {
    const p = d.piezas[n - 1], { ruta } = p;
    c.strokeStyle = '#14060c'; c.lineWidth = 6 * dpr / k; c.stroke(ruta);
    c.strokeStyle = resalte(p); c.lineWidth = 3 * dpr / k; c.stroke(ruta);
  }
  if (viendoVidrios && s.vista !== 'plantilla') {
    c.lineCap = 'round';
    for (const p of piezasElegidas()) if (conVeta(p)) { const f = new Path2D(T.flecha(p, giroDe(p))); c.strokeStyle = 'rgba(20,6,12,.8)'; c.lineWidth = 4.5 * dpr / k; c.stroke(f); c.strokeStyle = '#fff'; c.lineWidth = 1.8 * dpr / k; c.stroke(f); }
  }
  const m = d.piezas[(encima || foco || elegida) - 1];
  if (m) { c.strokeStyle = resalte(m); c.lineWidth = (viendoVidrios ? 1.5 : 2.5) * dpr / k; c.stroke(m.ruta); }
  if (s.solapa === 'corte') { numeros(c, m); if (s.vista === 'plantilla') uniones(c); }
  marcas(c);
}

// Por dónde se unen las hojas del PDF.
function uniones(c) {
  const { k, dpr } = marco, r = H.repartir(d, s.papel), { x, y, w, h } = d.caja, m = 5;
  c.beginPath();
  for (let i = 1; i < r.cols; i++) { const q = r.x0 + i * r.paso[0]; c.moveTo(q, y - m); c.lineTo(q, y + h + m); }
  for (let i = 1; i < r.filas; i++) { const q = r.y0 + i * r.paso[1]; c.moveTo(x - m, q); c.lineTo(x + w + m, q); }
  c.strokeStyle = '#1f3fa8'; c.lineWidth = 2 * dpr / k; c.setLineDash([8 * dpr / k, 6 * dpr / k]); c.stroke(); c.setLineDash([]);
}

// Los números de la plantilla, también sobre el vidrio. Los de las piezas difíciles van
// en un círculo rojo, igual que en la lista: teñir la pieza entera taparía su color.
function numeros(c, resaltada) {
  const { k, dpr } = marco, rojas = new Set(marcadas.map(q => q.numero));
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  for (const p of d.piezas) {
    const roja = rojas.has(p.numero);
    if (!roja && s.vista === 'plantilla') continue;
    const alto = Math.max(8 * dpr, Math.min(14 * dpr, p.aire * k * 0.8)) / k, [x, y] = p.centro;
    c.font = `600 ${alto}px Figtree,sans-serif`;
    if (roja) {
      c.fillStyle = p === resaltada ? '#fff' : '#ff7a6e'; c.strokeStyle = '#2a1210'; c.lineWidth = alto * 0.1;
      c.beginPath(); c.arc(x, y, Math.max(alto * 0.8, c.measureText(p.numero).width * 0.68), 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#2a1210';
    } else {
      c.strokeStyle = 'rgba(20,6,12,.85)'; c.lineWidth = alto * 0.3; c.strokeText(p.numero, x, y);
      c.fillStyle = '#fff';
    }
    c.fillText(p.numero, x, y);
  }
}

function vitral(c, w, h) {
  const { k, x, y, dpr } = marco, { caja } = d, grosor = Math.max(2.2 * dpr / k, Math.min(3.2, Math.max(caja.w, caja.h) / 55));
  const hoja = pintor.pintar({
    w, h, k, x, y, caja, luz, grosor, modo: s.vista === 'frente' ? 1 : 0, forma: [forma, w, h, k, x, y].join(),
    piezas: d.piezas.map(p => ({ ruta: p.ruta, vidrio: vidrioDe(p), giro: giroDe(p), numero: p.numero })),
  });
  if (s.vista === 'luz') {
    // Resplandor: el mismo vidrio muy achicado; al agrandarlo queda desenfocado.
    const m = document.createElement('canvas'); m.width = 18; m.height = Math.max(4, Math.round(18 * h / w));
    m.getContext('2d').drawImage(hoja, 0, 0, m.width, m.height);
    c.save(); c.globalAlpha = 0.45; c.imageSmoothingQuality = 'high'; c.drawImage(m, 0, 0, w, h); c.restore();
  }
  c.drawImage(hoja, 0, 0);
  c.setTransform(k, 0, 0, k, x, y); c.fillStyle = s.vista === 'luz' ? '#f3eee9' : '#cfc9c5';
  for (const p of d.piezas) if (enBlanco(p)) c.fill(p.ruta, 'evenodd');
  // Estaño: línea oscura con luz atrás, plateada sin ella.
  c.setTransform(k, 0, 0, k, x, y); c.lineJoin = c.lineCap = 'round';
  const pasos = s.vista === 'luz' ? [['#120a0d', 1], ['rgba(222,200,204,.32)', 0.22]] : [['#1c191d', 1], ['#77757c', 0.72], ['#c9c8cf', 0.26]];
  for (const [color, g] of pasos) { c.strokeStyle = color; c.lineWidth = grosor * g; for (const p of d.piezas) c.stroke(p.ruta); }
}

function plantilla(c) {
  const { k, x, y, dpr } = marco, { caja } = d;
  // En Corte, el número de las difíciles va en su círculo rojo.
  const conCirculo = new Set(s.solapa === 'corte' ? marcadas.map(q => q.numero) : []);
  c.setTransform(k, 0, 0, k, x, y);
  c.fillStyle = '#fff'; c.fillRect(caja.x - 5, caja.y - 5, caja.w + 10, caja.h + 10);
  c.lineJoin = c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const p of d.piezas) {
    const q = T.corte(p, s.espacio); q.ruta = q.ruta || new Path2D(q.d);
    if (s.conColor) { c.globalAlpha = 0.45; c.fillStyle = vidrioDe(p).color; c.fill(q.ruta, 'evenodd'); c.globalAlpha = 1; }
    c.strokeStyle = '#000'; c.lineWidth = dpr / k; c.stroke(q.ruta);
    if (conVeta(p)) c.stroke(new Path2D(T.flecha(p, giroDe(p))));
    if (conCirculo.has(p.numero)) continue;
    c.fillStyle = '#000'; c.font = `${T.cuerpo(p)}px sans-serif`; c.fillText(p.numero, p.centro[0], p.centro[1]);
  }
}

// ---------- cosas para revisar en un SVG ----------
let listaAvisos = [];
function avisos() {
  const res = [], cerca = (q, r) => Math.hypot(q[0] - r.q[0], q[1] - r.q[1]) < 2;
  for (const a of d.abiertas) res.push({ q: a.q, mal: true, lados: a.lados, t: `Esta línea de ${n1(a.largo / 10)} cm no cierra ninguna pieza. Queda afuera de la plantilla.` });
  for (const a of d.unidas) if (!res.some(r => cerca(a.q, r))) res.push({ q: a.q, t: `Había una separación de ${n2(a.d)} mm entre dos líneas. La cerré.` });
  for (const a of d.astillas) {
    const igual = res.find(r => cerca(a.q, r)), t = `Dos líneas casi encimadas dejaban una astilla de ${n2(a.area)} mm². La saqué.`;
    if (igual && !igual.mal) igual.t = t; else res.push({ q: a.q, t });
  }
  for (const a of d.sobras) if (!res.some(r => cerca(a.q, r))) res.push({ q: a.q, t: `Una línea se pasaba ${n2(a.largo)} mm. La recorté.` });
  return res;
}
const letra = i => i < 26 ? String.fromCharCode(65 + i) : String(i - 25);
function marcas(c) {
  const { k, x, y, dpr } = marco, u = dpr / k;
  c.setTransform(k, 0, 0, k, x, y);
  listaAvisos.forEach((a, i) => {
    if (!a.mal && s.vista !== 'plantilla') return;
    if (a.lados) { c.strokeStyle = '#ff3b30'; c.lineWidth = 3 * u; c.stroke(new Path2D(a.lados.map(l => `M${l[0]} C${l[1]} ${l[2]} ${l[3]}`).join(' '))); }
    c.fillStyle = a.mal ? '#ff7a6e' : '#ffd35c'; c.strokeStyle = '#2a1210'; c.lineWidth = 1.5 * u;
    c.beginPath(); c.arc(a.q[0], a.q[1], 10 * u, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#2a1210'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${13 * u}px Figtree,sans-serif`; c.fillText(letra(i), a.q[0], a.q[1]);
  });
}

// ---------- muestras de vidrio en los botones ----------
function pintarMuestras(lista, lienzos) {
  // De a pocas, porque una placa de video no acepta una hoja de cualquier ancho.
  for (let i = 0; i < lista.length; i += 24) pintarHoja(lista.slice(i, i + 24), lienzos.slice(i, i + 24));
}
function pintarHoja(lista, lienzos) {
  const L = 34, n = lista.length, px = 96, k = px / L;
  const hoja = muestrario.pintar({
    w: px * n, h: px, k, x: 0, y: 0, caja: { x: 0, y: 0, w: L * n, h: L }, luz: [0.5, -0.4], grosor: 0.5, modo: 0, forma: 'm' + n,
    piezas: lista.map((g, i) => ({ ruta: new Path2D(`M${i * L} 0H${(i + 1) * L}V${L}H${i * L}Z`), vidrio: g, giro: 60, numero: i + 3 })),
  });
  lienzos.forEach((z, i) => { z.width = px; z.height = px / 2; z.getContext('2d').drawImage(hoja, i * px + 1, 0, px - 2, px, 0, 0, px, px); });
}

// ---------- pantalla ----------
const boton = (valor, activo, html, extra = '') => `<button type="button" data-v="${valor}" aria-pressed="${activo}" ${extra}>${html}</button>`;
const alElegir = (id, fn) => $(id).addEventListener('click', ev => { const b = ev.target.closest('button[data-v]'); if (!b) return; const q = b.dataset.v; fn(q); $(id).querySelector(`[data-v="${CSS.escape(q)}"]`)?.focus({ preventScroll: true }); });
const marcar = (id, valor) => $(id).querySelectorAll('button').forEach(b => b.setAttribute(b.role === 'tab' ? 'aria-selected' : 'aria-pressed', b.dataset.v === String(valor)));
const poner = (id, valor) => { if (document.activeElement !== $(id) || $(id).type === 'range') $(id).value = valor; };

function cuentas() {
  const r = s.vidrios.map(() => ({ neto: 0, piezas: 0, planchas: 0, bruto: 0 }));
  let cinta = 0, blancas = 0;
  for (const p of d.piezas) {
    const q = T.corte(p, s.espacio); cinta += q.largo;
    if (enBlanco(p)) { blancas++; continue; }
    const c = r[s.piezas[p.numero - 1]]; c.neto += q.area / 100; c.piezas++;
  }
  const una = s.plancha[0] * s.plancha[1];
  r.forEach(c => { c.bruto = c.neto * (1 + s.desperdicio / 100); c.planchas = c.neto ? Math.ceil(c.bruto / una - 1e-9) : 0; });
  // El costo sale de las cantidades redondeadas, que son las que se ven.
  const metros = Math.round(cinta / 1000 * 1.1 * 10) / 10, gramos = Math.round(T.uniones(d) * s.gramos / 10) * 10;
  const costoCinta = metros * s.precioCinta, costoEstanio = gramos / 1000 * s.precioEstanio;
  const costoVidrio = r.reduce((t, c, i) => t + c.planchas * s.vidrios[i].precio, 0);
  const sinPrecio = r.filter((c, i) => c.piezas && !s.vidrios[i].precio).length;
  const faltan = [...(sinPrecio ? [sinPrecio === 1 ? 'un vidrio' : `${sinPrecio} vidrios`] : []), ...(s.precioCinta ? [] : ['la cinta']), ...(s.precioEstanio ? [] : ['el estaño'])];
  return { vidrios: r, blancas, cinta: metros, estanio: gramos, costoCinta, costoEstanio, costo: costoVidrio + costoCinta + costoEstanio, faltan: faltan.join(', ').replace(/, ([^,]*)$/, ' y $1') };
}
const nombreVidrio = i => `${TIPOS[s.vidrios[i].tipo].nombre} ${i + 1}`;

function actualizar() {
  const L = s.solapa;
  marcar('vista', s.vista); marcar('solapas', L);
  for (const p of ['dibujo', 'vidrios', 'corte', 'compra']) $('p-' + p).hidden = p !== L;
  $('titulo').textContent = s.nombre;
  $('deshacer').disabled = !atras.length; $('rehacer').disabled = !adelante.length; $('bajar').disabled = !d.piezas.length;
  const redondo = esGen() && s.patron.op.familia === 'roseton';
  let t = d.piezas.length ? `${d.piezas.length} ${d.piezas.length === 1 ? 'pieza' : 'piezas'}, ${redondo ? n1(d.caja.w / 10) + ' cm de diámetro' : n1(d.caja.w / 10) + ' × ' + n1(d.caja.h / 10) + ' cm'}.` : esGen() ? 'Con estos límites no sale ningún diseño. Probá piezas más grandes, otra simetría o límites más amplios.' : 'No hay ninguna pieza cerrada. Probá unir puntas más separadas.';
  if (esGen() && base && Math.abs(base.pieza / s.patron.op.pieza - 1) > 0.01) t += ` Las piezas son de ${n1(base.pieza)} cm para que se puedan cortar.`;
  $('resumen').textContent = t;
  listaAvisos = avisos();
  if (L === 'dibujo') solapaDibujo(redondo);
  if (L === 'vidrios') solapaVidrios();
  if (L === 'corte') solapaCorte();
  if (L === 'compra') solapaCompra();
  try { localStorage.setItem(CLAVE, JSON.stringify(s)); } catch (_) { /* sin memoria, sigue igual */ }
  redibujar();
}

function solapaDibujo(redondo) {
  $('s-revisar').hidden = esGen() || (s.tolerancia === 1.5 && !listaAvisos.length);
  poner('tolerancia', s.tolerancia); $('tolerancia-o').textContent = n2(s.tolerancia) + ' mm';
  $('revisar').innerHTML = listaAvisos.map((a, i) => `<li class="${a.mal ? 'mal' : ''}"><b>${letra(i)}</b><span>${a.t}</span></li>`).join('');
  $('s-generador').hidden = !esGen();
  marcar('familias', esGen() ? s.patron.op.familia : '');
  if (esGen()) {
    const o = s.patron.op;
    for (const k of ['ancho', 'alto', 'pieza', 'punta']) poner('g-' + k, o[k]);
    for (const k of ['ancho', 'alto', 'pieza']) $(`g-${k}-o`).textContent = n2(o[k]) + ' cm';
    $('g-punta-o').textContent = (180 - 2 * o.punta) + '°';
    poner('semilla', o.semilla); $('centrado').checked = o.centrado;
    $('g-ancho-n').textContent = redondo ? 'Diámetro' : 'Ancho'; $('fila-alto').hidden = redondo;
    $('fila-centrado').hidden = o.familia !== 'penrose'; $('fila-punta').hidden = o.familia !== 'estrellas';
    $('simetria').innerHTML = V.FAMILIAS[o.familia].simetrias.slice().sort((a, b) => a - b).map(n => boton(n, n === o.simetria, n)).join('');
  }
  poner('nombre', s.nombre);
  mostrarGuardados();
}

const piezasElegidas = () => [...elegidas].map(n => d.piezas[n - 1]);
// Las que tienen el mismo vidrio que alguna de las elegidas.
function iguales() {
  const usados = new Set([...elegidas].map(n => s.piezas[n - 1]));
  return d.piezas.filter(p => usados.has(s.piezas[p.numero - 1])).map(p => p.numero);
}

function solapaVidrios() {
  const pintando = s.herramienta === 'pintar', n = elegidas.size, piezas = piezasElegidas();
  const actuales = pintando ? [s.pincel] : piezas.map(vidrioDe);
  // Una pieza en blanco muestra el último vidrio usado, que es el que va a recibir.
  const g = actuales[0]?.vacio ? s.pincel : actuales[0], blancas = actuales.filter(x => x.vacio).length;
  const c = cuentas().vidrios, tipos = Object.entries(TIPOS);
  marcar('herramienta', s.herramienta);
  $('ayuda-herramienta').textContent = pintando ? 'Armá el pincel y tocá las piezas que querés pintar. Si arrastrás, pintás varias.' : 'Tocá una pieza para cambiarle el vidrio. Para elegir varias, arrastrá sobre ellas o tocá con Shift.';

  $('editar').hidden = !g;
  if (g) {
    const distintos = actuales.some(x => !mismoVidrio(x, actuales[0]));
    $('editar-n').textContent = pintando ? 'Pincel' : n === 1 ? `Pieza ${piezas[0].numero}` : `${n} piezas elegidas`;
    $('editar-detalle').textContent = pintando ? 'Cambiarlo no toca lo que ya pintaste.'  : blancas === n ? `${n === 1 ? 'Está' : 'Están'} en blanco. Elegí un tipo de vidrio o un color.` : distintos ? 'Tienen vidrios distintos. Lo que cambies se cambia en todas las elegidas.' : n === 1 ? 'Lo que cambies acá cambia solo esta pieza.' : 'Lo que cambies acá cambia solo las elegidas.';
    $('color').value = g.color; $('color2').value = g.color2; $('fila-color2').hidden = !actuales.some(x => TIPOS[x.tipo].dos);
    $('tipos').innerHTML = tipos.map(([k, q]) => boton(k, actuales.every(x => !x.vacio && x.tipo === k), `<canvas></canvas><span>${q.nombre}</span>`)).join('');
    pintarMuestras(tipos.map(([k]) => Object.assign({}, g, { tipo: k })), [...$('tipos').querySelectorAll('canvas')]);
    $('tipo-detalle').textContent = actuales.every(x => !x.vacio && x.tipo === g.tipo) ? TIPOS[g.tipo].detalle + '.' : '';
    const veteada = piezas.find(conVeta);
    $('fila-veta').hidden = pintando || !veteada;
    if (veteada) { const giro = Math.round(giroDe(veteada)); poner('veta', (giro % 180 + 180) % 180); $('veta-o').textContent = $('veta').value + '°'; }
  }
  $('acciones').hidden = pintando;
  const otras = n ? iguales().length : 0;
  $('elegir-iguales').hidden = otras <= n; $('elegir-iguales').textContent = `Elegir las ${otras} ${blancas === n ? 'en blanco' : 'iguales'}`;
  $('copiar-vidrio').hidden = !n || piezas[0] && enBlanco(piezas[0]); $('borrar-vidrio').hidden = !n || blancas === n; $('todo-blanco').hidden = !!n || todoEnBlanco(); $('sugeridos').hidden = !!n; $('soltar').hidden = !n; $('elegir-todas').hidden = n === d.piezas.length;

  $('ayuda-vidrios').textContent = (pintando ? 'Tocá uno para usarlo de pincel.' : n ? `Tocá uno para ponérselo a ${n === 1 ? 'la pieza elegida' : 'las piezas elegidas'}.` : 'Tocá uno para pintar con él.') + ' El número es cuánto lleva en cm².';
  $('vidrios').innerHTML = s.vidrios.map((q, i) => boton(i, !!g && actuales.every(x => mismoVidrio(x, q)), `<canvas></canvas><span>${Math.round(c[i].neto)}</span>`, `aria-label="${nombreVidrio(i)}, ${Math.round(c[i].neto)} cm²"`)).join('');
  pintarMuestras(s.vidrios, [...$('vidrios').querySelectorAll('canvas')]);
  $('fila-reparto').hidden = !esGen(); if (esGen()) $('reparto').value = s.patron.op.reparto;
}

// Las difíciles, más las que se parten al dejar el espacio.
function revisarEspacio() {
  if (!s.espacio) return dificiles;
  const ya = new Set(dificiles.map(q => q.numero));
  const partidas = d.piezas.filter(p => !ya.has(p.numero) && T.corte(p, s.espacio).partes !== 1);
  return dificiles.concat(partidas.map(p => ({ numero: p.numero, t: 'es tan angosta que se parte al dejar el espacio' })));
}
const NOMBRES_LIMITES = { angulo: ['punta más fina', '°'], ancho: ['parte más angosta', ' mm'], area: ['pieza más chica', ' cm²'], hundido: ['curva hacia adentro', ' %'] };
function resaltarFila(mostrar) {
  const n = encima || elegida;
  for (const b of $('dificiles').querySelectorAll('button')) {
    b.classList.toggle('toca', +b.dataset.n === n);
    b.setAttribute('aria-pressed', +b.dataset.n === elegida);
    if (mostrar && +b.dataset.n === elegida) b.scrollIntoView({ block: 'nearest' });
  }
}

function solapaCorte() {
  poner('ancho', Math.round(d.caja.w) / 10); $('ancho').disabled = !d.piezas.length;
  $('alto-n').textContent = `Queda de ${n1(d.caja.h / 10)} cm de alto.`;
  poner('espacio', s.espacio); $('espacio-o').textContent = s.espacio ? n1(s.espacio) + ' mm' : 'sin espacio';
  $('con-color').checked = s.conColor;
  marcar('papel', s.papel);
  for (const id of ['bajar-pdf', 'bajar-armado', 'bajar-svg']) $(id).disabled = !d.piezas.length;
  if (d.piezas.length) {
    const r = H.repartir(d, s.papel), n = r.hojas.length;
    $('hojas-n').textContent = n === 1 ? `Entra en una hoja ${r.papel.nombre}.` : `Son ${n} hojas ${r.papel.nombre} para unir, con marcas. En la vista Plantilla se ve por dónde se reparten.`;
  } else $('hojas-n').textContent = '';
  const lista = marcadas = revisarEspacio();
  $('dificiles-n').textContent = lista.length ? `${lista.length} de ${d.piezas.length} se ${lista.length === 1 ? 'puede' : 'pueden'} complicar. En el dibujo tienen el número en rojo. Tocá una para ver cuál es.` : d.piezas.length ? 'Ninguna. Todas las piezas cumplen los límites.' : '';
  $('dificiles').innerHTML = lista.map(q => `<li class="mal"><button type="button" data-n="${q.numero}"><b>${q.numero}</b><span>${q.t[0].toUpperCase() + q.t.slice(1)}.</span></button></li>`).join('');
  resaltarFila();
  const cambiados = Object.keys(V.LIMITES).filter(l => s.limites[l] !== V.LIMITES[l]);
  $('limites-cambiados').hidden = !cambiados.length;
  $('limites-n').textContent = `Los límites están cambiados: ${cambiados.map(l => { const [nombre, u] = NOMBRES_LIMITES[l]; return `${nombre}, ${n1(s.limites[l])}${u} en vez de ${n1(V.LIMITES[l])}${u}`; }).join('; ')}.`;
  for (const l of Object.keys(V.LIMITES)) poner('l-' + l, s.limites[l]);
}

function solapaCompra() {
  poner('plancha-w', s.plancha[0]); poner('plancha-h', s.plancha[1]); poner('desperdicio', s.desperdicio); poner('gramos', s.gramos);
  poner('precio-cinta', s.precioCinta || ''); poner('precio-estanio', s.precioEstanio || '');
  $('desperdicio-o').textContent = s.desperdicio + ' %';
  const c = cuentas();
  $('bajar-armado-2').disabled = !d.piezas.length;
  $('compra-blancas').hidden = !c.blancas;
  $('compra-blancas').textContent = `${c.blancas === 1 ? 'Falta elegir el vidrio de 1 pieza' : `Falta elegir el vidrio de ${c.blancas} piezas`}. No ${c.blancas === 1 ? 'está' : 'están'} en esta lista.`;
  const usados = c.vidrios.map((q, i) => i).filter(i => c.vidrios[i].piezas);
  if (!$('compra').contains(document.activeElement) || $('compra').children.length !== usados.length) {
    $('compra').innerHTML = usados.map(i => `<li><canvas></canvas><div>${nombreVidrio(i)}<small id="compra-${i}"></small></div><label><small>Precio</small><input type="number" min="0" step="any" id="precio-${i}" data-i="${i}" value="${s.vidrios[i].precio || ''}" aria-label="Precio por plancha de ${nombreVidrio(i)}"></label></li>`).join('');
    pintarMuestras(usados.map(i => s.vidrios[i]), [...$('compra').querySelectorAll('canvas')]);
    $('compra').querySelectorAll('canvas').forEach(z => { z.style.objectFit = 'cover'; });
  }
  for (const i of usados) { const q = c.vidrios[i]; $('compra-' + i).textContent = `${q.piezas} ${q.piezas === 1 ? 'pieza' : 'piezas'}, ${Math.round(q.bruto)} cm² con desperdicio. ${q.planchas} ${q.planchas === 1 ? 'plancha' : 'planchas'}${s.vidrios[i].precio ? ', $ ' + n2(q.planchas * s.vidrios[i].precio) : ''}.`; }
  $('cinta-n').textContent = `Unos ${n1(c.cinta)} m, con 10 % de más${c.costoCinta ? ', $ ' + n2(c.costoCinta) : ''}.`;
  $('estanio-n').textContent = `Unos ${n1(c.estanio)} g, estimado, para ${n1(T.uniones(d))} m de unión${c.costoEstanio ? ', $ ' + n2(c.costoEstanio) : ''}.`;
  $('total').innerHTML = c.costo ? `Total: $ ${n2(c.costo)}${c.faltan ? `<small>Sin contar ${c.faltan}, que no ${/^(la cinta|el estaño|un vidrio)$/.test(c.faltan) ? 'tiene' : 'tienen'} precio.</small>` : ''}` : 'Poné los precios para ver el costo';
}
function textoCompra() {
  const c = cuentas();
  return [`${s.nombre}: ${n1(d.caja.w / 10)} × ${n1(d.caja.h / 10)} cm, ${d.piezas.length} piezas`,
    ...c.vidrios.flatMap((q, i) => q.piezas ? [`- ${nombreVidrio(i)} (${s.vidrios[i].color}${TIPOS[s.vidrios[i].tipo].dos ? ' y ' + s.vidrios[i].color2 : ''}): ${Math.round(q.bruto)} cm², ${q.planchas} de ${s.plancha[0]} × ${s.plancha[1]} cm${s.vidrios[i].precio ? ', $ ' + n2(q.planchas * s.vidrios[i].precio) : ''}`] : []),
    ...(c.blancas ? [`- Piezas sin vidrio elegido: ${c.blancas}`] : []),
    `- Cinta de cobre: ${n1(c.cinta)} m${c.costoCinta ? ', $ ' + n2(c.costoCinta) : ''}`, `- Estaño (estimado): ${n1(c.estanio)} g${c.costoEstanio ? ', $ ' + n2(c.costoEstanio) : ''}`,
    ...(c.costo ? [`Total: $ ${n2(c.costo)}${c.faltan ? ` (sin contar ${c.faltan})` : ''}`] : [])].join('\n');
}

const decir = t => { $('aviso').textContent = t; };

// ---------- controles ----------
alElegir('vista', q => { s.vista = q; actualizar(); });
alElegir('solapas', q => {
  // La pieza que se tocó en Corte sigue elegida al pasar a Vidrios.
  if (q === 'vidrios' && elegida) { s.herramienta = 'elegir'; elegidas = new Set([elegida]); }
  s.solapa = q; elegida = 0; decir(''); actualizar(); });
$('deshacer').addEventListener('click', () => mover(atras, adelante));
$('rehacer').addEventListener('click', () => mover(adelante, atras));
document.addEventListener('keydown', ev => {
  if (!(ev.ctrlKey || ev.metaKey) || !/^[zy]$/i.test(ev.key) || /^(text|number)$/.test(ev.target.type)) return;
  ev.preventDefault();
  if (ev.key.toLowerCase() === 'y' || ev.shiftKey) mover(adelante, atras); else mover(atras, adelante);
});

const gen = (cambio, grupo) => cambiar(() => {
  const op = Object.assign({}, GEN, esGen() ? s.patron.op : {}, cambio);
  if (!esGen()) { s.nombre = V.FAMILIAS[op.familia].nombre; s.ancho = null; }
  s.patron = { tipo: 'gen', op }; if (!todoEnBlanco() || 'reparto' in cambio) s.piezas = null;
}, { dibujo: true, grupo });
alElegir('familias', f => gen({ familia: f, simetria: V.FAMILIAS[f].simetrias[0] }));
alElegir('simetria', n => gen({ simetria: +n }));
for (const k of ['ancho', 'alto', 'pieza', 'punta']) $('g-' + k).addEventListener('input', () => gen({ [k]: +$('g-' + k).value }, 'g-' + k));
$('centrado').addEventListener('change', () => gen({ centrado: $('centrado').checked }));
const semilla = n => gen({ semilla: Math.min(99999, Math.max(1, Math.round(n) || 1)) });
$('antes').addEventListener('click', () => semilla(s.patron.op.semilla - 1));
$('otro').addEventListener('click', () => semilla(s.patron.op.semilla + 1));
$('semilla').addEventListener('change', () => semilla(+$('semilla').value));
$('reparto').addEventListener('change', () => gen({ reparto: $('reparto').value }));
$('tolerancia').addEventListener('input', () => cambiar(() => { s.tolerancia = +$('tolerancia').value; }, { dibujo: true, grupo: 'tol' }));

// Todo lo que se cambia en el panel va a las piezas elegidas o al pincel, nunca al resto del dibujo.
function cambiarVidrio(cambio, grupo) {
  if (s.herramienta === 'pintar') { Object.assign(s.pincel, cambio); actualizar(); return; }
  if (!elegidas.size) return;
  cambiar(() => {
    const nuevos = new Map();
    for (const n of elegidas) {
      const i = s.piezas[n - 1];
      if (!nuevos.has(i)) {
        const antes = s.vidrios[i] || s.pincel, g = Object.assign({}, antes, cambio);
        // Otro tipo de vidrio tiene otro precio.
        if (g.tipo !== antes.tipo && !('precio' in cambio)) g.precio = 0;
        nuevos.set(i, s.vidrios.push(g) - 1);
      }
      s.piezas[n - 1] = nuevos.get(i);
    }
    s.pincel = copiar(vidrioDe(piezasElegidas()[0]));
  }, { grupo: grupo && grupo + [...elegidas].join() });
}
function pintarCon(g) { s.pincel = copiar(g); s.herramienta = 'pintar'; elegidas.clear(); actualizar(); }
alElegir('vidrios', i => { if (elegidas.size) cambiarVidrio(copiar(s.vidrios[i])); else pintarCon(s.vidrios[i]); });
alElegir('herramienta', q => { s.herramienta = q; elegidas.clear(); actualizar(); });
alElegir('tipos', t => cambiarVidrio({ tipo: t }));
for (const k of ['color', 'color2']) $(k).addEventListener('input', () => cambiarVidrio({ [k]: $(k).value }, k));
$('veta').addEventListener('input', () => cambiar(() => { for (const n of elegidas) s.giros[n] = +$('veta').value; }, { grupo: 'veta' + [...elegidas].join() }));
const elegir = numeros => { elegidas = new Set(numeros); actualizar(); };
$('elegir-iguales').addEventListener('click', () => elegir(iguales()));
$('elegir-todas').addEventListener('click', () => elegir(d.piezas.map(p => p.numero)));
$('soltar').addEventListener('click', () => elegir([]));
$('borrar-vidrio').addEventListener('click', () => cambiar(() => { for (const n of elegidas) { s.piezas[n - 1] = BLANCO; delete s.giros[n]; } }));

// Empezar de cero, o volver a los colores con los que se abrió el dibujo.
function vaciar() {
  elegidas.clear(); s.herramienta = 'elegir'; s.solapa = 'vidrios';
  cambiar(() => { s.piezas = d.piezas.map(() => BLANCO); s.giros = {}; });
}
for (const id of ['empezar-blanco', 'todo-blanco']) $(id).addEventListener('click', vaciar);
$('sugeridos').addEventListener('click', () => cambiar(() => {
  const patron = JSON.stringify(sanear(s).patron), muestra = MUESTRAS.map(sanear).find(q => JSON.stringify(q.patron) === patron);
  s.giros = {};
  if (muestra) s.vidrios = muestra.vidrios;
  s.piezas = muestra?.piezas?.length === d.piezas.length ? muestra.piezas : repartir();
}));
$('copiar-vidrio').addEventListener('click', () => pintarCon(vidrioDe(piezasElegidas()[0])));
$('paletas').innerHTML = Object.entries(PALETAS).map(([n, l]) => boton(n, false, `<i>${l.map(g => `<b style="background:${g.color}"></b>`).join('')}</i>${n}`)).join('');
alElegir('paletas', n => cambiar(() => { s.vidrios = copiar(PALETAS[n]).concat(s.vidrios.slice(DE_PALETA)); }));

$('ancho').addEventListener('change', () => {
  const q = entre($('ancho').value, 3, 200, d.caja.w / 10); $('ancho').blur();
  if (esGen()) { const o = s.patron.op, f = q / o.ancho; gen({ ancho: entre(Math.round(q), 15, 80, 40), alto: entre(Math.round(o.alto * f), 15, 80, 50) }); } else cambiar(() => { s.ancho = q; }, { dibujo: true });
});
$('espacio').addEventListener('input', () => cambiar(() => { s.espacio = +$('espacio').value; }, { grupo: 'espacio' }));
alElegir('papel', q => { s.papel = q; actualizar(); });
$('con-color').addEventListener('change', () => { s.conColor = $('con-color').checked; actualizar(); });
function ponerLimites(limites) {
  s.limites = limites; elegida = 0;
  if (esGen() && !todoEnBlanco()) s.piezas = null;
  calcular(); actualizar();
}
for (const l of Object.keys(V.LIMITES)) $('l-' + l).addEventListener('change', () => {
  const q = $('l-' + l), valor = entre(q.value, +q.min, +q.max, V.LIMITES[l]);
  q.value = valor; ponerLimites(Object.assign({}, s.limites, { [l]: valor }));
});
$('limites-volver').addEventListener('click', () => ponerLimites(Object.assign({}, V.LIMITES)));
// La rueda sobre un campo con foco le cambia el número: al bajar por la página se movían los límites solos.
document.addEventListener('wheel', ev => { if (ev.target.type === 'number' && ev.target === document.activeElement) ev.target.blur(); }, { passive: true });

// Cada fila de la lista resalta su pieza.
const filaDe = ev => ev.target.closest('button[data-n]');
for (const t of ['pointerover', 'focusin']) $('dificiles').addEventListener(t, ev => { const b = filaDe(ev); if (b) { encima = +b.dataset.n; resaltarFila(); redibujar(); } });
for (const t of ['pointerout', 'focusout']) $('dificiles').addEventListener(t, () => { encima = 0; resaltarFila(); redibujar(); });
$('dificiles').addEventListener('click', ev => {
  const b = filaDe(ev); if (!b) return;
  elegida = elegida === +b.dataset.n ? 0 : +b.dataset.n;
  resaltarFila(); redibujar();
  if (elegida && matchMedia('(max-width:860px)').matches) $('escena').scrollIntoView({ block: 'start' });
});
$('desperdicio').addEventListener('input', () => { s.desperdicio = +$('desperdicio').value; actualizar(); });
$('gramos').addEventListener('change', () => { s.gramos = entre($('gramos').value, 10, 400, 80); $('gramos').value = s.gramos; actualizar(); });
['plancha-w', 'plancha-h'].forEach((id, i) => $(id).addEventListener('change', () => { s.plancha[i] = entre($(id).value, 5, 200, 30); $(id).value = s.plancha[i]; actualizar(); }));
for (const [id, k] of [['precio-cinta', 'precioCinta'], ['precio-estanio', 'precioEstanio']]) $(id).addEventListener('input', () => { s[k] = entre($(id).value, 0, 1e9, 0); actualizar(); });
$('compra').addEventListener('input', ev => { const i = ev.target.dataset.i; if (i !== undefined) { s.vidrios[i].precio = entre(ev.target.value, 0, 1e9, 0); actualizar(); } });

// ---------- tocar piezas ----------
const lienzo = $('lienzo');
let gesto = null;
function puntoDe(ev) {
  const r = lienzo.getBoundingClientRect();
  return [((ev.clientX - r.left) * marco.dpr - marco.x) / marco.k, ((ev.clientY - r.top) * marco.dpr - marco.y) / marco.k];
}
function apuntar(ev) {
  const q = puntoDe(ev), p = d.piezas.find(x => T.enPieza(x, q)) || null;
  encima = p ? p.numero : 0;
  luz = [(q[0] - d.caja.x) / d.caja.w, (q[1] - d.caja.y) / d.caja.h];
  return [p, q];
}
// Pinta sin tocar los otros vidrios: usa uno igual al pincel, o agrega uno.
function pintarPieza(p) {
  if (!p) return;
  const i = s.vidrios.findIndex(g => mismoVidrio(g, s.pincel));
  s.piezas[p.numero - 1] = i >= 0 ? i : s.vidrios.push(copiar(s.pincel)) - 1;
}
function elegirPieza(p, sumar) {
  const n = p ? p.numero : 0, ya = elegidas.has(n);
  if (!sumar) { const sola = ya && elegidas.size === 1; elegidas.clear(); if (n && !sola) elegidas.add(n); }
  else if (ya) elegidas.delete(n); else if (n) elegidas.add(n);
}
lienzo.addEventListener('pointerdown', ev => {
  if (ev.button || !marco || !d.piezas.length) return;
  lienzo.setPointerCapture(ev.pointerId); foco = 0;
  // En Corte se toca para saber qué pieza es, no para pintarla.
  if (s.solapa === 'corte') {
    const [p] = apuntar(ev), n = p ? p.numero : 0;
    elegida = elegida === n ? 0 : n;
    if (ev.pointerType !== 'mouse') encima = 0;
    resaltarFila(!matchMedia('(max-width:860px)').matches); redibujar();
    return;
  }
  // Se pinta solo con el pincel a la vista. En las otras solapas, tocar elige la pieza y muestra su vidrio.
  if (s.solapa !== 'vidrios') { s.solapa = 'vidrios'; s.herramienta = 'elegir'; elegidas.clear(); }
  const [p] = apuntar(ev); gesto = { antes: foto(), p, varias: false };
  if (s.herramienta === 'pintar') pintarPieza(p); else elegirPieza(p, ev.shiftKey || ev.ctrlKey || ev.metaKey);
  redibujar();
});
lienzo.addEventListener('pointermove', ev => {
  if (!marco) return;
  const [p] = apuntar(ev);
  if (gesto && s.herramienta === 'pintar') pintarPieza(p);
  if (gesto && s.herramienta === 'elegir' && p && (gesto.varias || p !== gesto.p)) {
    gesto.varias = true; elegidas.add(p.numero); if (gesto.p) elegidas.add(gesto.p.numero);
  }
  if (s.solapa === 'corte') resaltarFila();
  redibujar();
});
function soltar(ev) {
  if (!gesto) return;
  const a = gesto.antes; gesto = null;
  if (JSON.stringify([a.piezas, a.giros]) !== JSON.stringify([s.piezas, s.giros])) { atras.push(a); if (atras.length > 100) atras.shift(); adelante = []; ultima = ''; }
  if (ev.pointerType !== 'mouse') encima = 0;
  ordenarVidrios(s); actualizar();
}
lienzo.addEventListener('pointerup', soltar);
lienzo.addEventListener('pointercancel', soltar);
lienzo.addEventListener('pointerleave', () => { encima = 0; resaltarFila(); redibujar(); });
lienzo.addEventListener('keydown', ev => {
  const n = d.piezas.length; if (!n) return;
  const p = d.piezas[foco - 1];
  if (/^Arrow(Right|Down)$/.test(ev.key)) foco = foco % n + 1;
  else if (/^Arrow(Left|Up)$/.test(ev.key)) foco = foco > 1 ? foco - 1 : n;
  else if (/^(Enter| )$/.test(ev.key) && p && s.solapa === 'corte') { elegida = elegida === foco ? 0 : foco; resaltarFila(true); }
  else if (/^(Enter| )$/.test(ev.key) && p && s.solapa === 'vidrios' && s.herramienta === 'pintar') cambiar(() => pintarPieza(p));
  else if (/^(Enter| )$/.test(ev.key) && p) { if (s.solapa !== 'vidrios') { s.solapa = 'vidrios'; s.herramienta = 'elegir'; elegidas.clear(); } elegirPieza(p, ev.shiftKey); actualizar(); }
  else if (ev.key === 'Escape' && elegidas.size) elegir([]);
  else if (/^[[\]]$/.test(ev.key) && p) cambiar(() => { s.giros[foco] = (giroDe(p) + (ev.key === ']' ? 15 : 165)) % 180; }, { grupo: 'giro' + foco });
  else return;
  ev.preventDefault(); redibujar();
});
lienzo.addEventListener('blur', () => { foco = 0; redibujar(); });

// ---------- archivos ----------
async function bajar(nombre, texto, tipo) {
  try {
    const b = enClaude && window.claude.use ? await window.claude.use('downloads') : null;
    if (b) await b.save({ filename: nombre, data: texto });
    else if (!enClaude) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } else { decir('Acá no se pueden bajar archivos. Abrí la página en claude.ai con tu cuenta.'); return false; }
    return true;
  } catch (_) { decir('No se bajó. Probá de nuevo.'); return false; }
}
const archivoDe = fin => (s.nombre.normalize('NFD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'vitral') + fin;
const opcionesPlantilla = () => ({ espacio: s.espacio, conColor: s.conColor, colorDe: p => vidrioDe(p).color, giroDe: p => conVeta(p) ? giroDe(p) : null });
async function bajarPdf() {
  const n = H.repartir(d, s.papel).hojas.length, papel = H.PAPELES[s.papel].nombre;
  const texto = H.plantillaDeCorte(d, Object.assign(opcionesPlantilla(), { papel: s.papel, nombre: s.nombre }));
  if (await bajar(archivoDe('-corte.pdf'), texto, 'application/pdf')) decir(`PDF listo, ${n === 1 ? 'una hoja' : n + ' hojas'} ${papel}. Imprimilo al 100 %, sin ajustar a la página, y medí la regla antes de cortar.`);
}
function datosResumen() {
  const c = cuentas(), plata = x => x ? '$ ' + n2(x) : '', piezasDe = i => d.piezas.filter(p => s.piezas[p.numero - 1] === i).map(p => p.numero);
  return {
    medidas: `${n1(d.caja.w / 10)} × ${n1(d.caja.h / 10)} cm, ${d.piezas.length} ${d.piezas.length === 1 ? 'pieza' : 'piezas'}`,
    vidrios: s.vidrios.map((g, i) => ({ g, i })).filter(({ i }) => c.vidrios[i].piezas).map(({ g, i }) => ({
      color: g.color, color2: TIPOS[g.tipo].dos ? g.color2 : null, nombre: nombreVidrio(i), piezas: piezasDe(i),
      cantidad: `${n1(Math.round(c.vidrios[i].bruto))} cm²`, planchas: String(c.vidrios[i].planchas), costo: plata(c.vidrios[i].planchas * g.precio),
    })),
    blancas: piezasDe(BLANCO),
    materiales: [
      { nombre: 'Cinta de cobre, con 10 % de más', cantidad: `${n1(c.cinta)} m`, costo: plata(c.costoCinta) },
      { nombre: 'Estaño, estimado', cantidad: `${n1(c.estanio)} g`, costo: plata(c.costoEstanio) },
    ],
    total: plata(c.costo),
    notas: [
      ...(c.costo && c.faltan ? [`El total no cuenta ${c.faltan}, sin precio cargado.`] : []),
      `Planchas de ${n1(s.plancha[0])} × ${n1(s.plancha[1])} cm, con ${s.desperdicio} % de desperdicio. Salen de la superficie, así que una pieza muy larga puede pedir una más.`,
      `El estaño se calcula con ${n1(s.gramos)} g por metro de unión, contando las dos caras.`,
    ],
  };
}
async function bajarArmado() {
  const texto = H.armadoYResumen(d, Object.assign(opcionesPlantilla(), { papel: s.papel, nombre: s.nombre, resumen: datosResumen() }));
  if (await bajar(archivoDe('-armado.pdf'), texto, 'application/pdf')) decir(`PDF de armado listo, en ${H.PAPELES[s.papel].nombre}: primero el resumen, después la copia en tamaño real. Imprimilo al 100 %, sin ajustar a la página.`);
}
for (const id of ['bajar-armado', 'bajar-armado-2']) $(id).addEventListener('click', bajarArmado);
for (const id of ['bajar', 'bajar-pdf']) $(id).addEventListener('click', bajarPdf);
$('bajar-svg').addEventListener('click', async () => {
  if (await bajar(archivoDe('-plantilla.svg'), T.svg(d, opcionesPlantilla()), 'image/svg+xml')) decir('SVG listo, en tamaño real y con capas de Inkscape.');
});
$('exportar').addEventListener('click', async () => { if (await bajar(archivoDe('.trasluz.json'), JSON.stringify(paraGuardar()), 'application/json')) decir('Diseño bajado. Se vuelve a abrir con el botón «Abrir un SVG de tu computadora».'); });

async function cargar(f) {
  if (!f) return;
  if (f.size > 3e6) return decir('Ese archivo es muy grande. Tiene que pesar menos de 3 MB.');
  const texto = await f.text();
  let q = null;
  if (/\.json$/i.test(f.name)) { try { q = JSON.parse(texto); } catch (_) { q = null; } }
  else q = { nombre: f.name.replace(/\.svg$/i, ''), patron: { tipo: 'svg', svg: texto }, vidrios: s.vidrios.slice(0, DE_PALETA) };
  if (q && !/\.json$/i.test(f.name)) Object.assign(q, ajustes());
  decir(abrir(q)); actualizar();
}
$('archivo').addEventListener('change', () => { cargar($('archivo').files[0]); $('archivo').value = ''; });
for (const t of ['dragover', 'drop', 'dragleave']) addEventListener(t, ev => {
  ev.preventDefault(); document.body.classList.toggle('soltar', t === 'dragover');
  if (t === 'drop') cargar(ev.dataTransfer.files[0]);
});

// ---------- guardados y enlaces ----------
let borrar = -1;
function leerGuardados() { try { const l = JSON.parse(localStorage.getItem(CLAVE_GUARDADOS)); return Array.isArray(l) ? l : []; } catch (_) { return []; } }
function grabar(l) { try { localStorage.setItem(CLAVE_GUARDADOS, JSON.stringify(l)); return true; } catch (_) { decir('Este navegador no deja guardar. Usá «Bajar diseño».'); return false; } }
function mostrarGuardados() {
  $('guardados').innerHTML = leerGuardados().map((q, i) => `<li><span>${esc(q.nombre || 'Sin nombre')}</span><button type="button" data-abrir="${i}">Abrir</button><button type="button" data-borrar="${i}">${borrar === i ? '¿Seguro?' : 'Borrar'}</button></li>`).join('');
}
$('nombre').addEventListener('input', () => { s.nombre = $('nombre').value; $('titulo').textContent = s.nombre; });
$('nombre').addEventListener('change', () => actualizar());
$('guardar').addEventListener('click', () => {
  const l = leerGuardados(), q = paraGuardar(), i = l.findIndex(x => x.nombre === q.nombre);
  if (i >= 0) l[i] = q; else l.unshift(q);
  borrar = -1; if (grabar(l)) decir(i >= 0 ? 'Guardado. Reemplacé el que tenía el mismo nombre.' : 'Guardado.');
  mostrarGuardados();
});
$('guardados').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const l = leerGuardados();
  if (b.dataset.abrir) { decir(abrir(l[+b.dataset.abrir])); borrar = -1; actualizar(); return; }
  const i = +b.dataset.borrar;
  if (borrar === i) { l.splice(i, 1); grabar(l); borrar = -1; } else borrar = i;
  mostrarGuardados();
});

const aBase64 = u => { let t = ''; for (const x of u) t += String.fromCharCode(x); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const deBase64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pasar = async (datos, flujo) => new Uint8Array(await new Response(new Blob([datos]).stream().pipeThrough(flujo)).arrayBuffer());
// El diseño entero viaja en el enlace: no hay servidor que lo guarde.
if (enClaude || !window.CompressionStream) $('enlace').hidden = true;
$('enlace').addEventListener('click', async () => {
  const q = paraGuardar();
  const t = aBase64(await pasar(new TextEncoder().encode(JSON.stringify(q)), new CompressionStream('deflate-raw')));
  if (t.length > 30000) return decir('Este dibujo es muy grande para un enlace. Mandá el archivo de «Bajar diseño».');
  const url = location.href.split('#')[0] + '#d=' + t;
  try { await navigator.clipboard.writeText(url); decir('Enlace copiado. Quien lo abra ve este diseño y lo puede cambiar.'); } catch (_) { location.hash = 'd=' + t; decir('Copiá la dirección de la página: ya lleva el diseño.'); }
});
$('copiar-lista').addEventListener('click', async () => { try { await navigator.clipboard.writeText(textoCompra()); decir('Lista copiada.'); } catch (_) { decir('No se pudo copiar.'); } });
async function delEnlace() {
  if (enClaude || !location.hash.startsWith('#d=')) return null;
  try {
    const flujo = new Blob([deBase64(location.hash.slice(3))]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const partes = []; let total = 0;
    for (;;) { const { done, value } = await flujo.read(); if (done) break; total += value.length; if (total > 3e6) return null; partes.push(value); }
    return JSON.parse(await new Blob(partes).text());
  } catch (_) { return null; }
}

// ---------- arranque ----------
function miniatura(q, w, h) {
  const l = q.vidrios || PALETAS['Clásica'], r = sanear(q), dib = r.patron.tipo === 'gen' ? T.desdeDiseno(V.generar(r.patron.op)) : T.encontrar(T.leerSvg(r.patron.svg).trazos, 1.5);
  const antes = [s, d, base]; s = r; d = dib; base = dib; base.pieza = r.patron.op?.pieza;
  const piezas = r.piezas && r.piezas.length === dib.piezas.length ? r.piezas : repartir();
  [s, d, base] = antes;
  const c = dib.caja, m = Math.max(c.w, c.h) * 0.01;
  return `<svg viewBox="${c.x - m} ${c.y - m} ${c.w + 2 * m} ${c.h + 2 * m}" aria-hidden="true">${dib.piezas.map((p, i) => `<path d="${T.camino(p.curvas)}" fill="${l[piezas[i]].color}" stroke="#150a10" stroke-width="${m * 1.6}"/>`).join('')}</svg>`;
}
$('muestras').innerHTML = MUESTRAS.map((q, i) => boton(i, false, miniatura(q) + esc(q.nombre))).join('');
alElegir('muestras', i => { decir(abrir(Object.assign(ajustes(), copiar(MUESTRAS[i])))); actualizar(); if (matchMedia('(max-width:860px)').matches) scrollTo({ top: 0 }); });
$('familias').innerHTML = Object.keys(V.FAMILIAS).map(f => boton(f, false, miniatura({ patron: { tipo: 'gen', op: Object.assign({}, GEN, { familia: f, simetria: V.FAMILIAS[f].simetrias[0], ancho: 18, alto: 18, pieza: f === 'roseton' ? 3.4 : 4.5 }) } }) + V.FAMILIAS[f].nombre)).join('');

async function arrancar(previo) {
  let q = previo || await delEnlace();
  if (!q) { try { q = JSON.parse(localStorage.getItem(CLAVE)); } catch (_) { q = null; } }
  if (!q && window.migrar) q = window.migrar();
  if (!q || abrir(q)) abrir(copiar(MUESTRAS[0]));
  s.vista = sanear(q)?.vista || 'luz'; s.solapa = sanear(q)?.solapa || 'dibujo';
  actualizar();
}
addEventListener('hashchange', async () => { const q = await delEnlace(); if (q) { decir(abrir(q)); actualizar(); } });
const vigia = new ResizeObserver(() => redibujar());
vigia.observe(lienzo);
window.claude?.hot?.snapshot?.(() => s);
if (window.claude?.hot?.ready) window.claude.hot.ready(arrancar); else arrancar(window.claude?.hot?.data);
}
