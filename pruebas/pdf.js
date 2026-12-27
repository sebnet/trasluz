// Los PDF para cortar y para armar, medidos en el archivo: node pruebas/pdf.js (necesita Playwright)
const { chromium } = require('playwright');
const path = require('path');
const MM = 25.4 / 72;
let malos = 0, vistos = 0;
const ver = (nombre, bien, dato) => { vistos++; if (!bien) { malos++; console.log('MAL  ', nombre, dato ?? ''); } };

// Lee las páginas del PDF y pasa cada camino a mm del papel.
function leer(pdf) {
  const lugares = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].map(m => +m[1]);
  const enOrden = lugares.every((l, i) => pdf.startsWith(`${i + 1} 0 obj\n`, l)) && pdf.startsWith('xref', +/startxref\n(\d+)/.exec(pdf)[1]);
  const largos = [...pdf.matchAll(/\/Length (\d+) >>\nstream\n/g)].every(m => pdf.startsWith('\nendstream', m.index + m[0].length + +m[1]));
  const medidas = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map(m => [m[1] * MM, m[2] * MM]);
  const hojas = [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(([, cuerpo], i) => {
    let m = [1, 0, 0, 1, 0, 0], nota = ''; const pila = [], partes = {};
    for (const linea of cuerpo.split('\n')) {
      const n = (linea.match(/-?[\d.]+/g) || []).map(Number);
      if (linea[0] === '%') nota = linea.slice(2);
      else if (linea === 'q') pila.push(m); else if (linea === 'Q') m = pila.pop();
      else if (/ cm$/.test(linea)) { const [a, b, c, d, e, f] = n, [A, B, C, D, E, F] = m; m = [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F]; }
      else if (/ m .*(S|f\*|B\*)$/.test(linea) && nota) {
        const p = []; for (let k = 0; k < n.length; k += 2) p.push([(n[k] * m[0] + n[k + 1] * m[2] + m[4]) * MM, medidas[i][1] - (n[k] * m[1] + n[k + 1] * m[3] + m[5]) * MM]);
        partes[nota] = p; nota = '';
      }
    }
    return partes;
  });
  return { bien: enOrden && largos, medidas, hojas };
}

