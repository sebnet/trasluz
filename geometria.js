// Geometría del generador de vitrales. Sin IA y sin azar real: los mismos ajustes
// y la misma semilla dan siempre el mismo diseño. Todas las medidas están en mm.
(function (root) {
'use strict';

const RAD = Math.PI / 180;

// Límites de corte. Son una estimación: se cambian desde la página.
const LIMITES = {
  angulo: 30,   // punta más fina permitida, en grados
  ancho: 8,     // parte más angosta de una pieza, en mm
  area: 1.5,    // pieza más chica, en cm2
  hundido: 13,  // cuánto puede entrar una curva, en % de su largo
};

// ---------- azar con semilla ----------
function azar(semilla) {
  let a = (semilla * 2654435761) >>> 0;
  const siguiente = function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 5; i++) siguiente();
  return siguiente;
}

// ---------- medidas de una pieza ----------
// Una pieza es {p: [[x,y],...], s: [flecha de cada lado]}. La flecha es cuánto se
// abomba el lado hacia afuera (+) o hacia adentro (-); 0 es un lado recto.
function areaPoligono(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

function radioDeArco(cuerda, flecha) {
  const f = Math.abs(flecha);
  return (cuerda * cuerda / 4 + f * f) / (2 * f);
}

// Pasa los arcos a tramos cortos.
function contorno(pieza, tramos) {
  const n = tramos || 12;
  const res = [];
  for (let i = 0; i < pieza.p.length; i++) {
    const a = pieza.p[i];
    const b = pieza.p[(i + 1) % pieza.p.length];
    const f = pieza.s ? pieza.s[i] : 0;
    res.push(a);
    if (!f) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const c = Math.hypot(dx, dy);
    const R = radioDeArco(c, f);
    const medio = 2 * Math.atan(2 * Math.abs(f) / c);
    const ux = dx / c, uy = dy / c;
    const signo = Math.sign(f);
    const nx = uy * signo, ny = -ux * signo; // hacia donde se abomba
    for (let k = 1; k < n; k++) {
      const t = -medio + 2 * medio * k / n;
      const lado = R * Math.sin(t) + c / 2;
      const alto = R * Math.cos(t) - R * Math.cos(medio);
      res.push([a[0] + ux * lado + nx * alto, a[1] + uy * lado + ny * alto]);
    }
  }
  return res;
}

function casco(puntos) {
  const p = puntos.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const giro = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const mitad = function (lista) {
    const h = [];
    for (const q of lista) {
      while (h.length > 1 && giro(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return mitad(p).concat(mitad(p.reverse()));
}

function medir(pieza) {
  const p = pieza.p, n = p.length;
  let minimo = 360, giroTotal = 0, invertida = false;
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (l1 < 1e-6 || l2 < 1e-6) return { roto: true };
    const cruz = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const punto = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
    const giro = Math.atan2(cruz, punto) / RAD;
    giroTotal += giro;
    let interior = 180 - giro;
    if (pieza.s) {
      interior += 2 * Math.atan(2 * pieza.s[(i + n - 1) % n] / l1) / RAD;
      interior += 2 * Math.atan(2 * pieza.s[i] / l2) / RAD;
    }
    if (interior < minimo) minimo = interior;
    if (interior > 300) invertida = true;
  }
  if (invertida || Math.abs(giroTotal - 360) > 1) return { roto: true };

  const borde = pieza.s ? contorno(pieza) : p;
  const h = casco(borde);
  let ancho = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let lejos = 0;
    for (const q of h) {
      const d = ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l;
      if (d > lejos) lejos = d;
    }
    if (lejos < ancho) ancho = lejos;
  }

  // Hundido: qué tan profundo entra el borde respecto de su envolvente.
  let hundido = 0, entra = 0;
  if (h.length < borde.length) {
    const enCasco = new Set(h);
    const m = borde.length;
    let inicio = 0;
    while (!enCasco.has(borde[inicio])) inicio++;
    let a = borde[inicio], hondo = [];
    for (let k = 1; k <= m; k++) {
      const q = borde[(inicio + k) % m];
      if (!enCasco.has(q)) { hondo.push(q); continue; }
      const l = Math.hypot(q[0] - a[0], q[1] - a[1]);
      for (const o of hondo) {
        const d = Math.abs((q[0] - a[0]) * (o[1] - a[1]) - (q[1] - a[1]) * (o[0] - a[0])) / l;
        hundido = Math.max(hundido, 100 * d / l);
        entra = Math.max(entra, d);
      }
      a = q; hondo = [];
    }
  }
  return { angulo: minimo, ancho: ancho - entra, area: areaPoligono(borde) / 100, hundido };
}

// 0 si la pieza se puede cortar; si no, cuánto le falta.
function falta(m, lim) {
  if (m.roto) return Infinity;
  let f = 0;
  if (m.angulo < lim.angulo - 0.01) f += 0.3 + (lim.angulo - m.angulo) / lim.angulo;
  if (m.ancho < lim.ancho - 0.001) f += 0.3 + (lim.ancho - m.ancho) / lim.ancho;
  if (m.area < lim.area - 0.0001) f += 0.3 + (lim.area - m.area) / lim.area;
  if (m.hundido > lim.hundido + 0.01) f += 0.3 + Math.min(3, (m.hundido - lim.hundido) / 10);
  return f;
}

// ---------- malla: piezas que comparten vértices ----------
// Como los vecinos usan el mismo vértice, moverlo nunca deja un hueco.
function recortar(p, W, H) {
  const cortes = [[0, 0, 1], [0, W, -1], [1, 0, 1], [1, H, -1]];
  for (const [eje, valor, signo] of cortes) {
    const res = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      const da = (a[eje] - valor) * signo, db = (b[eje] - valor) * signo;
      if (da >= 0) res.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
        const t = da / (da - db);
        const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        q[eje] = valor;
        res.push(q);
      }
    }
    p = res;
    if (p.length < 3) return null;
  }
  return p;
}

function crearMalla(poligonos, W, H) {
  const v = [], caras = [], celdas = new Map();
  const buscar = function (q) {
    const x = Math.abs(q[0]) < 1e-3 ? 0 : Math.abs(q[0] - W) < 1e-3 ? W : q[0];
    const y = Math.abs(q[1]) < 1e-3 ? 0 : Math.abs(q[1] - H) < 1e-3 ? H : q[1];
    const cx = Math.round(x * 100), cy = Math.round(y * 100);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const id = celdas.get((cx + i) + ',' + (cy + j));
      if (id !== undefined) return id;
    }
    celdas.set(cx + ',' + cy, v.length);
    v.push([x, y]);
    return v.length - 1;
  };
  for (const { p, tipo, giro } of poligonos) {
    const c = recortar(p, W, H);
    if (!c) continue;
    let ids = c.map(buscar);
    ids = ids.filter((id, i) => id !== ids[(i + 1) % ids.length]);
    if (ids.length < 3) continue;
    const a = areaPoligono(ids.map(i => v[i]));
    if (Math.abs(a) < 0.05) continue; // astilla sin área
    if (a < 0) ids.reverse();
    caras.push({ ids, tipo, giro });
  }
  return { v, caras, W, H };
}

function reparar(malla, lim, tipica, gasto) {
  const { v, caras, W, H } = malla;
  // El arreglo de los bordes casi no admite entradas, aunque el límite sea más amplio.
  const estricto = Object.assign({}, lim, { hundido: Math.min(lim.hundido, 2) });
  const usan = v.map(() => new Set());
  caras.forEach((c, i) => c.ids.forEach(k => usan[k].add(i)));
  const costo = ids => falta(medir({ p: ids.map(i => v[i]) }), estricto);
  const costos = caras.map(c => costo(c.ids));

  const lados = function (k) {
    const [x, y] = v[k];
    return (x === 0 ? 1 : 0) | (x === W ? 2 : 0) | (y === 0 ? 4 : 0) | (y === H ? 8 : 0);
  };
  const esquina = l => (l & 3) && (l & 12);
  const sinRepetir = ids => ids.filter((id, i) => id !== ids[(i + 1) % ids.length]);

  // Cada arreglo es {cambios: Map(cara -> ids o null), mover: [vértice, x, y]}.
  const evaluar = function (arreglo) {
    let previo = null;
    if (arreglo.mover) {
      const [k, x, y] = arreglo.mover;
      previo = v[k];
      v[k] = [x, y];
    }
    let suma = arreglo.extra || 0;
    for (const [i, ids] of arreglo.cambios) {
      if (ids) suma += costo(ids);
      suma -= costos[i];
      if (suma === Infinity) break;
    }
    if (previo) v[arreglo.mover[0]] = previo;
    return suma;
  };

  const candidatos = function (i) {
    const ids = caras[i].ids, n = ids.length, res = [];
    for (let e = 0; e < n; e++) {
      const a = ids[e], b = ids[(e + 1) % n];
      // Juntar los dos extremos de un lado.
      const la = lados(a), lb = lados(b);
      const largo = Math.hypot(v[a][0] - v[b][0], v[a][1] - v[b][1]);
      if (largo < tipica * 0.8) {
        const opciones = [];
        const enBorde = (la && lb) ? (la & lb) : true;
        if (enBorde) {
          if ((la & lb) === lb) opciones.push(v[a]);
          if ((la & lb) === la) opciones.push(v[b]);
          if (la === lb && !esquina(la)) opciones.push([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2]);
        }
        for (const q of opciones) {
          const cambios = new Map();
          for (const c of new Set([...usan[a], ...usan[b]])) {
            const nuevos = sinRepetir(caras[c].ids.map(k => k === b ? a : k));
            const repetido = new Set(nuevos).size < nuevos.length;
            if (repetido) { cambios.clear(); break; }
            cambios.set(c, nuevos.length < 3 ? null : nuevos);
          }
          if (cambios.size) res.push({ cambios, mover: [a, q[0], q[1]], extra: 0.02 * largo / tipica });
        }
      }
      // Unir con el vecino de ese lado.
      const vecino = [...usan[a]].find(c => c !== i && usan[b].has(c)
        && caras[c].ids[(caras[c].ids.indexOf(b) + 1) % caras[c].ids.length] === a);
      if (vecino !== undefined) {
        const unida = unir(ids, caras[vecino].ids);
        if (unida) {
          const area = areaPoligono(unida.map(k => v[k]));
          const cambios = new Map([[vecino, unida], [i, null]]);
          res.push({ cambios, extra: 0.12 + 0.25 * Math.max(0, area / (tipica * tipica) - 1.1) });
        }
      }
      // Sacar un vértice que ya no hace falta.
      const duenios = [...usan[a]];
      const suelto = !esquina(la) && duenios.length === (la ? 1 : 2);
      if (suelto && duenios.every(c => caras[c].ids.length > 3)) {
        res.push({ cambios: new Map(duenios.map(c => [c, caras[c].ids.filter(k => k !== a)])) });
      }
      // Correr un vértice.
      if (!esquina(la)) {
        for (const paso of [0.08, 0.2, 0.35]) {
          for (let g = 0; g < 8; g++) {
            const dx = Math.cos(g * Math.PI / 4), dy = Math.sin(g * Math.PI / 4);
            if (la & 3 && Math.abs(dx) > 0.01) continue;
            if (la & 12 && Math.abs(dy) > 0.01) continue;
            const x = la & 3 ? v[a][0] : v[a][0] + dx * paso * tipica;
            const y = la & 12 ? v[a][1] : v[a][1] + dy * paso * tipica;
            if (x < 0 || y < 0 || x > W || y > H) continue;
            if (!la && (x < 0.5 || y < 0.5 || x > W - 0.5 || y > H - 0.5)) continue;
            res.push({ cambios: new Map(duenios.map(c => [c, caras[c].ids])), mover: [a, x, y], extra: 0.1 * paso });
          }
        }
      }
    }
    return res;
  };

  const aplicar = function (arreglo) {
    if (arreglo.mover) v[arreglo.mover[0]] = [arreglo.mover[1], arreglo.mover[2]];
    for (const [i, ids] of arreglo.cambios) {
      caras[i].ids.forEach(k => usan[k].delete(i));
      if (!ids) { caras[i].ids = []; costos[i] = 0; continue; }
      caras[i].ids = ids;
      ids.forEach(k => usan[k].add(i));
    }
    for (const [i, ids] of arreglo.cambios) if (ids) costos[i] = costo(ids);
  };

  for (let vuelta = 0; vuelta < 600; vuelta++) {
    const malas = costos.map((c, i) => [c, i]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    if (!malas.length) break;
    if (gasto.quedan <= 0) return null;
    let hecho = false;
    for (const [, i] of malas) {
      let mejor = null, valor = -0.005;
      for (const arreglo of candidatos(i)) {
        gasto.quedan--;
        const x = evaluar(arreglo);
        if (x < valor - 1e-9) { valor = x; mejor = arreglo; }
      }
      if (mejor) { aplicar(mejor); hecho = true; break; }
    }
    if (!hecho) return null;
  }
  if (costos.some(c => c > 0)) return null;
  return caras.filter(c => c.ids.length).map(c => ({ p: c.ids.map(i => v[i]), s: null, tipo: c.tipo, giro: c.giro }));
}

// Une dos caras que comparten un solo tramo seguido de borde.
function unir(A, B) {
  const n = A.length, enB = new Map(B.map((k, i) => [k, i]));
  const comparte = A.map((a, i) => {
    const b = A[(i + 1) % n];
    return enB.has(a) && enB.has(b) && B[(enB.get(b) + 1) % B.length] === a;
  });
  const total = comparte.filter(Boolean).length;
  if (!total || total === n) return null;
  let ini = comparte.findIndex((x, i) => x && !comparte[(i + n - 1) % n]);
  for (let k = 0; k < total; k++) if (!comparte[(ini + k) % n]) return null;
  const res = [];
  for (let k = total; k <= n; k++) res.push(A[(ini + k) % n]);     // fin del tramo -> inicio
  const desde = enB.get(A[ini]);
  for (let k = 1; k < B.length - total; k++) res.push(B[(desde + k) % B.length]);
  return new Set(res).size === res.length ? res : null;
}

// ---------- familia 1: Penrose y sus primos ----------
// Método de De Bruijn: cada cruce de dos rectas de una grilla múltiple es un rombo.
function penrose(o, lado, r, vuelta) {
  const n = o.simetria / 2; // 4, 5 o 6 direcciones
  const paso = n === 5 ? 2 * Math.PI / 5 : Math.PI / n;
  const giro0 = Math.PI / 2;
  const dir = [];
  for (let j = 0; j < n; j++) dir.push([Math.cos(giro0 + j * paso), Math.sin(giro0 + j * paso)]);
  let corrimiento;
  if (o.centrado) {
    corrimiento = dir.map(() => n === 5 ? (o.semilla % 2 ? 0.4 : 0.2) : 0.5);
  } else {
    corrimiento = dir.map(() => r());
    if (n === 5) corrimiento[4] = -(corrimiento[0] + corrimiento[1] + corrimiento[2] + corrimiento[3]);
  }
  const alcance = Math.hypot(o.W, o.H) / 2 / lado * 2 / n + 6;
  const K = Math.ceil(alcance) + 1;
  const cx = o.W / 2 + (o.centrado ? 0 : vuelta * lado * 0.13);
  const cy = o.H / 2 + (vuelta * lado * 0.17) * (vuelta % 2 ? 1 : -1);
  const res = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const det = dir[a][0] * dir[b][1] - dir[a][1] * dir[b][0];
    for (let ka = -K; ka <= K; ka++) for (let kb = -K; kb <= K; kb++) {
      const ca = ka - corrimiento[a], cb = kb - corrimiento[b];
      const x = (ca * dir[b][1] - cb * dir[a][1]) / det;
      const y = (cb * dir[a][0] - ca * dir[b][0]) / det;
      if (Math.hypot(x, y) > alcance) continue;
      let px = 0, py = 0;
      for (let j = 0; j < n; j++) {
        const k = j === a ? ka : j === b ? kb : Math.ceil(x * dir[j][0] + y * dir[j][1] + corrimiento[j] - 1e-9);
        px += k * dir[j][0]; py += k * dir[j][1];
      }
      const punto = (i, j) => [
        cx + (px + i * dir[a][0] + j * dir[b][0]) * lado,
        cy + (py + i * dir[a][1] + j * dir[b][1]) * lado];
      const separacion = Math.min(b - a, n - (b - a));
      res.push({ p: [punto(0, 0), punto(1, 0), punto(1, 1), punto(0, 1)], tipo: separacion, giro: (a + b) % n });
    }
  }
  return res;
}

// ---------- familia 2: estrellas árabes ----------
// Método de Hankin: de la mitad de cada lado de un teselado salen dos rectas.
// Cada estrella se parte en gajos alrededor de un centro, para que ninguna pieza
// tenga rincones que no se puedan cortar.
function teselado(simetria) {
  const poligono = (cx, cy, n, giro, l) => {
    const R = l / 2 / Math.sin(Math.PI / n);
    return Array.from({ length: n }, (_, i) => [cx + R * Math.cos(giro + 2 * Math.PI * i / n), cy + R * Math.sin(giro + 2 * Math.PI * i / n)]);
  };
  const S3 = Math.sqrt(3);
  if (simetria === 8) {
    const d = 1 + Math.SQRT2;
    return { base: [[d, 0], [0, d]], caras: [poligono(0, 0, 8, Math.PI / 8, 1), poligono(d / 2, d / 2, 4, 0, 1)] };
  }
  if (simetria === 6) {
    return { base: [[S3, 0], [S3 / 2, 1.5]], caras: [poligono(0, 0, 6, Math.PI / 6, 1)] };
  }
  // 4.6.12
  const d = 3 + S3, caras = [poligono(0, 0, 12, Math.PI / 12, 1)];
  for (let i = 0; i < 3; i++) {
    const g = i * Math.PI / 3;
    caras.push(poligono(d / 2 * Math.cos(g), d / 2 * Math.sin(g), 4, g + Math.PI / 4, 1));
  }
  for (let i = 0; i < 2; i++) {
    const g = Math.PI / 6 + i * Math.PI / 3;
    caras.push(poligono(d / S3 * Math.cos(g), d / S3 * Math.sin(g), 6, g + Math.PI / 6, 1));
  }
  return { base: [[d, 0], [d / 2, d * S3 / 2]], caras };
}

function estrellas(o, lado, r, vuelta) {
  const t = teselado(o.simetria);
  const abertura = o.punta;                    // ángulo de la recta con el lado
  const centro = 0.3 + 0.25 * r();             // tamaño del centro de cada estrella
  const enVertice = r() < 0.35;
  const girado = o.simetria !== 8 && r() < 0.5;
  // Cada estrella de n puntas ocupa un polígono de n lados: el lado sale del tamaño pedido.
  const e = lado * (o.simetria === 6 ? 1.35 : 1.15);
  const base0 = enVertice ? t.caras[t.caras.length - 1].reduce((s, q) => [s[0] + q[0], s[1] + q[1]], [0, 0]).map(x => x / t.caras[t.caras.length - 1].length) : [0, 0];
  const mx = vuelta * 0.11 * (vuelta % 2 ? 1 : -1), my = vuelta * 0.07;
  const aPanel = q => {
    let x = q[0] - base0[0] + mx, y = q[1] - base0[1] + my;
    if (girado) [x, y] = [y, x];
    return [o.W / 2 + x * e, o.H / 2 + y * e];
  };
  const alcance = Math.ceil(Math.hypot(o.W, o.H) / e / 1.5 / Math.hypot(...t.base[0])) + 2;
  const res = [], esquinas = new Map();
  const clave = q => Math.round(q[0] * 1000) + ',' + Math.round(q[1] * 1000);
  for (let i = -alcance; i <= alcance; i++) for (let j = -alcance; j <= alcance; j++) {
    const dx = i * t.base[0][0] + j * t.base[1][0], dy = i * t.base[0][1] + j * t.base[1][1];
    for (const cara0 of t.caras) {
      const cara = cara0.map(q => [q[0] + dx, q[1] + dy]);
      const n = cara.length;
      const c = cara.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]);
      const medios = cara.map((q, k) => [(q[0] + cara[(k + 1) % n][0]) / 2, (q[1] + cara[(k + 1) % n][1]) / 2]);
      // Un cuadrado da una estrella de 4 puntas con rincones: se parte en 4 gajos si
      // entran, y si no se le enderezan los lados.
      const cuadrada = n === 4 && lado < 45;
      const angulo = cuadrada ? 45 : abertura;
      // El cruce queda en la recta del centro al vértice, a una altura fija por el ángulo.
      const cruces = cara.map((q, k) => {
        const m = medios[k];
        const l = Math.hypot(q[0] - m[0], q[1] - m[1]);
        const interior = Math.PI * (n - 2) / n / 2;
        const h = l * Math.sin(angulo * RAD) / Math.sin(Math.PI - angulo * RAD - interior);
        const L = Math.hypot(c[0] - q[0], c[1] - q[1]);
        return [q[0] + (c[0] - q[0]) * h / L, q[1] + (c[1] - q[1]) * h / L];
      });
      for (let k = 0; k < n; k++) {
        const id = clave(cara[k]);
        if (!esquinas.has(id)) esquinas.set(id, { c: cara[k], puntos: [] });
        esquinas.get(id).puntos.push(cruces[k], medios[k], medios[(k + n - 1) % n]);
      }
      if (cuadrada) {
        // Lleva también los cruces, aunque estén en línea recta: los usan los vecinos.
        res.push({ p: medios.flatMap((m, k) => [cruces[k], m]), tipo: 3, giro: 0 });
        continue;
      }
      if (n === 4) {
        for (let k = 0; k < 4; k++) res.push({ p: [c, cruces[k], medios[k], cruces[(k + 1) % 4]], tipo: 3, giro: k % 2 });
        continue;
      }
      const nucleo = cruces.map(q => [c[0] + (q[0] - c[0]) * centro * 1.25, c[1] + (q[1] - c[1]) * centro * 1.25]);
      res.push({ p: nucleo, tipo: 0, giro: 0 });
      for (let k = 0; k < n; k++) {
        const k2 = (k + 1) % n;
        res.push({ p: [nucleo[k], cruces[k], medios[k], cruces[k2], nucleo[k2]], tipo: n === 6 && o.simetria === 12 ? 4 : 1, giro: k % 2 });
      }
    }
  }
  for (const { c, puntos } of esquinas.values()) {
    if (puntos.length < 9) continue;
    const unicos = new Map(puntos.map(q => [clave(q), q]));
    const p = [...unicos.values()].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]));
    res.push({ p, tipo: 2, giro: 0 });
  }
  return res.map(q => Object.assign(q, { p: q.p.map(aPanel) }));
}

