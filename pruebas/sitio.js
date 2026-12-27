// La página entera, como la usa una persona: node pruebas/sitio.js (necesita Playwright)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const servidor = http.createServer((q, r) => {
  const f = path.join(raiz, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0]));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f));
});
let malos = 0;
const ver = (nombre, bien, dato) => { if (!bien) malos++; console.log(bien ? 'bien ' : 'MAL  ', nombre, bien ? '' : dato ?? ''); };
(async () => {
  await new Promise(r => servidor.listen(0, r));
  const url = `http://localhost:${servidor.address().port}/`;
  const nav = await chromium.launch(), ctx = await nav.newContext({ viewport: { width: 1280, height: 820 }, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  const p = await ctx.newPage(), errores = [];
  p.on('pageerror', e => errores.push(e.message));
  await p.goto(url); await p.waitForSelector('#muestras button');
  const estado = () => p.evaluate(() => JSON.parse(localStorage.getItem('trasluz-1')));
  const bajar = async b => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(b)]); return { nombre: d.suggestedFilename(), texto: fs.readFileSync(await d.path(), 'utf8') }; };
  const solapa = q => p.click(`#solapas [data-v=${q}]`);

  for (let i = 0; i < 6; i++) { await p.click(`#muestras [data-v="${i}"]`); const e = await estado(); ver('muestra ' + e.nombre, e.piezas.length > 20, e.piezas.length); }
  await p.click('#muestras [data-v="3"]');

  // Cambiar una pieza cambia solo esa.
  const vidriosDe = e => e.piezas.map(i => { const { color, color2, tipo } = e.vidrios[i]; return [color, tipo, tipo === 'veteado' ? color2 : ''].join(); });
  const cambiadas = (a, b) => { const x = vidriosDe(a), y = vidriosDe(b); return x.flatMap((q, i) => q === y[i] ? [] : [i + 1]); };
  const c = await p.locator('#lienzo').boundingBox(), medio = [c.x + c.width / 2, c.y + c.height * 0.45];
  let antes = await estado();
  await p.mouse.click(...medio);
  const pieza = +(await p.innerText('#editar-n')).replace('Pieza ', '');
  ver('tocar desde Dibujo elige y no pinta', pieza > 0 && await p.isVisible('#p-vidrios') && !cambiadas(antes, await estado()).length);
  await p.click('#tipos [data-v=relieve]'); ver('el tipo cambia solo esa pieza', cambiadas(antes, await estado()).join() === String(pieza), cambiadas(antes, await estado()));
  await p.evaluate(() => { const e = document.getElementById('color'); for (const q of ['#123456', '#123457']) { e.value = q; e.dispatchEvent(new Event('input', { bubbles: true })); } e.dispatchEvent(new Event('change', { bubbles: true })); });
  const pintado = await estado(); ver('el color también', cambiadas(antes, pintado).join() === String(pieza) && vidriosDe(pintado)[pieza - 1] === '#123457,relieve,');
  await p.click('#deshacer'); await p.click('#deshacer'); ver('deshacer', !cambiadas(antes, await estado()).length);
  await p.click('#rehacer'); await p.click('#rehacer'); ver('rehacer', !cambiadas(pintado, await estado()).length);
  // Sin nada elegido no hay qué cambiar.
  await p.click('#soltar'); ver('sin elegir, no se puede cambiar', !(await p.isVisible('#tipos')));
  await p.mouse.click(...medio); await p.keyboard.down('Shift'); await p.mouse.click(medio[0], medio[1] + c.height * 0.25); await p.keyboard.up('Shift');
  ver('con Shift se suma una', (await p.innerText('#editar-n')) === '2 piezas elegidas', await p.innerText('#editar-n'));
  await p.click('#soltar');
  // Varias arrastrando, y las iguales aparte.
  antes = await estado();
  await p.mouse.move(...medio); await p.mouse.down(); await p.mouse.move(medio[0], medio[1] + c.height * 0.3, { steps: 12 }); await p.mouse.up();
  const varias = parseInt(await p.innerText('#editar-n')); await p.click('#tipos [data-v=agua]');
  ver('arrastrando se eligen varias', varias > 1 && cambiadas(antes, await estado()).length === varias, varias);
  await p.evaluate(() => { const e = document.getElementById('veta'); e.value = 45; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ver('dirección de la veta', Object.values((await estado()).giros).filter(g => g === 45).length === varias);
  // El pincel no cambia lo ya pintado.
  await p.click('#herramienta [data-v=pintar]'); antes = await estado(); await p.click('#tipos [data-v=nubes]'); await p.fill('#color', '#00ff00');
  ver('cambiar el pincel no toca el dibujo', !cambiadas(antes, await estado()).length);
  await p.mouse.click(...medio); ver('pintar una pieza', cambiadas(antes, await estado()).join() === String(pieza));
  await p.click('#herramienta [data-v=elegir]'); await p.click('#elegir-todas'); await p.click('#tipos [data-v=catedral]');
  ver('todas, a pedido', vidriosDe(await estado()).every(q => q.includes('catedral')));
  await p.click('#deshacer');
  // Empezar en blanco.
  await solapa('dibujo'); await p.click('#muestras [data-v="3"]'); const sugerido = await estado();
  await p.click('#empezar-blanco'); const blanco = e => e.piezas.filter(i => i === -1).length;
  ver('empezar en blanco', blanco(await estado()) === 23 && await p.isVisible('#p-vidrios'));
  await p.mouse.click(...medio); await p.click('#tipos [data-v=relieve]'); ver('una pieza elegida, el resto en blanco', blanco(await estado()) === 22);
  await solapa('compra'); ver('la compra avisa lo que falta', /22 piezas/.test(await p.innerText('#compra-blancas')) && await p.locator('#compra li').count() === 1);
  await solapa('corte'); const vacia = await bajar('#bajar-svg'); ver('la plantilla sale entera', (vacia.texto.match(/id="pieza-/g) || []).length === 23);
  await p.reload(); await p.waitForSelector('#muestras button', { state: 'attached' }); ver('sigue igual al volver a entrar', blanco(await estado()) === 22);
  await solapa('vidrios'); await p.click('#sugeridos'); ver('volver a los colores sugeridos', !cambiadas(sugerido, await estado()).length);
  await p.mouse.click(...medio); await p.click('#borrar-vidrio'); ver('dejar una en blanco', blanco(await estado()) === 1);
  await p.click('#soltar'); await p.click('#todo-blanco'); await solapa('dibujo'); await p.click('#familias [data-v=estrellas]'); await p.click('#otro');
  ver('un diseño inventado sigue en blanco', blanco(await estado()) === (await estado()).piezas.length && (await estado()).piezas.length > 20);
  await p.click('#muestras [data-v="3"]'); ver('una muestra abre con colores', blanco(await estado()) === 0);
  // Un vidrio por pieza, y un diseño de antes.
  await p.evaluate(() => { const q = JSON.parse(localStorage.getItem('trasluz-1')); q.vidrios = q.piezas.map((_, i) => ({ color: '#' + (0x101010 + i * 4099).toString(16).padStart(6, '0'), tipo: 'catedral', color2: '#ffffff', precio: 0 })); q.piezas = q.piezas.map((_, i) => i); localStorage.setItem('trasluz-guardados', JSON.stringify([q])); });
  await solapa('dibujo'); await p.click('#muestras [data-v="0"]'); await p.click('#guardados [data-abrir="0"]');
  ver('un vidrio distinto por pieza', new Set((await estado()).piezas).size === 23);
  await p.evaluate(() => localStorage.removeItem('trasluz-guardados')); await p.click('#muestras [data-v="3"]');
  await p.evaluate(() => { const q = JSON.parse(localStorage.getItem('trasluz-1')); delete q.pincel; q.herramienta = 'pintar'; q.activo = 2; q.vidrios.push(Object.assign({}, q.vidrios[0])); q.piezas[4] = q.vidrios.length - 1; localStorage.setItem('viejo', JSON.stringify(q)); });
  const viejo = await p.evaluate(() => JSON.parse(localStorage.getItem('viejo')));
  await p.setInputFiles('#archivo', { name: 'viejo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(viejo)) }); await p.waitForTimeout(200);
  ver('un diseño de antes se abre igual y junta los repetidos', !cambiadas(viejo, await estado()).length && (await estado()).vidrios.length === viejo.vidrios.length - 1 && (await estado()).herramienta === 'elegir');

  // Tamaño y plantilla.
  await solapa('corte'); await p.fill('#ancho', '30'); await p.press('#ancho', 'Enter'); await p.waitForTimeout(100);
  const svg = await bajar('#bajar-svg');
  ver('tamaño real en mm', /width="310mm"/.test(svg.texto), svg.texto.slice(100, 300));
  ver('piezas, números y vetas', (svg.texto.match(/id="pieza-/g) || []).length === 23 && (svg.texto.match(/<text/g) || []).length === 23 && /capa-vetas/.test(svg.texto));
  ver('sin espacio de entrada, con las líneas originales', (await estado()).espacio === 0 && !/capa-armado/.test(svg.texto));
  await p.evaluate(() => { const e = document.getElementById('espacio'); e.value = 1; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const conEspacio = await bajar('#bajar-svg');
  ver('con espacio, capa para armar', /capa-armado/.test(conEspacio.texto) && (await estado()).espacio === 1);
  const pdf = await bajar('#bajar'); ver('el PDF baja y es un PDF', /-corte\.pdf$/.test(pdf.nombre) && pdf.texto.startsWith('%PDF-1.4') && /%%EOF\s*$/.test(pdf.texto));
  await p.click('#papel [data-v=a3]'); ver('elegir el papel', (await estado()).papel === 'a3' && /A3/.test(await p.innerText('#hojas-n')));
  await p.click('#deshacer');
  const vuelta = await p.evaluate(t => { const d = Trazos.encontrar(Trazos.leerSvg(t).trazos, 0); return d.piezas.length; }, svg.texto.replace(/<g [^>]*capa-vetas[\s\S]*?<\/g>/, ''));
  ver('la plantilla se vuelve a abrir', vuelta === 23, vuelta);

  // Números, lista de difíciles y límites.
  const filas = () => p.locator('#dificiles button'), piezasAntes = (await estado()).piezas.join();
  await p.click('#vista [data-v=luz]'); await p.waitForTimeout(150);
  const lienzo = () => p.evaluate(() => { const z = document.getElementById('lienzo'), q = z.getContext('2d').getImageData(0, 0, z.width, z.height).data; let h = 0; for (let i = 0; i < q.length; i += 4) h = (h * 31 + q[i] + q[i + 1] * 7) | 0; return h; });
  await p.mouse.move(5, 5); await p.waitForTimeout(100); const enCorte = await lienzo();
  await solapa('compra'); await p.mouse.move(5, 5); await p.waitForTimeout(100); ver('números sobre el vidrio en Corte', enCorte !== await lienzo()); await solapa('corte');
  ver('límites de entrada, sin aviso', !(await p.isVisible('#limites-cambiados')));
  await p.click('summary'); await p.fill('#l-area', '10'); await p.press('#l-area', 'Tab'); const muchas = await filas().count();
  ver('límites cambiados, con aviso', muchas > 3 && /pieza más chica, 10 cm² en vez de 1,5 cm²/.test(await p.innerText('#limites-n')), await p.innerText('#limites-n'));
  await p.mouse.move(5, 5); await p.waitForTimeout(100); const quieto = await lienzo();
  await filas().first().hover(); await p.waitForTimeout(100); ver('la fila resalta la pieza', quieto !== await lienzo());
  await filas().first().click(); const n = await filas().first().getAttribute('data-n');
  await p.mouse.move(5, 5); await p.waitForTimeout(100); ver('al tocarla queda marcada', quieto !== await lienzo() && await filas().first().getAttribute('aria-pressed') === 'true');
  await filas().first().click();
  const caja = await p.locator('#lienzo').boundingBox(); let hallada = '';
  for (let i = 1; i < 20 && !hallada; i++) for (let j = 1; j < 20 && !hallada; j++) { await p.mouse.move(caja.x + caja.width * i / 20, caja.y + caja.height * j / 20); hallada = await p.evaluate(n => document.querySelector('#dificiles .toca')?.dataset.n === n ? n : '', n); }
  await p.mouse.down(); await p.mouse.up();
  ver('la pieza resalta su fila y no se pinta', hallada === n && await filas().first().getAttribute('aria-pressed') === 'true' && (await estado()).piezas.join() === piezasAntes);
  await p.click('#l-area'); await p.mouse.wheel(0, 100); await p.mouse.wheel(0, 100); await p.waitForTimeout(150);
  ver('la rueda no cambia los límites', (await estado()).limites.area === 10, (await estado()).limites.area);
  await p.mouse.move(5, 5); await solapa('vidrios'); await solapa('corte');
  await filas().first().click(); await solapa('vidrios');
  ver('de Corte a Vidrios con la misma pieza', (await p.innerText('#editar-n')) === 'Pieza ' + await filas().first().getAttribute('data-n'), await p.innerText('#editar-n')); await solapa('corte');
  await p.click('#limites-volver'); ver('volver a los límites', (await estado()).limites.area === 1.5 && !(await p.isVisible('#limites-cambiados')));


  // Compra.
  await solapa('compra'); await p.locator('#compra input').first().fill('1000');
  ver('costo', /\$/.test(await p.innerText('#total')), await p.innerText('#total'));
  await p.fill('#precio-cinta', ''); const sinCinta = await p.innerText('#total');
  await p.fill('#precio-cinta', '10'); const metros = +/([\d,]+) m/.exec(await p.innerText('#cinta-n'))[1].replace(',', '.');
  const plata = t => +/\$ ([\d.,]+)/.exec(t)[1].replace(/\./g, '').replace(',', '.');
  ver('la cinta se suma solo con precio', /Sin contar .*cinta/.test(sinCinta) && Math.abs(plata(await p.innerText('#total')) - plata(sinCinta) - metros * 10) < 0.011, [sinCinta, await p.innerText('#total')]);
  const armado = await bajar('#bajar-armado-2'); ver('PDF de armado y resumen', /-armado\.pdf$/.test(armado.nombre) && /\(Total\)/.test(armado.texto) && /Copia para armar/.test(armado.texto));
  await p.click('#copiar-lista'); ver('copiar lista', /Cinta de cobre[\s\S]*Estaño \(estimado\): \d/.test(await p.evaluate(() => navigator.clipboard.readText())));

  // Guardar, enlace y archivo.
  await solapa('dibujo'); await p.fill('#nombre', 'Mi <b>zorro</b>'); await p.click('#guardar');
  ver('guardar, sin interpretar el nombre', (await p.innerText('#guardados span')) === 'Mi <b>zorro</b>');
  const guardado = await estado();
  await p.click('#enlace'); await p.waitForTimeout(200);
  const enlace = await p.evaluate(() => navigator.clipboard.readText()), json = await bajar('#exportar');
  const otro = await (await nav.newContext()).newPage(); otro.on('pageerror', e => errores.push(e.message));
  await otro.goto(enlace); await otro.waitForSelector('#muestras button'); await otro.waitForTimeout(300);
  const llega = await otro.evaluate(() => JSON.parse(localStorage.getItem('trasluz-1')));
  const igual = (a, b) => ['piezas', 'giros', 'vidrios', 'ancho', 'nombre'].every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  ver(`enlace (${enlace.length} letras)`, igual(guardado, llega));
  await p.click('#muestras [data-v="0"]'); await p.click('#guardados [data-abrir="0"]'); ver('abrir un guardado', igual(guardado, await estado()));
  await p.click('#muestras [data-v="0"]'); await p.setInputFiles('#archivo', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(json.texto) }); await p.waitForTimeout(200);
  ver('abrir un diseño bajado', igual(guardado, await estado()));

  // Archivos que no sirven no rompen nada.
  for (const [n, t] of [['malo.svg', 'hola'], ['malo.json', '{"patron":{"tipo":"svg"}}'], ['malo2.json', '{"patron":{"tipo":"gen","op":{"familia":"__proto__","ancho":"x"}},"vidrios":[{"color":"red;}"}],"piezas":[99]}']]) {
    await p.setInputFiles('#archivo', { name: n, mimeType: 'text/plain', buffer: Buffer.from(t) }); await p.waitForTimeout(150);
  }
  ver('archivos rotos', (await p.locator('#resumen').innerText()).includes('piezas'));
  await p.setInputFiles('#archivo', { name: 'propio.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><g fill="none" stroke="#000"><rect x="10" y="10" width="80" height="80"/><path d="M50 10V60M10 30L90 45"/></g></svg>') });
  await p.waitForTimeout(200);
  ver('línea que no cierra', /no cierra ninguna pieza/.test(await p.innerText('#revisar')), await p.innerText('#revisar'));

  // Generador.
  for (const f of ['estrellas', 'roseton', 'penrose']) { await p.click(`#familias [data-v=${f}]`); await p.click('#otro'); await p.waitForTimeout(100); ver('inventar ' + f, (await estado()).patron.op.familia === f && (await estado()).piezas.length > 20); }
  await p.setViewportSize({ width: 360, height: 780 });
  for (const q of ['dibujo', 'vidrios', 'corte', 'compra']) { await solapa(q); ver('entra en 360 px: ' + q, await p.evaluate(() => document.documentElement.scrollWidth) <= 360, await p.evaluate(() => document.documentElement.scrollWidth)); }

  // Sin WebGL también se ve algo.
  const nav2 = await chromium.launch({ args: ['--disable-3d-apis'] }), s = await nav2.newPage(); s.on('pageerror', e => errores.push('sin WebGL: ' + e.message));
  await s.goto(url); await s.waitForTimeout(500);
  ver('sin WebGL', await s.evaluate(() => { const z = document.getElementById('lienzo'), q = z.getContext('2d').getImageData(z.width / 2 | 0, z.height / 2 | 0, 1, 1).data; return q[3] === 255; }));
  ver('sin errores', !errores.length, errores.join(' | '));
  await nav.close(); await nav2.close(); servidor.close();
  console.log(malos ? 'FALLÓ ' + malos : 'TODO BIEN'); process.exit(malos ? 1 : 0);
})();