(async () => {
  const nav = await chromium.launch(), pag = await nav.newPage();
  pag.on('pageerror', e => ver('sin errores', false, e.message));
  await pag.setContent('<body>');
  for (const f of ['geometria', 'trazos', 'pdf', 'vidrio', 'muestras']) await pag.addScriptTag({ path: path.join(__dirname, `../${f}.js`) });
  const casos = await pag.evaluate(() => {
    const res = [];
    for (const m of window.MUESTRAS) {
      const chico = m.patron.tipo === 'gen' ? Trazos.desdeDiseno(Vitral.generar(m.patron.op)) : Trazos.encontrar(Trazos.leerSvg(m.patron.svg).trazos, 1.5);
      for (const f of [1, 2.3]) {
        const d = f === 1 ? chico : Trazos.escalar(chico, f);
        for (const papel of Object.keys(Hojas.PAPELES)) for (const espacio of [0, 1]) {
          const r = Hojas.repartir(d, papel);
          const sueltos = d.piezas.flatMap(p => p.anillos[0]).filter(q => !r.hojas.some(h => q[0] >= h.x && q[0] <= h.x + r.util[0] && q[1] >= h.y && q[1] <= h.y + r.util[1])).length;
          res.push({
            nombre: `${m.nombre} ×${f} ${papel} espacio ${espacio}`, papel: r.papel, sueltos, hojas: r.hojas.map(h => [h.x, h.y]),
            piezas: d.piezas.map(p => (espacio ? Trazos.corte(p, espacio).d : Trazos.camino(p.curvas)).match(/-?[\d.]+/g).map(Number)),
            limpias: d.piezas.map(p => Trazos.camino(p.curvas).match(/-?[\d.]+/g).map(Number)),
            armado: Hojas.armadoYResumen(d, { papel, espacio, nombre: 'Ñandú', conColor: false, colorDe: () => '#336699', resumen: { medidas: '', vidrios: [{ color: '#336699', color2: '#ffffff', nombre: 'Veteado 1', piezas: d.piezas.map(p => p.numero), cantidad: '9 cm²', planchas: '1', costo: '$ 1' }], blancas: [], materiales: [], total: '', notas: [] } }),
            pdf: Hojas.plantillaDeCorte(d, { papel, espacio, nombre: 'Ñandú (1) \\ 日', conColor: true, colorDe: () => '#336699', giroDe: p => p.numero % 2 ? 30 : null }),
          });
        }
      }
    }
    return res;
  });
  let varias = 0;
  for (const c of casos.flatMap(q => [q, Object.assign({}, q, { nombre: q.nombre + ', armado', pdf: q.armado, piezas: q.limpias, resumen: true })])) {
    const { bien, medidas, hojas: todas } = leer(c.pdf);
    // Las hojas del resumen van primero y no tienen regla.
    const hojas = todas.filter(h => h.regla);
    ver(c.nombre + ': cantidad de hojas', hojas.length === c.hojas.length && (c.resumen ? todas.length > hojas.length && !todas[0].regla : todas.length === hojas.length), [todas.length, hojas.length]);
    ver(c.nombre + ': archivo', bien && /^[\x00-\x7f]*$/.test(c.pdf));
    ver(c.nombre + ': papel', medidas.every(m => Math.abs(Math.min(...m) - c.papel.ancho) < 0.01 && Math.abs(Math.max(...m) - c.papel.alto) < 0.01), medidas[0]);
    ver(c.nombre + ': regla de 10 cm', hojas.every(h => { const xs = h.regla.map(q => q[0]); return Math.abs(Math.max(...xs) - Math.min(...xs) - 100) < 0.001; }));
    ver(c.nombre + ': todo entra en alguna hoja', c.sueltos === 0, c.sueltos);
    // Cada pieza, en su tamaño y en el lugar que le toca, en todas las hojas donde aparece.
    const vistas = new Set(); let corrida = 0;
    hojas.forEach((h, i) => { for (const [nota, p] of Object.entries(h)) if (nota.startsWith('pieza ')) {
      const n = +nota.slice(6), o = c.piezas[n - 1]; vistas.add(n);
      p.forEach((q, k) => { corrida = Math.max(corrida, Math.abs(q[0] - 10 + c.hojas[i][0] - o[2 * k]), Math.abs(q[1] - 10 + c.hojas[i][1] - o[2 * k + 1])); });
    } });
    ver(c.nombre + ': piezas en tamaño real', vistas.size === c.piezas.length && corrida < 0.005, [vistas.size, corrida]);
    // Al poner rombo sobre rombo, las piezas de las dos hojas coinciden.
    const veces = {}; let mal = 0;
    hojas.forEach((h, i) => { for (const nota of Object.keys(h)) if (nota.startsWith('marca ')) (veces[nota] ??= []).push(i); });
    for (const [nota, l] of Object.entries(veces)) {
      if (l.length !== 2) { mal = 99; continue; }
      const [a, b] = l.map(i => hojas[i]), dx = a[nota][0][0] - b[nota][0][0], dy = a[nota][0][1] - b[nota][0][1];
      for (const k of Object.keys(a)) if (k.startsWith('pieza ') && b[k]) a[k].forEach((q, j) => { mal = Math.max(mal, Math.abs(q[0] - b[k][j][0] - dx), Math.abs(q[1] - b[k][j][1] - dy)); });
    }
    ver(c.nombre + ': las hojas coinciden en los rombos', mal < 0.005 && (hojas.length === 1 || Object.keys(veces).length > 0), mal);
    if (hojas.length > 1) varias++;
  }
  console.log(`${casos.length * 2} PDF, ${varias} de varias hojas, ${vistos} controles`);
  console.log(malos ? 'FALLÓ ' + malos : 'TODO BIEN');
  await nav.close(); process.exit(malos ? 1 : 0);
})();