// ---------- familia 3: rosetón ----------
// Se arma por anillos, del centro hacia afuera. Cada anillo elige entre los motivos
// que pasan los límites, así que nunca hace falta arreglar nada.
function roseton(o, lado, r, lim) {
  const R = o.W / 2, n = o.simetria;
  const punto = (radio, a) => [R + radio * Math.sin(a), R - radio * Math.cos(a)];
  const flecha = (radio, a) => radio * (1 - Math.cos(a / 2)); // de un arco de círculo
  // Los puntos van en sentido horario en pantalla, con y hacia abajo: área positiva.
  const motivos = {
    gajos(r1, r2, m, f) {
      const a = 2 * Math.PI / m;
      return i => [{ p: [punto(r1, (i + f) * a), punto(r2, (i + f) * a), punto(r2, (i + 1 + f) * a), punto(r1, (i + 1 + f) * a)], s: [0, flecha(r2, a), 0, -flecha(r1, a)], tipo: 0 }];
    },
    petalos(r1, r2, m, f, b) {
      const a = 2 * Math.PI / m, g = b * (r2 - r1);
      return i => [
        { p: [punto(r1, (i + f) * a), punto(r2, (i + 0.5 + f) * a), punto(r1, (i + 1 + f) * a)], s: [g, g, -flecha(r1, a)], tipo: 1 },
        { p: [punto(r1, (i + f) * a), punto(r2, (i - 0.5 + f) * a), punto(r2, (i + 0.5 + f) * a)], s: [-g, flecha(r2, a), -g], tipo: 2 }];
    },
    rombos(r1, r2, m, f, b) {
      const a = 2 * Math.PI / m, rm = r1 + (r2 - r1) * 0.5, g = b * (r2 - r1) / 2;
      return i => [
        { p: [punto(r1, (i + f) * a), punto(rm, (i - 0.5 + f) * a), punto(r2, (i + f) * a), punto(rm, (i + 0.5 + f) * a)], s: [g, g, g, g], tipo: 1 },
        { p: [punto(r1, (i + f) * a), punto(rm, (i + 0.5 + f) * a), punto(r1, (i + 1 + f) * a)], s: [-g, -g, -flecha(r1, a)], tipo: 2 },
        { p: [punto(rm, (i + 0.5 + f) * a), punto(r2, (i + f) * a), punto(r2, (i + 1 + f) * a)], s: [-g, flecha(r2, a), -g], tipo: 3 }];
    },
    escudos(r1, r2, m, f, b) {
      const a = 2 * Math.PI / m, rm = r1 + (r2 - r1) * 0.55, g = b * (r2 - r1) / 2;
      return i => [
        { p: [punto(r1, (i + f) * a), punto(rm, (i + f) * a), punto(r2, (i + 0.5 + f) * a), punto(rm, (i + 1 + f) * a), punto(r1, (i + 1 + f) * a)], s: [0, g, g, 0, -flecha(r1, a)], tipo: 1 },
        { p: [punto(rm, (i + f) * a), punto(r2, (i - 0.5 + f) * a), punto(r2, (i + 0.5 + f) * a)], s: [-g, flecha(r2, a), -g], tipo: 3 }];
    },
  };
  const elegirAnillo = function (r1, r2, previo) {
    const opciones = [];
    for (const nombre of Object.keys(motivos)) for (const m of [n, 2 * n, 4 * n]) {
      const ancho = Math.PI * (r1 + r2) / m;
      if (ancho > lado * 2.4 || ancho < lado * 0.55) continue;
      for (const b of nombre === 'gajos' ? [0] : [0.1, 0.05, 0]) {
        const f = r() < 0.5 && m > n ? 0.5 : 0;
        const hacer = motivos[nombre](r1, r2, m, f, b);
        if (!hacer(0).every(q => falta(medir(q), lim) === 0)) continue;
        const peso = (nombre === previo ? 0.1 : 1) * (nombre === 'gajos' ? 0.35 : 1);
        opciones.push({ nombre, m, hacer, peso });
        break;
      }
    }
    if (!opciones.length) return null;
    let x = r() * opciones.reduce((s, q) => s + q.peso, 0);
    return opciones.find(q => (x -= q.peso) <= 0) || opciones[opciones.length - 1];
  };

  for (let intento = 0; intento < 60; intento++) {
    const cantidad = Math.max(1, Math.round((R - lado * 0.6) / (lado * 1.25)) - (intento % 5 > 2 ? 1 : 0));
    const r0 = Math.max(lado * (0.5 + 0.5 * r()), n * lim.ancho / 5.6);
    if (r0 > R * 0.6) return null;
    const pesos = Array.from({ length: cantidad }, () => 0.7 + 0.7 * r());
    const total = pesos.reduce((s, x) => s + x, 0);
    const c = punto(0, 0);
    const piezas = [{ p: [[c[0] - r0, c[1]], [c[0], c[1] - r0], [c[0] + r0, c[1]], [c[0], c[1] + r0]], s: Array(4).fill(flecha(r0, Math.PI / 2)), tipo: 0, giro: 0 }];
    if (falta(medir(piezas[0]), lim) > 0) continue;
    let radio = r0, previo = '', bien = true;
    for (let k = 0; k < cantidad && bien; k++) {
      const r2 = k === cantidad - 1 ? R : radio + (R - r0) * pesos[k] / total;
      const anillo = elegirAnillo(radio, r2, previo);
      if (!anillo) { bien = false; break; }
      for (let i = 0; i < anillo.m; i++) for (const q of anillo.hacer(i)) {
        piezas.push(Object.assign(q, { tipo: 1 + k * 4 + q.tipo, giro: anillo.m > n ? i % 2 : 0 }));
      }
      previo = anillo.nombre; radio = r2;
    }
    if (bien) return piezas;
  }
  return null;
}

