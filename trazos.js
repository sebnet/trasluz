// Encuentra las piezas cerradas de un dibujo hecho con líneas sueltas. Sin IA y sin
// azar: el mismo SVG da siempre las mismas piezas. Todo se pasa a mm.
(function (root) {
'use strict';

const PEGADO = 0.05;      // dos puntos a menos de esto son el mismo
const JUNTO = 0.12;       // un cruce a menos de esto de un nodo usa ese nodo
const ASTILLA = 3;        // mm2: una región más chica es un error del dibujo

// ---------- leer el SVG ----------
const M1 = [1, 0, 0, 1, 0, 0];
const por = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const aplicar = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const numeros = t => (String(t || '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);

function transformacion(texto) {
  let m = M1;
  for (const [, tipo, datos] of String(texto || '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const n = numeros(datos), g = (n[0] || 0) * Math.PI / 180;
    let t = M1;
    if (tipo === 'matrix') t = n;
    if (tipo === 'translate') t = [1, 0, 0, 1, n[0], n[1] || 0];
    if (tipo === 'scale') t = [n[0], 0, 0, n[1] === undefined ? n[0] : n[1], 0, 0];
    if (tipo === 'rotate') {
      const r = [Math.cos(g), Math.sin(g), -Math.sin(g), Math.cos(g), 0, 0];
      t = n.length > 2 ? por(por([1, 0, 0, 1, n[1], n[2]], r), [1, 0, 0, 1, -n[1], -n[2]]) : r;
    }
    if (tipo === 'skewX') t = [1, 0, Math.tan(g), 1, 0, 0];
    if (tipo === 'skewY') t = [1, Math.tan(g), 0, 1, 0, 0];
    m = por(m, t);
  }
  return m;
}

const recta = (a, b) => [a, [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3], [a[0] + (b[0] - a[0]) * 2 / 3, a[1] + (b[1] - a[1]) * 2 / 3], b];

function arco(a, rx, ry, giro, grande, barrido, b) {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry || (a[0] === b[0] && a[1] === b[1])) return [recta(a, b)];
  const f = giro * Math.PI / 180, c = Math.cos(f), s = Math.sin(f);
  const dx = (a[0] - b[0]) / 2, dy = (a[1] - b[1]) / 2;
  const x = c * dx + s * dy, y = -s * dx + c * dy;
  const l = x * x / (rx * rx) + y * y / (ry * ry);
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x))) * (grande === barrido ? -1 : 1);
  const cx1 = q * rx * y / ry, cy1 = -q * ry * x / rx;
  const cx = c * cx1 - s * cy1 + (a[0] + b[0]) / 2, cy = s * cx1 + c * cy1 + (a[1] + b[1]) / 2;
  const t1 = Math.atan2((y - cy1) / ry, (x - cx1) / rx);
  let dt = Math.atan2((-y - cy1) / ry, (-x - cx1) / rx) - t1;
  if (barrido && dt < 0) dt += 2 * Math.PI;
  if (!barrido && dt > 0) dt -= 2 * Math.PI;
  const n = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9), k = 4 / 3 * Math.tan(dt / n / 4);
  const P = (u, v) => [cx + c * rx * u - s * ry * v, cy + s * rx * u + c * ry * v];
  const res = [];
  for (let i = 0; i < n; i++) {
    const p = t1 + dt * i / n, r = p + dt / n;
    res.push([P(Math.cos(p), Math.sin(p)), P(Math.cos(p) - k * Math.sin(p), Math.sin(p) + k * Math.cos(p)), P(Math.cos(r) + k * Math.sin(r), Math.sin(r) - k * Math.cos(r)), P(Math.cos(r), Math.sin(r))]);
  }
  res[0][0] = a; res[n - 1][3] = b;
  return res;
}

