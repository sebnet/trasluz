// PDF para imprimir a tamaño real, repartido en hojas. Sin librerías: el PDF se escribe a mano,
// todo en vectores y en ASCII, así se puede guardar como texto.
(function (root) {
'use strict';
const T = root.Trazos;

// Medidas en mm, con la hoja parada.
const PAPELES = {
  a4: { nombre: 'A4', ancho: 210, alto: 297 },
  a3: { nombre: 'A3', ancho: 297, alto: 420 },
  carta: { nombre: 'Carta', ancho: 215.9, alto: 279.4 },
};
const MARGEN = 10;  // casi ninguna impresora de casa llega al borde
const SOLAPA = 10;  // lo que se repite entre dos hojas vecinas, para pegar una sobre la otra
const PIE = 19;     // lugar para la regla y los datos de la hoja
const AIRE = 0.5;   // para que la línea de afuera no quede cortada al medio
const PUNTOS = 72 / 25.4;

const num = x => String(Math.round(x * 1000) / 1000);

// ---------- el archivo PDF ----------
const RAROS = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
// Las letras fuera de ASCII van en octal, con los códigos de WinAnsi.
function cadena(t) {
  let r = '';
  for (const c of String(t).normalize('NFC')) {
    const n = RAROS[c] || c.codePointAt(0);
    if ('()\\'.includes(c)) r += '\\' + c;
    else if (n >= 32 && n < 127) r += c;
    else if (RAROS[c] || (n >= 160 && n < 256)) r += '\\' + n.toString(8);
    else r += '?';
  }
  return '(' + r + ')';
}

// Una página se dibuja en mm, desde arriba a la izquierda, como la pantalla.
function pagina(ancho, alto) {
  const l = [`${(PUNTOS).toFixed(8)} 0 0 ${(-PUNTOS).toFixed(8)} 0 ${(alto * PUNTOS).toFixed(5)} cm`, '1 j 1 J'];
  const rgb = c => c.map(num).join(' ');
  return {
    ancho, alto, lineas: l,
    nota(t) { l.push('% ' + t); },
    guardar() { l.push('q'); },
    volver() { l.push('Q'); },
    correr(x, y) { l.push(`1 0 0 1 ${num(x)} ${num(y)} cm`); },
    recortar(x, y, w, h) { l.push(`${num(x)} ${num(y)} ${num(w)} ${num(h)} re W n`); },
    // d: camino como el de un SVG, solo con M, L, C y Z.
    camino(d, o) {
      const pasos = [];
      for (const [, letra, resto] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
        const n = (resto.match(/-?[\d.]+/g) || []).join(' ');
        pasos.push(letra === 'Z' ? 'h' : n + ' ' + letra.toLowerCase());
      }
      if (o.relleno) l.push(rgb(o.relleno) + ' rg');
      if (o.linea) l.push(rgb(o.linea) + ' RG', num(o.grosor) + ' w', `[${(o.trazos || []).join(' ')}] 0 d`);
      l.push(pasos.join(' ') + ' ' + (o.relleno && o.linea ? 'B*' : o.relleno ? 'f*' : 'S'));
    },
    texto(x, y, cuerpo, t, o = {}) {
      l.push(`BT /${o.negrita ? 'F2' : 'F1'} ${num(cuerpo)} Tf ${rgb(o.color || [0, 0, 0])} rg 1 0 0 -1 ${num(x)} ${num(y)} Tm ${cadena(t)} Tj ET`);
    },
    // Todas las cifras de Helvetica miden lo mismo: 0,556 del cuerpo.
    numero(x, y, cuerpo, n) { this.texto(x - String(n).length * 0.278 * cuerpo, y + 0.358 * cuerpo, cuerpo, n); },
  };
}

function armarPdf(paginas, titulo) {
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>',
    `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${6 + 2 * i} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title ${cadena(titulo)} /Creator (Trasluz) >>`,
  ];
  paginas.forEach((p, i) => {
    const cuerpo = p.lineas.join('\n');
    objetos.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(p.ancho * PUNTOS)} ${num(p.alto * PUNTOS)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + 2 * i} 0 R >>`,
      `<< /Length ${cuerpo.length} >>\nstream\n${cuerpo}\nendstream`);
  });
  let salida = '%PDF-1.4\n';
  const lugares = objetos.map((o, i) => { const lugar = salida.length; salida += `${i + 1} 0 obj\n${o}\nendobj\n`; return lugar; });
  const tabla = salida.length;
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${lugares.map(x => String(x).padStart(10, '0') + ' 00000 n \n').join('')}`;
  return salida + `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${tabla}\n%%EOF\n`;
}

// ---------- repartir el dibujo en hojas ----------
function cajaDe(pieza) {
  const p = pieza.anillos[0], xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function repartirEn(dibujo, ancho, alto) {
  const util = [ancho - 2 * MARGEN, alto - 2 * MARGEN - PIE], paso = util.map(u => u - SOLAPA);
  const { x, y, w, h } = dibujo.caja, medida = [w + 2 * AIRE, h + 2 * AIRE];
  const [cols, filas] = medida.map((m, i) => Math.max(1, Math.ceil((m - SOLAPA) / paso[i] - 1e-9)));
  // El sobrante queda parejo de los dos lados.
  const x0 = x + w / 2 - (cols * paso[0] + SOLAPA) / 2, y0 = y + h / 2 - (filas * paso[1] + SOLAPA) / 2;
  const cajas = dibujo.piezas.map(cajaDe), hojas = [];
  for (let fila = 0; fila < filas; fila++) for (let col = 0; col < cols; col++) {
    const hx = x0 + col * paso[0], hy = y0 + fila * paso[1];
    const piezas = dibujo.piezas.filter((_, i) => {
      const [a, b, c, e] = cajas[i];
      return a - AIRE < hx + util[0] && c + AIRE > hx && b - AIRE < hy + util[1] && e + AIRE > hy;
    });
    // Una hoja donde no cae ninguna pieza no se imprime.
    if (piezas.length) hojas.push({ numero: hojas.length + 1, fila, col, x: hx, y: hy, piezas });
  }
  return { ancho, alto, util, paso, cols, filas, x0, y0, hojas };
}
// La hoja va parada o acostada, como entren menos.
function repartir(dibujo, papel) {
  const p = PAPELES[papel], parada = repartirEn(dibujo, p.ancho, p.alto), acostada = repartirEn(dibujo, p.alto, p.ancho);
  return Object.assign(acostada.hojas.length < parada.hojas.length ? acostada : parada, { papel: p });
}

// ---------- lo que tienen todas las hojas ----------
const GRIS = [0.35, 0.35, 0.35];

function regla(g, x, y) {
  let d = `M${num(x)} ${num(y)} L${num(x + 100)} ${num(y)}`;
  for (let mm = 0; mm <= 100; mm++) d += ` M${num(x + mm)} ${num(y)} L${num(x + mm)} ${num(y + (mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2.2 : 1.4))}`;
  g.nota('regla');
  g.camino(d, { linea: [0, 0, 0], grosor: 0.15 });
  for (let cm = 0; cm <= 10; cm++) g.numero(x + cm * 10, y + 4.6, 2.3, cm);
}

const nombreMarca = n => (n >= 26 ? nombreMarca(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26);

// Uniones con las hojas vecinas. En la hoja de abajo, una línea fina marca hasta dónde llega la otra;
// la de arriba se corta por la línea de trazos. Los rombos son los mismos en las dos.
function uniones(g, reparto, hoja) {
  const { paso, util, cols, filas } = reparto, hay = (col, fila) => reparto.hojas.some(q => q.col === col && q.fila === fila);
  const lados = [
    { de: 'x', en: 0, vecina: [hoja.col - 1, hoja.fila], borde: [hoja.col - 1, hoja.fila] },
    { de: 'x', en: paso[0], vecina: [hoja.col + 1, hoja.fila], borde: [hoja.col, hoja.fila] },
    { de: 'y', en: 0, vecina: [hoja.col, hoja.fila - 1], borde: [hoja.col, hoja.fila - 1] },
    { de: 'y', en: paso[1], vecina: [hoja.col, hoja.fila + 1], borde: [hoja.col, hoja.fila] },
  ];
  let corta = false;
  for (const { de, en, vecina, borde } of lados) {
    if (!hay(...vecina)) continue;
    const vertical = de === 'x', largo = util[vertical ? 1 : 0], avance = paso[vertical ? 1 : 0];
    const P = (a, b) => vertical ? `${num(MARGEN + a)} ${num(MARGEN + b)}` : `${num(MARGEN + b)} ${num(MARGEN + a)}`;
    const cortar = en === 0; corta = corta || cortar;
    g.camino(`M${P(en, 0)} L${P(en, largo)}`, { linea: GRIS, grosor: cortar ? 0.25 : 0.1, trazos: cortar ? [3, 2] : [] });
    const base = vertical ? (borde[1] * (cols - 1) + borde[0]) * 2 : (filas * (cols - 1) + borde[1] * cols + borde[0]) * 2;
    [0.2, 0.8].forEach((donde, i) => {
      const b = avance * donde, letra = nombreMarca(base + i);
      g.nota('marca ' + letra);
      g.camino(`M${P(en - 3, b)} L${P(en, b - 3)} L${P(en + 3, b)} L${P(en, b + 3)} Z M${P(en - 3, b)} L${P(en + 3, b)}`, { linea: GRIS, grosor: 0.2 });
      const [tx, ty] = P(en + 5.5, b).split(' ').map(Number);
      g.texto(tx - 0.8, ty + 0.9, 2.5, letra, { color: GRIS });
    });
  }
  return corta;
}

function pie(g, reparto, hoja, { titulo, nombre, corta }) {
  const y = g.alto - MARGEN - PIE, total = reparto.hojas.length, derecha = MARGEN + 110;
  g.texto(MARGEN, y + 4, 2.8, 'Imprimí al 100 %, sin ajustar a la página. Esta regla mide 10 cm.', { negrita: true });
  regla(g, MARGEN + 1, y + 6);
  if (total > 1) g.texto(MARGEN, y + 17, 2.6, corta
    ? 'Para unir: recortá esta hoja por la línea de trazos y pegala sobre la vecina, con los rombos encima de los rombos.'
    : 'Para unir: no recortes esta hoja. La vecina se pega encima, hasta la línea fina, con los rombos encima de los rombos.', { color: GRIS });
  g.texto(derecha, y + 4, 2.8, nombre.length > 36 ? nombre.slice(0, 35) + '…' : nombre, { negrita: true });
  g.texto(derecha, y + 8, 2.8, titulo);
  g.texto(derecha, y + 12, 2.8, `Hoja ${hoja.numero} de ${total}, ${reparto.papel.nombre}`);
  if (total === 1) return;
  // Mapa: dónde va esta hoja.
  const k = Math.min(16 / (reparto.cols * g.ancho), 12 / (reparto.filas * g.alto)), w = g.ancho * k, h = g.alto * k;
  const x0 = g.ancho - MARGEN - reparto.cols * w;
  for (const q of reparto.hojas) {
    const x = x0 + q.col * w, yy = y + 1.5 + q.fila * h;
    g.camino(`M${num(x)} ${num(yy)} L${num(x + w)} ${num(yy)} L${num(x + w)} ${num(yy + h)} L${num(x)} ${num(yy + h)} Z`, { linea: GRIS, grosor: 0.15, relleno: q === hoja ? [0.45, 0.45, 0.45] : [1, 1, 1] });
  }
}

// Reparte el dibujo y arma el PDF. pintar(g, pieza) dibuja una pieza en las medidas del dibujo:
// cada tipo de plantilla pone el suyo.
function enHojas(dibujo, o, titulo, pintar) {
  const reparto = repartir(dibujo, o.papel);
  const paginas = reparto.hojas.map(hoja => {
    const g = pagina(reparto.ancho, reparto.alto);
    g.guardar();
    g.recortar(MARGEN, MARGEN, reparto.util[0], reparto.util[1]);
    g.correr(MARGEN - hoja.x, MARGEN - hoja.y);
    for (const p of hoja.piezas) { g.nota('pieza ' + p.numero); pintar(g, p); }
    g.volver();
    const corta = uniones(g, reparto, hoja);
    pie(g, reparto, hoja, { titulo, nombre: o.nombre || 'Vitral', corta });
    return g;
  });
  return { reparto, paginas };
}

// El color del vidrio, aclarado como en la pantalla para que se lean los números.
const claro = hex => [1, 3, 5].map(i => 1 - 0.45 * (1 - parseInt(hex.slice(i, i + 2), 16) / 255));

// Plantilla de corte, para papel autoadhesivo.
// o: {papel, nombre, espacio, conColor, colorDe(pieza), giroDe(pieza) -> grados o null}
function plantillaDeCorte(dibujo, o) {
  const { paginas } = enHojas(dibujo, o, 'Plantilla de corte', (g, p) => {
    const d = o.espacio ? T.corte(p, o.espacio).d : T.camino(p.curvas), giro = o.giroDe ? o.giroDe(p) : null;
    g.camino(d, { linea: [0, 0, 0], grosor: 0.2, relleno: o.conColor ? claro(o.colorDe(p)) : null });
    if (giro !== null) g.camino(T.flecha(p, giro), { linea: [0, 0, 0], grosor: 0.25 });
    g.numero(p.centro[0], p.centro[1], T.cuerpo(p), p.numero);
  });
  return armarPdf(paginas, `${o.nombre || 'Vitral'}: plantilla de corte`);
}

root.Hojas = { PAPELES, repartir, plantillaDeCorte };
})(typeof self !== 'undefined' ? self : this);