// ---------- entrada ----------
const FAMILIAS = {
  penrose: { nombre: 'Penrose', simetrias: [10, 8, 12] },
  estrellas: { nombre: 'Estrellas árabes', simetrias: [8, 6, 12] },
  roseton: { nombre: 'Rosetón', simetrias: [6, 8, 10, 12, 16] },
};

// o: {familia, ancho, alto, pieza (cm), simetria, semilla, centrado, punta, limites}
// Devuelve un diseño en el que todas las piezas se pueden cortar, o null. Si con el
// tamaño pedido no hay ninguno, agranda las piezas de a poco y lo dice en `pieza`.
function generar(opciones) {
  const lim = Object.assign({}, LIMITES, opciones.limites);
  const o = Object.assign({ centrado: true, punta: 55 }, opciones);
  o.W = o.ancho * 10;
  o.H = o.familia === 'roseton' ? o.W : o.alto * 10;
  // Tope de trabajo contado en pasos y no en segundos, para que el resultado no
  // dependa de la velocidad de la máquina.
  const gasto = { quedan: 250000 };
  const pedido = o.pieza * 10, tope = Math.min(o.W, o.H) * 0.75;
  const tamanos = [pedido];
  for (let l = pedido * 1.07; l < tope; l *= 1.07) tamanos.push(l);
  for (let l = pedido / 1.07; l > pedido / 2; l /= 1.07) tamanos.push(l);
  for (const lado of tamanos) {
    const piezas = armar(o, lado, lim, gasto);
    if (!piezas) {
      if (gasto.quedan <= 0) return null;
      continue;
    }
    return { piezas: numerar(piezas), W: o.W, H: o.H, redondo: o.familia === 'roseton', pieza: lado / 10, limites: lim };
  }
  return null;
}