// Un camino -> lista de trazos; cada trazo es una lista de curvas cúbicas seguidas.
function leerCamino(d) {
  const partes = String(d || '').match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
  const trazos = [];
  let i = 0, orden = '', p = [0, 0], inicio = p, actual = null, control = null, previa = '';
  const cuantos = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  const agregar = (...cs) => { if (!actual) { actual = []; trazos.push(actual); } actual.push(...cs); };
  while (i < partes.length) {
    if (/[a-z]/i.test(partes[i])) orden = partes[i++];
    else if (!orden || /z/i.test(orden)) break;
    const O = orden.toUpperCase(), rel = orden !== O;
    if (!(O in cuantos)) break;
    const n = [];
    if (O === 'A') {
      // Las dos banderas de un arco pueden venir pegadas a lo que sigue.
      for (let k = 0; k < 7; k++) {
        if ((k === 3 || k === 4) && partes[i] && partes[i].length > 1) { n.push(+partes[i][0]); partes[i] = partes[i].slice(1); } else n.push(+partes[i++]);
      }
    } else for (let k = 0; k < cuantos[O]; k++) n.push(+partes[i++]);
    if (n.some(x => !Number.isFinite(x))) break;
    const A = (x, y) => rel ? [p[0] + x, p[1] + y] : [x, y];
    const de = p;
    let nuevo = null;
    if (O === 'M') { p = A(n[0], n[1]); inicio = p; actual = null; orden = rel ? 'l' : 'L'; }
    if (O === 'L') { p = A(n[0], n[1]); agregar(recta(de, p)); }
    if (O === 'H') { p = [rel ? p[0] + n[0] : n[0], p[1]]; agregar(recta(de, p)); }
    if (O === 'V') { p = [p[0], rel ? p[1] + n[0] : n[0]]; agregar(recta(de, p)); }
    if (O === 'C') { const c1 = A(n[0], n[1]); nuevo = A(n[2], n[3]); p = A(n[4], n[5]); agregar([de, c1, nuevo, p]); }
    if (O === 'S') { const c1 = /[CS]/.test(previa) ? [2 * de[0] - control[0], 2 * de[1] - control[1]] : de; nuevo = A(n[0], n[1]); p = A(n[2], n[3]); agregar([de, c1, nuevo, p]); }
    if (O === 'Q' || O === 'T') {
      nuevo = O === 'Q' ? A(n[0], n[1]) : /[QT]/.test(previa) ? [2 * de[0] - control[0], 2 * de[1] - control[1]] : de;
      p = O === 'Q' ? A(n[2], n[3]) : A(n[0], n[1]);
      agregar([de, [de[0] + (nuevo[0] - de[0]) * 2 / 3, de[1] + (nuevo[1] - de[1]) * 2 / 3], [p[0] + (nuevo[0] - p[0]) * 2 / 3, p[1] + (nuevo[1] - p[1]) * 2 / 3], p]);
    }
    if (O === 'A') { p = A(n[5], n[6]); agregar(...arco(de, n[0], n[1], n[2], !!n[3], !!n[4], p)); }
    if (O === 'Z') { if (Math.hypot(p[0] - inicio[0], p[1] - inicio[1]) > 1e-6) agregar(recta(p, inicio)); if (actual) { actual[actual.length - 1][3] = inicio; actual.cerrado = true; } p = inicio; actual = null; }
    control = nuevo; previa = O;
  }
  return trazos;
}

function aMm(texto) {
  const m = /^\s*([\d.]+)\s*(mm|cm|in|pt|pc|px)?\s*$/.exec(texto || '');
  if (!m) return null;
  return +m[1] * { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96 }[m[2] || 'px'];
}

