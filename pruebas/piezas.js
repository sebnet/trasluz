// Lectura de SVG, piezas y espacio para el estaño: node pruebas/piezas.js (necesita Playwright)
const { chromium } = require('playwright');
const path = require('path');
global.window = {}; require('../muestras.js');
const muestra = n => window.MUESTRAS.find(m => m.nombre === n).patron.svg;
const S = c => `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><g fill="none" stroke="#000">${c}</g></svg>`;
// [nombre, svg, piezas, abiertas, área total en mm2 (o null)]
const CASOS = [
  ['atardecer', muestra('Atardecer en la montaña'), 28, 0, null],
  ['loto', muestra('Flor de loto'), 28, 0, null],
  ['zorro', muestra('Zorro'), 23, 0, null],
  ['cuadrado con diagonal', S('<rect x="10" y="10" width="80" height="80"/><path d="M10 10L90 90"/>'), 2, 0, 6400],
  ['línea a 1 mm del borde', S('<rect x="10" y="10" width="80" height="80"/><path d="M50 11V89"/>'), 2, 0, 6400],
  ['línea que se pasa 1 mm', S('<rect x="10" y="10" width="80" height="80"/><path d="M50 9V91"/>'), 2, 0, 6400],
  ['línea que no llega', S('<rect x="10" y="10" width="80" height="80"/><path d="M50 10V60"/>'), 1, 1, 6400],
  ['círculo suelto adentro', S('<rect x="10" y="10" width="80" height="80"/><circle cx="50" cy="50" r="20"/>'), 2, 0, 6400],
  ['dos dibujos separados', S('<rect x="0" y="0" width="30" height="30"/><rect x="50" y="50" width="30" height="30"/>'), 2, 0, 1800],
  ['piezas ya cerradas, borde repetido', S('<path d="M10 10H50V90H10Z"/><path d="M50 10H90V50H50Z"/><path d="M50 50H90V90H50Z"/>'), 3, 0, 6400],
  ['transformaciones y clase', '<svg xmlns="http://www.w3.org/2000/svg" width="10cm" height="10cm" viewBox="0 0 50 50"><style>.a{fill:none;stroke:#000}</style><g transform="translate(5 5) scale(2)"><path class="a" d="M0 0h20v20H0zM10 0v20"/></g></svg>', 2, 0, 6400],
  ['solo contornos pintados', '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fff"/><path d="M10 10H50V90H10Z" fill="red"/><path d="M50 10H90V90H50Z" fill="blue"/></svg>', 2, 0, 6400],
  ['arcos con banderas pegadas', S('<path d="M30 50a20 20 0 1140 0a20 20 0 11-40 0z"/>'), 1, 0, Math.PI * 400],
];
(async () => {
  const nav = await chromium.launch(), pag = await nav.newPage();
  await pag.setContent('<body>'); await pag.addScriptTag({ path: path.join(__dirname, '../trazos.js') });
  let malos = 0;
  for (const [nombre, svg, piezas, abiertas, area] of CASOS) {
    const r = await pag.evaluate(async svg => {
      const hacer = t => Trazos.encontrar(Trazos.leerSvg(t).trazos, 1.5);
      const d = hacer(svg), salida = Trazos.svg(d, {}), otra = Trazos.svg(hacer(svg), {});
      const vuelta = hacer(salida);
      // Control aparte: se pinta el dibujo original, se rellena desde afuera y se mira
      // que cada punto de adentro esté en una sola pieza.
      const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
      const w = 1400, h = Math.round(w * img.height / img.width), c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
      const px = x.getImageData(0, 0, w, h).data, libre = i => px[i * 4] > 200 && px[i * 4 + 1] > 200 && px[i * 4 + 2] > 200;
      const fuera = new Uint8Array(w * h), pila = [0, w - 1, w * h - 1, w * (h - 1)].filter(libre); pila.forEach(i => { fuera[i] = 1; });
      while (pila.length) { const i = pila.pop(), a = i % w; for (const j of [a ? i - 1 : -1, a < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !fuera[j] && libre(j)) { fuera[j] = 1; pila.push(j); } }
      const mm = +/width="([\d.]+)/.exec(svg)[1] * (/width="[\d.]+cm/.test(svg) ? 10 : 1) / w;
      let huecos = 0, encimadas = 0, vistos = 0;
      for (let b = 2; b < h; b += 5) for (let a = 2; a < w; a += 5) {
        const i = b * w + a; if (!libre(i)) continue;
        const n = d.piezas.filter(p => Trazos.enPieza(p, [(a + 0.5) * mm, (b + 0.5) * mm])).length;
        vistos++; if (!fuera[i] && n === 0) huecos++; if (n > 1 || (fuera[i] && n)) encimadas++;
      }
      return { n: d.piezas.length, ab: d.abiertas.length, suma: d.piezas.reduce((s, p) => s + p.area, 0), total: d.total, igual: salida === otra, vuelta: vuelta.piezas.length, suma2: vuelta.total, huecos, encimadas, vistos };
    }, svg);
    const bien = r.n === piezas && r.ab === abiertas && Math.abs(r.suma - r.total) < 0.01 && (area === null || Math.abs(r.total - area) < 1) && r.igual && r.vuelta === r.n && Math.abs(r.suma2 - r.total) < 1 && (nombre === 'solo contornos pintados' || (!r.huecos && !r.encimadas));
    if (!bien) malos++;
    console.log(bien ? 'bien ' : 'MAL  ', nombre, bien ? `(${r.n} piezas, ${r.vistos} puntos)` : JSON.stringify(r));
  }
  // El espacio: cada punto del corte queda adentro y a la distancia pedida del borde.
  await pag.addScriptTag({ path: path.join(__dirname, '../geometria.js') });
  const espacios = await pag.evaluate(svgs => {
    const dibujos = [...svgs.map(t => Trazos.encontrar(Trazos.leerSvg(t).trazos, 1.5)), ...[['penrose', 12], ['estrellas', 8], ['roseton', 12]].map(([familia, simetria]) => Trazos.desdeDiseno(Vitral.generar({ familia, simetria, semilla: 2, ancho: 30, alto: 30, pieza: 3 })))];
    const res = [];
    for (const [i, d] of dibujos.entries()) for (const e of [0.5, 1, 3]) {
      let min = Infinity, afuera = 0, partidas = 0;
      for (const p of d.piezas) {
        const q = Trazos.corte(p, e), bordes = p.anillos.map(a => ({ p: [...a, a[0]], n: a.length }));
        if (q.partes !== 1) partidas++;
        for (const x of q.lista.flat()) { min = Math.min(min, ...bordes.map(b => Trazos.cercano(b, x).d)); if (!Trazos.enPieza(p, x)) afuera++; }
      }
      res.push({ i, e, min, afuera, partidas });
    }
    return res;
  }, CASOS.filter(c => c[2] >= 23 || c[0].startsWith('círculo')).map(c => c[1]));
  for (const r of espacios) if (r.afuera || r.partidas || r.min < r.e / 2 - 0.02) { malos++; console.log('MAL   espacio', JSON.stringify(r)); }
  console.log(`espacio para el estaño: ${espacios.length} combinaciones`);
  // Uniones: un cuadrado de 80 mm partido al medio son 4 lados y una división. En el
  // generador, rehacer los bordes leyendo la plantilla tiene que dar lo mismo.
  const [mitades, a, b] = await pag.evaluate(t => {
    const leer = x => Trazos.encontrar(Trazos.leerSvg(x).trazos, 1.5), g = Trazos.desdeDiseno(Vitral.generar({ familia: 'penrose', simetria: 10, semilla: 2, ancho: 30, alto: 30, pieza: 4 }));
    return [Trazos.uniones(leer(t)), Trazos.uniones(g), Trazos.uniones(leer(Trazos.svg(g, {})))];
  }, CASOS.find(c => c[0] === 'línea a 1 mm del borde')[1]);
  if (Math.abs(mitades - 0.4) > 0.001 || Math.abs(a - b) > 0.01) { malos++; console.log('MAL   uniones', mitades, a, b); }
  // Sin espacio, el corte es la pieza entera y las superficies suman todo el dibujo.
  const sueltas = await pag.evaluate(svgs => svgs.map(t => { const d = Trazos.encontrar(Trazos.leerSvg(t).trazos, 1.5); return Math.abs(d.piezas.reduce((s, p) => s + Trazos.corte(p, 0).area, 0) - d.total); }), CASOS.map(c => c[1]));
  if (sueltas.some(x => x > 0.01)) { malos++; console.log('MAL   sin espacio', sueltas); }
  // Las muestras dibujadas se pueden cortar con los límites de entrada.
  for (const c of CASOS.slice(0, 3)) {
    const n = await pag.evaluate(t => Trazos.encontrar(Trazos.leerSvg(t).trazos, 1.5).piezas.filter(p => { const m = Vitral.medir({ p: p.anillos[0] }); return m.roto || Vitral.falta(m, Object.assign({}, Vitral.LIMITES, { hundido: 13.5, angulo: 29.5 })) > 0; }).length, c[1]);
    if (n) { malos++; console.log('MAL   ', c[0], n, 'piezas difíciles'); }
  }
  await nav.close();
  console.log(malos ? 'FALLÓ ' + malos : 'TODO BIEN'); process.exit(malos ? 1 : 0);
})();