// Último control: las áreas suman exactamente el panel, así que no falta ningún rincón.
function llena(piezas, total) {
  const suma = piezas.reduce((s, q) => s + areaPoligono(q.p), 0);
  return Math.abs(suma - total) < 1;
}

function armar(o, lado, lim, gasto) {
  if (o.familia === 'roseton') return roseton(o, lado, azar(o.semilla), lim);
  const hacer = o.familia === 'penrose' ? penrose : estrellas;
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    const malla = crearMalla(hacer(o, lado, azar(o.semilla), vuelta), o.W, o.H);
    const piezas = reparar(malla, lim, lado, gasto);
    if (piezas && llena(piezas, o.W * o.H)) return piezas;
  }
  return null;
}

function numerar(piezas) {
  for (const q of piezas) {
    const b = contorno(q);
    const a = areaPoligono(b);
    let x = 0, y = 0;
    for (let i = 0; i < b.length; i++) {
      const c = b[(i + 1) % b.length], k = b[i][0] * c[1] - c[0] * b[i][1];
      x += (b[i][0] + c[0]) * k; y += (b[i][1] + c[1]) * k;
    }
    q.centro = [x / (6 * a), y / (6 * a)];
    q.medidas = medir(q);
  }
  const fila = 25;
  piezas.sort((a, b) => Math.floor(a.centro[1] / fila) - Math.floor(b.centro[1] / fila) || a.centro[0] - b.centro[0]);
  piezas.forEach((q, i) => { q.numero = i + 1; });
  return piezas;
}