// Devuelve {trazos, nombre} en mm. Necesita DOMParser: corre en el navegador.
function leerSvg(texto) {
  const doc = new DOMParser().parseFromString(texto, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.localName !== 'svg' || doc.querySelector('parsererror')) return null;
  const vb = numeros(svg.getAttribute('viewBox'));
  const W = aMm(svg.getAttribute('width')), H = aMm(svg.getAttribute('height'));
  let e = 25.4 / 96;
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0 && (W || H)) e = Math.min(W ? W / vb[2] : Infinity, H ? H / vb[3] : Infinity);

  // Colores de línea que vienen por clase, como los exporta Illustrator.
  const clases = {};
  for (const s of doc.querySelectorAll('style')) {
    for (const [, sel, cuerpo] of s.textContent.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const st = /(?:^|;)\s*stroke\s*:\s*([^;]+)/.exec(cuerpo);
      if (st) for (const c of sel.matchAll(/\.([\w-]+)/g)) clases[c[1]] = st[1].trim();
    }
  }
  const estilo = (el, nombre) => {
    const m = new RegExp('(?:^|;)\\s*' + nombre + '\\s*:\\s*([^;]+)').exec(el.getAttribute('style') || '');
    if (m) return m[1].trim();
    if (nombre === 'stroke') for (const c of (el.getAttribute('class') || '').split(/\s+/)) if (clases[c]) return clases[c];
    return el.getAttribute(nombre);
  };
  const conLinea = [], todas = [];
  const recorrer = function (el, m, linea) {
    if (/^(defs|clipPath|mask|symbol|marker|pattern|metadata|title|style|text)$/.test(el.localName)) return;
    if (estilo(el, 'display') === 'none') return;
    const m2 = por(m, transformacion(el.getAttribute('transform')));
    const propia = estilo(el, 'stroke');
    const l = propia && propia !== 'inherit' ? propia : linea;
    const v = (n, d) => { const x = parseFloat(el.getAttribute(n)); return Number.isFinite(x) ? x : d || 0; };
    let d = null;
    if (el.localName === 'path') d = el.getAttribute('d');
    if (el.localName === 'line') d = `M${v('x1')} ${v('y1')}L${v('x2')} ${v('y2')}`;
    if (/^poly(line|gon)$/.test(el.localName)) d = 'M' + numeros(el.getAttribute('points')).join(' ') + (el.localName === 'polygon' ? 'Z' : '');
    if (el.localName === 'rect') {
      const [x, y, w, h] = [v('x'), v('y'), v('width'), v('height')];
      const r = Math.min(v('rx', v('ry')), w / 2, h / 2);
      d = r > 0 ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`;
    }
    if (el.localName === 'circle' || el.localName === 'ellipse') {
      const rx = v('rx', v('r')) , ry = v('ry', v('r')), x = v('cx'), y = v('cy');
      d = `M${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}A${rx} ${ry} 0 0 1 ${x - rx} ${y}Z`;
    }
    if (d) {
      for (const t of leerCamino(d)) {
        const mm = t.map(c => c.map(q => aplicar(m2, q).map(x => x * e)));
        mm.cerrado = t.cerrado;
        todas.push({ t: mm, rect: el.localName === 'rect' });
        if (l && l !== 'none' && l !== 'transparent') conLinea.push(mm);
      }
    }
    for (const h of el.children) recorrer(h, m2, l);
  };
  // El origen queda en la esquina de la hoja.
  recorrer(svg, vb.length === 4 ? [1, 0, 0, 1, -vb[0], -vb[1]] : M1, null);
  // Sin líneas (piezas solo pintadas): valen los contornos, menos un rectángulo de fondo.
  const trazos = conLinea.length ? conLinea : todas.filter((x, i) => !(x.rect && i === 0 && todas.length > 1)).map(x => x.t);
  return { trazos, nombre: (svg.querySelector('title')?.textContent || '').trim() };
}

// ---------- curvas ----------
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function en(c, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]];
}
function tramo(c, t0, t1) {
  const parte = function (q, t) {
    const m = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const ab = m(q[0], q[1]), bc = m(q[1], q[2]), cd = m(q[2], q[3]), abc = m(ab, bc), bcd = m(bc, cd), x = m(abc, bcd);
    return [[q[0], ab, abc, x], [x, bcd, cd, q[3]]];
  };
  let r = c;
  if (t1 < 1) r = parte(r, t1)[0];
  if (t0 > 0) r = parte(r, t0 / t1)[1];
  return r;
}
const invertir = c => [c[3], c[2], c[1], c[0]];
function aplanar(c) {
  const l = dist(c[0], c[1]) + dist(c[1], c[2]) + dist(c[2], c[3]);
  const n = Math.max(2, Math.min(240, Math.ceil(l / 0.5)));
  const p = [];
  for (let i = 0; i <= n; i++) p.push(en(c, i / n));
  p[0] = c[0]; p[n] = c[3];
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return { p, n, caja: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}
function cercano(plano, q) {
  let mejor = { d: Infinity };
  for (let i = 0; i < plano.n; i++) {
    const a = plano.p[i], b = plano.p[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l)) : 0;
    const x = [a[0] + dx * t, a[1] + dy * t], d = dist(x, q);
    if (d < mejor.d) mejor = { d, t: (i + t) / plano.n, q: x };
  }
  return mejor;
}
const lejos = (caja, q, r) => q[0] < caja[0] - r || q[1] < caja[1] - r || q[0] > caja[2] + r || q[1] > caja[3] + r;

// ---------- encontrar las piezas ----------
// Devuelve {piezas, unidas, abiertas, sobras, astillas, caja}.
function encontrar(trazosOriginales, tolerancia) {
  const T = tolerancia;
  const curvas = [];
  const trazos = trazosOriginales.map(t => {
    const l = t.filter(c => dist(c[0], c[3]) > 1e-6 || dist(c[0], c[1]) > 1e-6).map(c => c.map(q => q.slice()));
    l.cerrado = t.cerrado;
    return l;
  }).filter(t => t.length);
  trazos.forEach((t, i) => t.forEach((c, j) => curvas.push({ c, trazo: i, orden: j, ultimo: t.length - 1, plano: aplanar(c), cortes: [] })));

  // 1. Puntas que casi tocan otra línea: se corren hasta tocarla.
  const unidas = [];
  const puntas = curvas.flatMap(k => trazos[k.trazo].cerrado ? [] : [...(k.orden === 0 ? [[k, 0]] : []), ...(k.orden === k.ultimo ? [[k, 3]] : [])]);
  const correr = function (k, cual, q) {
    const v = cual ? k.c[2] : k.c[1], p = k.c[cual], d = [q[0] - p[0], q[1] - p[1]];
    v[0] += d[0]; v[1] += d[1];
    k.c[cual] = q.slice();
    k.plano = aplanar(k.c);
  };
  for (const [k, cual] of puntas) {
    const q = k.c[cual];
    let mejor = { d: Infinity };
    for (const o of curvas) {
      if (o === k || lejos(o.plano.caja, q, T)) continue;
      const vecina = o.trazo === k.trazo && Math.abs(o.orden - k.orden) === 1 && k.ultimo > 1;
      if (vecina) continue;
      const x = cercano(o.plano, q);
      if (x.d < mejor.d) mejor = x;
    }
    if (mejor.d <= 0.01 || mejor.d > T) continue;
    // Si hay un vértice casi igual de cerca, va ahí y no se inventa un ladito.
    let destino = mejor.q, d = mejor.d;
    let candidato = Math.min(T, mejor.d + 0.4);
    for (const o of curvas) for (const e of [0, 3]) {
      if (o === k) continue;
      const x = dist(o.c[e], q);
      if (x <= candidato) { candidato = x; destino = o.c[e]; d = x; }
    }
    if (d > PEGADO) unidas.push({ q: destino.slice(), d });
    correr(k, cual, destino);
  }

  // Dos puntas pueden haberse unido entre sí y quedar juntas al lado de una tercera
  // línea, sin tocarla: en ese caso se corren las dos.
  for (const [k, cual] of puntas) {
    const q = k.c[cual];
    const juntas = puntas.filter(([o, e]) => dist(o.c[e], q) < PEGADO);
    if (juntas.length !== 2) continue;
    let mejor = { d: Infinity };
    for (const o of curvas) {
      if (juntas.some(([j]) => j === o || (j.trazo === o.trazo && Math.abs(j.orden - o.orden) === 1 && j.ultimo > 1)) || lejos(o.plano.caja, q, T)) continue;
      const x = cercano(o.plano, q);
      if (x.d < mejor.d) mejor = x;
    }
    if (mejor.d <= PEGADO || mejor.d > T) continue;
    let destino = mejor.q, candidato = Math.min(T, mejor.d + 0.4);
    for (const o of curvas) for (const e of [0, 3]) {
      if (juntas.some(([j]) => j === o)) continue;
      const x = dist(o.c[e], q);
      if (x <= candidato) { candidato = x; destino = o.c[e]; }
    }
    destino = destino.slice();
    unidas.push({ q: destino, d: dist(destino, q) });
    for (const [o, e] of juntas) correr(o, e, destino);
  }

  // 2. Cruces entre curvas, y puntas que terminan en medio de otra.
  const cruzar = function (A, B) {
    const a = A.plano, b = B.plano, c = b.caja;
    if (a.caja[0] > c[2] || a.caja[2] < c[0] || a.caja[1] > c[3] || a.caja[3] < c[1]) return;
    for (let i = 0; i < a.n; i++) {
      const p = a.p[i], q = a.p[i + 1];
      if (Math.max(p[0], q[0]) < c[0] || Math.min(p[0], q[0]) > c[2] || Math.max(p[1], q[1]) < c[1] || Math.min(p[1], q[1]) > c[3]) continue;
      for (let j = 0; j < b.n; j++) {
        const r = b.p[j], s = b.p[j + 1];
        if (Math.max(p[0], q[0]) < Math.min(r[0], s[0]) || Math.min(p[0], q[0]) > Math.max(r[0], s[0]) || Math.max(p[1], q[1]) < Math.min(r[1], s[1]) || Math.min(p[1], q[1]) > Math.max(r[1], s[1])) continue;
        const d1 = [q[0] - p[0], q[1] - p[1]], d2 = [s[0] - r[0], s[1] - r[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
        // Casi paralelas: es el mismo borde dibujado dos veces, no un cruce. Las puntas
        // de cada línea ya parten a la otra más abajo.
        if (Math.abs(den) < 0.05 * Math.hypot(...d1) * Math.hypot(...d2)) continue;
        const w = [r[0] - p[0], r[1] - p[1]];
        const t = (w[0] * d2[1] - w[1] * d2[0]) / den, u = (w[0] * d1[1] - w[1] * d1[0]) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        A.cortes.push((i + t) / a.n); B.cortes.push((j + u) / b.n);
      }
    }
  };
  for (let i = 0; i < curvas.length; i++) for (let j = i + 1; j < curvas.length; j++) cruzar(curvas[i], curvas[j]);
  for (const k of curvas) for (const e of [0, 3]) for (const o of curvas) {
    if (o === k || lejos(o.plano.caja, k.c[e], PEGADO)) continue;
    const x = cercano(o.plano, k.c[e]);
    if (x.d < PEGADO) o.cortes.push(x.t);
  }

  // 3. Nodos y lados.
  const nodos = [], celdas = new Map();
  const nodo = function (q) {
    const x = Math.round(q[0] / JUNTO), y = Math.round(q[1] / JUNTO);
    let mejor = -1, d = JUNTO;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of celdas.get((x + i) + ',' + (y + j)) || []) {
      const e = dist(nodos[n], q);
      if (e < d) { d = e; mejor = n; }
    }
    if (mejor >= 0) return mejor;
    const k = x + ',' + y;
    if (!celdas.has(k)) celdas.set(k, []);
    celdas.get(k).push(nodos.length);
    nodos.push(q);
    return nodos.length - 1;
  };
  curvas.forEach(k => { nodo(k.c[0]); nodo(k.c[3]); });
  let lados = [];
  for (const k of curvas) {
    const ts = [0, ...k.cortes.sort((a, b) => a - b), 1];
    let t0 = 0, a = nodo(k.c[0]);
    for (const t of ts.slice(1)) {
      const b = t === 1 ? nodo(k.c[3]) : nodo(en(k.c, t));
      if (t === t0) continue;
      const c = tramo(k.c, t0, t).map(q => q.slice());
      const plano = aplanar(c), largo = plano.p.reduce((s, q, i, l) => i ? s + dist(q, l[i - 1]) : 0, 0);
      if (a === b && largo < 3 * JUNTO) { if (t === 1) break; continue; }
      c[0] = nodos[a]; c[3] = nodos[b];
      lados.push({ a, b, c, largo, plano, medio: en(c, 0.5) });
      t0 = t; a = b;
    }
  }
  // La misma línea dibujada dos veces cuenta una sola.
  const vistos = new Map();
  lados = lados.filter(l => {
    const k = Math.min(l.a, l.b) + ',' + Math.max(l.a, l.b), otros = vistos.get(k) || [];
    if (otros.some(o => cercano(o.plano, l.medio).d < 2 * PEGADO)) return false;
    vistos.set(k, [...otros, l]);
    return true;
  });

  // 4. Líneas que no cierran nada: se sacan de a una punta por vez.
  const abiertas = [], sobras = [];
  const podar = function (avisar) {
    const grado = nodos.map(() => 0);
    lados.forEach(l => { grado[l.a]++; grado[l.b]++; });
    for (let n = 0; n < nodos.length; n++) {
      if (grado[n] !== 1) continue;
      const cadena = [];
      let x = n;
      while (grado[x] === 1) {
        const l = lados.find(q => q.a === x || q.b === x);
        lados.splice(lados.indexOf(l), 1);
        cadena.push(l);
        grado[l.a]--; grado[l.b]--;
        x = l.a === x ? l.b : l.a;
      }
      if (!avisar) continue;
      const largo = cadena.reduce((s, l) => s + l.largo, 0);
      const suelto = grado[x] === 0;
      (largo <= Math.max(T, 0.3) ? sobras : abiertas).push({ q: nodos[n], otra: suelto ? nodos[x] : null, largo, lados: cadena.map(l => l.c) });
    }
  };
  podar(true);

  // 5. Recorrer las regiones.
  const recorrer = function () {
    const medios = [];
    lados.forEach((l, i) => {
      const s = aplanar(l.c).p;
      const hacia = (lista) => { const o = lista[0]; const p = lista.find(q => dist(q, o) >= Math.min(0.8, l.largo / 3)) || lista[lista.length - 1]; return Math.atan2(p[1] - o[1], p[0] - o[0]); };
      medios.push({ de: l.a, a: l.b, c: l.c, lado: i, ang: hacia(s) }, { de: l.b, a: l.a, c: invertir(l.c), lado: i, ang: hacia(s.slice().reverse()) });
    });
    const salen = nodos.map(() => []);
    medios.forEach((m, i) => salen[m.de].push(i));
    salen.forEach(l => l.sort((x, y) => medios[x].ang - medios[y].ang));
    const usado = new Set(), caras = [], fuera = [];
    for (let i = 0; i < medios.length; i++) {
      if (usado.has(i)) continue;
      const vuelta = [];
      let x = i;
      while (!usado.has(x)) {
        usado.add(x); vuelta.push(x);
        const l = salen[medios[x].a];
        x = l[(l.indexOf(x ^ 1) + l.length - 1) % l.length];
      }
      const cs = vuelta.map(m => medios[m].c), p = cs.flatMap(c => aplanar(c).p.slice(0, -1));
      const area = areaDe(p);
      (area > 0 ? caras : fuera).push({ curvas: cs, p, area: Math.abs(area), lados: vuelta.map(m => medios[m].lado) });
    }
    return { caras, fuera };
  };

  const astillas = [];
  let r = recorrer();
  for (let vuelta = 0; vuelta < 200; vuelta++) {
    const mala = r.caras.find(c => {
      const largo = c.p.reduce((s, q, i) => s + dist(q, c.p[(i + 1) % c.p.length]), 0);
      return c.area < ASTILLA || 2 * c.area / largo < 0.35;
    });
    if (!mala) break;
    astillas.push({ q: mala.p[0], area: mala.area });
    const sobra = mala.lados.slice().sort((a, b) => lados[b].largo - lados[a].largo)[0];
    lados.splice(sobra, 1);
    podar(false);
    r = recorrer();
  }

  // 6. Un grupo suelto adentro de una pieza le hace un agujero.
  for (const f of r.fuera) {
    const propios = new Set(f.lados);
    const q = f.p[0];
    const dentro = r.caras.filter(c => !c.lados.some(l => propios.has(l)) && c.area > f.area && contiene(c.p, q)).sort((a, b) => a.area - b.area)[0];
    f.hueco = !!dentro;
    if (dentro) (dentro.huecos = dentro.huecos || []).push(f);
  }

  const piezas = r.caras.map(c => {
    const huecos = c.huecos || [];
    const anillos = [c.p, ...huecos.map(h => h.p)];
    return { curvas: [c.curvas, ...huecos.map(h => h.curvas)], anillos, area: c.area - huecos.reduce((s, h) => s + h.area, 0), lados: new Set([...c.lados, ...huecos.flatMap(h => h.lados)]) };
  });
  const orden = p => Math.min(...p.anillos[0].map(q => q[1]));
  piezas.forEach(p => Object.assign(p, centroDe(p.anillos)));
  piezas.sort((a, b) => Math.round(a.centro[1] / 12) - Math.round(b.centro[1] / 12) || a.centro[0] - b.centro[0] || orden(a) - orden(b));
  piezas.forEach((p, i) => { p.numero = i + 1; });
  piezas.forEach(p => { p.vecinas = piezas.filter(o => o !== p && [...o.lados].some(l => p.lados.has(l))).map(o => o.numero); });

  const todos = (piezas.length ? piezas.flatMap(p => p.anillos[0]) : []).concat(abiertas.flatMap(a => a.lados.flatMap(c => aplanar(c).p)));
  const xs = todos.map(q => q[0]), ys = todos.map(q => q[1]);
  const min = l => l.reduce((a, b) => Math.min(a, b), Infinity), max = l => l.reduce((a, b) => Math.max(a, b), -Infinity);
  const caja = todos.length ? { x: min(xs), y: min(ys), w: max(xs) - min(xs), h: max(ys) - min(ys) } : null;
  return { piezas, unidas, abiertas, sobras, astillas, caja, borde: r.fuera.filter(f => !f.hueco).map(f => f.curvas), total: r.fuera.reduce((s, f) => s + (f.hueco ? 0 : f.area), 0) };
}

function areaDe(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
  return a / 2;
}
function contiene(p, q) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
}
const enPieza = (pieza, q) => pieza.anillos.reduce((r, a) => r !== contiene(a, q), false);

// El lugar más holgado de la pieza, para que el número entre bien.
function centroDe(anillos) {
  const pts = anillos.flat(), p = anillos[0];
  const adentro = q => anillos.reduce((r, a) => r !== contiene(a, q), false);
  const aire = q => { let d = Infinity; for (const a of anillos) for (let i = 0; i < a.length; i += 1) d = Math.min(d, dist(a[i], q)); return d; };
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), mejor = { d: -1, q: pts[0] };
  for (let nivel = 0; nivel < 4; nivel++) {
    const N = nivel ? 6 : 16, dx = (x1 - x0) / N, dy = (y1 - y0) / N;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const q = [x0 + dx * i, y0 + dy * j];
      if (!adentro(q)) continue;
      const d = aire(q);
      if (d > mejor.d + 1e-9) mejor = { d, q };
    }
    x0 = mejor.q[0] - dx; x1 = mejor.q[0] + dx; y0 = mejor.q[1] - dy; y1 = mejor.q[1] + dy;
  }
  return { centro: mejor.q, aire: Math.max(mejor.d, 0) };
}

// ---------- espacio para el estaño ----------
// Achica un contorno `d` mm hacia adentro. Se corre cada vértice por la bisectriz y
// después se sacan los rulos que aparecen donde la pieza es muy angosta.
function encoger(p, d) {
  if (!d) return [p];
  d += 0.000137; // evita que dos lados se crucen justo en un vértice
  const n = p.length, q = [];
  const normal = (a, b) => { const l = dist(a, b) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    const n1 = normal(a, b), n2 = normal(b, c), cos = n1[0] * n2[0] + n1[1] * n2[1];
    const gira = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if ((gira > 0 && cos < 0.97) || (gira < 0 && cos < -0.5)) {
      // Punta: los dos lados se pasan de largo y el rulo que forman se saca abajo.
      // Rincón muy cerrado hacia adentro: se corta en vez de estirarse lejos.
      q.push([b[0] + n1[0] * d, b[1] + n1[1] * d], [b[0] + n2[0] * d, b[1] + n2[1] * d]);
    } else {
      const k = d / Math.max(0.02, 1 + cos);
      q.push([b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k]);
    }
  }
  const lazos = [], pila = [q];
  while (pila.length && lazos.length < 500) {
    const l = pila.pop(), corte = primerCruce(l);
    if (!corte) { if (l.length > 2) lazos.push(l); continue; }
    const { i, j, x } = corte;
    pila.push([x, ...l.slice(i + 1, j + 1)], [...l.slice(0, i + 1), x, ...l.slice(j + 1)]);
  }
  // Un pedazo vale si es positivo y de verdad está a `d` del borde.
  const lejosDelBorde = l => { const c = centroDe([l]).centro; return contiene(p, c) && cercano({ p: [...p, p[0]], n }, c).d >= d * 0.99; };
  const buenos = lazos.filter(l => areaDe(l) > 0.5), entera = buenos.length === 1 && areaDe(buenos[0]) > areaDe(p) * 0.5;
  return buenos.filter(l => entera || lejosDelBorde(l)).sort((a, b) => areaDe(b) - areaDe(a)).map(l => simplificar(l, 0.015));
}

function primerCruce(l) {
  const n = l.length;
  for (let i = 0; i < n; i++) {
    const a = l[i], b = l[(i + 1) % n], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = l[j], e = l[(j + 1) % n];
      if ((c[0] < x0 && e[0] < x0) || (c[0] > x1 && e[0] > x1) || (c[1] < y0 && e[1] < y0) || (c[1] > y1 && e[1] > y1)) continue;
      const u = [b[0] - a[0], b[1] - a[1]], v = [e[0] - c[0], e[1] - c[1]], den = u[0] * v[1] - u[1] * v[0];
      if (Math.abs(den) < 1e-12) continue;
      const w = [c[0] - a[0], c[1] - a[1]], s = (w[0] * v[1] - w[1] * v[0]) / den, t = (w[0] * u[1] - w[1] * u[0]) / den;
      if (s > 1e-9 && s < 1 - 1e-9 && t > 1e-9 && t < 1 - 1e-9) return { i, j, x: [a[0] + u[0] * s, a[1] + u[1] * s] };
    }
  }
  return null;
}

// Saca los puntos que no cambian la forma en más de `tol` mm.
function simplificar(l, tol) {
  const tramo2 = function (a, b) {
    let peor = 0, k = -1;
    const p = l[a], q = l[b % l.length], len = dist(p, q);
    for (let i = a + 1; i < b; i++) {
      const d = len < 1e-9 ? dist(p, l[i]) : Math.abs((q[0] - p[0]) * (l[i][1] - p[1]) - (q[1] - p[1]) * (l[i][0] - p[0])) / len;
      if (d > peor) { peor = d; k = i; }
    }
    return peor > tol ? [...tramo2(a, k), ...tramo2(k, b)] : [p];
  };
  let lejano = 1;
  l.forEach((q, i) => { if (dist(q, l[0]) > dist(l[lejano], l[0])) lejano = i; });
  return [...tramo2(0, lejano), ...tramo2(lejano, l.length)];
}

// Contornos listos para cortar, dejando `espacio` mm entre piezas vecinas.
function corte(pieza, espacio) {
  const guardado = pieza.corte;
  if (guardado && guardado.espacio === espacio) return guardado;
  const [afuera, ...huecos] = pieza.anillos;
  // Los huecos vienen recorridos al revés, así que achicar la pieza los agranda.
  const lista = [...encoger(afuera, espacio / 2), ...huecos.map(h => agrandar(h, espacio / 2))];
  const area = lista.reduce((s, l, i) => s + (i < lista.length - huecos.length ? 1 : -1) * Math.abs(areaDe(l)), 0);
  const largo = lista.reduce((s, l) => s + l.reduce((t, q, i) => t + dist(q, l[(i + 1) % l.length]), 0), 0);
  pieza.corte = { espacio, lista, area, largo, partes: lista.length - huecos.length, d: lista.map(l => 'M' + l.map(q => num(q[0]) + ',' + num(q[1])).join(' L') + ' Z').join(' ') };
  return pieza.corte;
}
function agrandar(h, d) {
  if (!d) return h;
  const p = areaDe(h) > 0 ? h : h.slice().reverse(), n = p.length;
  return simplificar(p.map((b, i) => {
    const a = p[(i + n - 1) % n], c = p[(i + 1) % n], l1 = dist(a, b) || 1, l2 = dist(b, c) || 1;
    const n1 = [(b[1] - a[1]) / l1, -(b[0] - a[0]) / l1], n2 = [(c[1] - b[1]) / l2, -(c[0] - b[0]) / l2];
    const k = d / Math.max(0.3, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k];
  }), 0.015);
}

// Metros de unión para soldar: entre dos piezas cuenta una sola vez, y el borde de
// afuera también lleva estaño.
function uniones(d) {
  const vuelta = p => p.reduce((s, q, i) => s + dist(q, p[(i + 1) % p.length]), 0);
  const total = d.piezas.reduce((s, p) => s + p.anillos.reduce((t, a) => t + vuelta(a), 0), 0);
  const afuera = d.borde.length ? d.borde.reduce((s, cs) => s + vuelta(cs.flatMap(c => aplanar(c).p.slice(0, -1))), 0) : d.contorno || 0;
  return (total + afuera) / 2 / 1000;
}

// ---------- tamaño ----------
function escalar(d, f) {
  const q = a => [a[0] * f, a[1] * f], cs = l => l.map(c => c.map(q));
  return Object.assign({}, d, {
    piezas: d.piezas.map(p => ({ numero: p.numero, vecinas: p.vecinas, tipo: p.tipo, giro: p.giro, curvas: p.curvas.map(cs), anillos: p.anillos.map(a => a.map(q)), area: p.area * f * f, centro: q(p.centro), aire: p.aire * f })),
    borde: d.borde.map(cs), total: d.total * f * f,
    abiertas: d.abiertas.map(a => Object.assign({}, a, { q: q(a.q), lados: cs(a.lados) })),
    ...Object.fromEntries(['unidas', 'sobras', 'astillas'].map(n => [n, d[n].map(a => Object.assign({}, a, { q: q(a.q) }))])),
    caja: d.caja && { x: d.caja.x * f, y: d.caja.y * f, w: d.caja.w * f, h: d.caja.h * f },
  });
}

// Un diseño de geometria.js, en el mismo formato que `encontrar`.
function desdeDiseno(dis, contorno) {
  const pega = new Map(), clave = q => Math.round(q[0] * 20) + ',' + Math.round(q[1] * 20);
  const piezas = dis.piezas.map(p => {
    const curvas = p.p.flatMap((a, i) => {
      const b = p.p[(i + 1) % p.p.length], f = p.s ? p.s[i] : 0;
      if (!f) return [recta(a, b)];
      const c = dist(a, b), R = (c * c / 4 + f * f) / (2 * Math.abs(f));
      return arco(a, R, R, 0, false, f > 0, b);
    });
    const anillo = curvas.flatMap(c => aplanar(c).p.slice(0, -1));
    p.p.forEach(q => { const k = clave(q); if (!pega.has(k)) pega.set(k, []); pega.get(k).push(p.numero); });
    return Object.assign({ curvas: [curvas], anillos: [anillo], area: areaDe(anillo), numero: p.numero, tipo: p.tipo, giro: p.giro }, centroDe([anillo]));
  });
  const vecinas = piezas.map(() => new Set());
  for (const l of pega.values()) for (const a of l) for (const b of l) if (a !== b) vecinas[a - 1].add(b);
  piezas.forEach((p, i) => { p.vecinas = [...vecinas[i]]; });
  return { piezas, unidas: [], abiertas: [], sobras: [], astillas: [], borde: [], total: piezas.reduce((s, p) => s + p.area, 0), caja: { x: 0, y: 0, w: dis.W, h: dis.H }, contorno: dis.redondo ? Math.PI * dis.W : 2 * (dis.W + dis.H) };
}

// Hacia dónde es más larga la pieza, en grados de 0 a 180: ahí va la veta si nadie la gira.
function direccion(pieza) {
  const p = pieza.anillos[0], c = [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / p.length);
  let xx = 0, yy = 0, xy = 0;
  for (const q of p) { const x = q[0] - c[0], y = q[1] - c[1]; xx += x * x; yy += y * y; xy += x * y; }
  if (Math.hypot(xx - yy, 2 * xy) < 0.12 * (xx + yy)) return 90;
  return Math.round(((Math.atan2(2 * xy, xx - yy) / 2 * 180 / Math.PI) + 180) % 180) % 180;
}

// ---------- SVG ----------
const num = x => String(Math.round(x * 1000) / 1000);
const esRecta = c => { const l = dist(c[0], c[3]); return l > 0 && [1, 2].every(i => Math.abs((c[3][0] - c[0][0]) * (c[i][1] - c[0][1]) - (c[3][1] - c[0][1]) * (c[i][0] - c[0][0])) / l < 1e-3); };
function camino(anillos) {
  return anillos.map(cs => 'M' + num(cs[0][0][0]) + ',' + num(cs[0][0][1]) + cs.map(c => esRecta(c)
    ? ' L' + num(c[3][0]) + ',' + num(c[3][1])
    : ' C' + c.slice(1).map(q => num(q[0]) + ',' + num(q[1])).join(' ')).join('') + ' Z').join(' ');
}
const cuerpo = p => Math.max(1.6, Math.min(6, p.aire * 0.7));

// Flecha de dos puntas, al costado del número.
function flecha(p, grados) {
  const a = grados * Math.PI / 180, e = [Math.cos(a), Math.sin(a)], v = e[0] >= 0 ? [-e[1], e[0]] : [e[1], -e[0]];
  const largo = Math.min(11, p.aire * 1.25) / 2, corrida = Math.min(cuerpo(p) * 0.95, p.aire * 0.62), punta = largo * 0.34;
  const m = [p.centro[0] + v[0] * corrida, p.centro[1] + v[1] * corrida];
  const P = (x, y) => num(m[0] + e[0] * x + v[0] * y) + ',' + num(m[1] + e[1] * x + v[1] * y);
  const ala = punta * 0.65;
  return `M${P(-largo, 0)} L${P(largo, 0)} M${P(largo - punta, -ala)} L${P(largo, 0)} L${P(largo - punta, ala)} M${P(punta - largo, -ala)} L${P(-largo, 0)} L${P(punta - largo, ala)}`;
}

// o: {espacio, colorDe(pieza), giroDe(pieza) -> grados o null, conColor}
function svg(dibujo, o) {
  const m = 5, { x, y, w, h } = dibujo.caja, espacio = o.espacio || 0;
  const vetas = dibujo.piezas.map(p => [p, o.giroDe ? o.giroDe(p) : null]).filter(q => q[1] !== null);
  const capa = (id, nombre, lineas, extra) => `  <g inkscape:groupmode="layer" id="${id}" inkscape:label="${nombre}"${extra || ''}>\n${lineas.join('\n')}\n  </g>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${num(w + 2 * m)}mm" height="${num(h + 2 * m)}mm" viewBox="${num(x - m)} ${num(y - m)} ${num(w + 2 * m)} ${num(h + 2 * m)}">
${[...(espacio ? [capa('capa-armado', 'Armado (dibujo sin espacio)', dibujo.piezas.map(p => `    <path d="${camino(p.curvas)}" style="fill:none;stroke:#0000ff;stroke-width:0.2"/>`), ' style="display:none"')] : []),
    capa('capa-piezas', 'Piezas', dibujo.piezas.map(p => `    <path id="pieza-${p.numero}" inkscape:label="Pieza ${p.numero}" d="${espacio ? corte(p, espacio).d : camino(p.curvas)}" style="fill:${o.conColor ? o.colorDe(p) : 'none'};fill-opacity:${o.conColor ? 0.45 : 1};fill-rule:evenodd;stroke:#000000;stroke-width:0.2;stroke-linejoin:round"/>`)),
    ...(vetas.length ? [capa('capa-vetas', 'Dirección de la veta', vetas.map(([p, g]) => `    <path d="${flecha(p, g)}" style="fill:none;stroke:#000000;stroke-width:0.25;stroke-linecap:round"/>`))] : []),
    capa('capa-numeros', 'Números', dibujo.piezas.map(p => `    <text x="${num(p.centro[0])}" y="${num(p.centro[1] + cuerpo(p) * 0.35)}" style="font-size:${num(cuerpo(p))}px;font-family:sans-serif;text-anchor:middle;fill:#000000">${p.numero}</text>`))].join('\n')}
</svg>
`;
}

root.Trazos = { leerSvg, leerCamino, encontrar, enPieza, camino, cuerpo, svg, aplanar, areaDe, corte, flecha, escalar, desdeDiseno, direccion, cercano, uniones };
})(typeof self !== 'undefined' ? self : this);