// ---------- SVG ----------
const num = x => String(Math.round(x * 1000) / 1000);

function trazo(pieza) {
  const p = pieza.p;
  let d = 'M' + num(p[0][0]) + ',' + num(p[0][1]);
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], f = pieza.s ? pieza.s[i] : 0;
    if (f) {
      const R = num(radioDeArco(Math.hypot(b[0] - a[0], b[1] - a[1]), f));
      d += ' A' + R + ',' + R + ' 0 0 ' + (f > 0 ? 1 : 0) + ' ' + num(b[0]) + ',' + num(b[1]);
    } else if (i < p.length - 1) {
      d += ' L' + num(b[0]) + ',' + num(b[1]);
    }
  }
  return d + ' Z';
}

function svg(diseno, colorDe, conColor) {
  const margen = 5, W = diseno.W + 2 * margen, H = diseno.H + 2 * margen;
  const formas = diseno.piezas.map(q =>
    `    <path id="pieza-${q.numero}" inkscape:label="Pieza ${q.numero}" d="${trazo(q)}" style="fill:${conColor ? colorDe(q) : 'none'};fill-opacity:${conColor ? 0.45 : 1};stroke:#000000;stroke-width:0.25;stroke-linejoin:round"/>`);
  const numeros = diseno.piezas.map(q => {
    const cuerpo = Math.min(6, q.medidas.ancho * 0.42);
    return `    <text x="${num(q.centro[0])}" y="${num(q.centro[1] + cuerpo * 0.35)}" style="font-size:${num(cuerpo)}px;font-family:sans-serif;text-anchor:middle;fill:#000000">${q.numero}</text>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${num(W)}mm" height="${num(H)}mm" viewBox="${-margen} ${-margen} ${num(W)} ${num(H)}">
  <g inkscape:groupmode="layer" id="capa-piezas" inkscape:label="Piezas">
${formas.join('\n')}
  </g>
  <g inkscape:groupmode="layer" id="capa-numeros" inkscape:label="Números">
${numeros.join('\n')}
  </g>
</svg>
`;
}

const api = { LIMITES, FAMILIAS, azar, generar, medir, falta, contorno, areaPoligono, trazo, svg };
if (typeof module !== 'undefined') module.exports = api;
else root.Vitral = api;
})(typeof self !== 'undefined' ? self : this);
