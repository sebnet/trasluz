# Trasluz

Un taller de vitrales en el navegador. Elegís un dibujo, lo pintás con distintos tipos de vidrio, lo ves con luz atrás o sin luz, y bajás la plantilla en tamaño real para cortarlo. Lo que sigue está en [PLAN.md](PLAN.md).

- **Dibujo:** hay muestras, un generador geométrico (Penrose, estrellas árabes y rosetones), y se puede abrir cualquier SVG hecho con líneas. La página encuentra sola las piezas cerradas y marca las líneas que no cierran.
- **Vidrios:** catedral, martillado, con relieve, agua, con burbujas, opalescente, veteado, con nubes e iridiscente. Cada pieza puede tener el suyo: se eligen una o varias y se les cambia el color, el tipo y la dirección de la veta, que sale como flecha en la plantilla. También se puede pintar con un pincel, o empezar con todo en blanco e ir eligiendo.
- **Corte:** tamaño final, espacio para el estaño y aviso de las piezas difíciles, con los números sobre el dibujo. La plantilla baja en PDF para A4, A3 o Carta, repartida en hojas con marcas para unirlas y una regla de 10 cm, o en SVG. Otro PDF trae el resumen y una copia para armar encima.
- **Compra:** cuánto vidrio de cada uno, con desperdicio, planchas, los metros de cinta de cobre y el estaño estimado. El costo suma lo que tenga precio puesto.
- **Guardar:** en el navegador, en un archivo o en un enlace que lleva el diseño adentro.

No tiene servidor, ni cuentas, ni inteligencia artificial. Los mismos ajustes dan siempre el mismo diseño.

## Usarlo

Abrí `index.html`. No hay nada que instalar ni compilar.

## Archivos

| Archivo | Qué hace |
|---|---|
| `geometria.js` | Inventa los diseños geométricos y mide si una pieza se puede cortar |
| `trazos.js` | Lee un SVG, encuentra las piezas, deja el espacio para el estaño y arma la plantilla |
| `pdf.js` | Arma los dos PDF para imprimir, repartidos en hojas. Sin librerías |
| `vidrio.js` | Dibuja los vidrios con WebGL. Cada tipo está calculado por código, a escala real |
| `muestras.js` | Los dibujos de muestra, originales de este proyecto |
| `app.js`, `index.html`, `estilo.css` | La página |

El SVG tiene capas de Inkscape: piezas, números, dirección de la veta y, si se deja espacio para el estaño, el dibujo original oculto para armar encima.

## Valores de entrada

Son estimaciones y se cambian en la página.

- **Límites de corte:** puntas de 30° o más, nada más angosto que 8 mm, piezas desde 1,5 cm² y curvas hacia adentro de hasta 13 % de su largo.
- **Espacio para el estaño:** ninguno; se puede dejar hasta 3 mm entre piezas.
- **Estaño:** 80 g por metro de unión, contando las dos caras. Sale de imaginar un cordón de 4 × 1 mm de cada lado más el espacio relleno, no de una medición.
- **Desperdicio:** 30 %, en planchas de 30 × 30 cm. La cantidad de planchas sale de la superficie, no de acomodar las piezas.

## Pruebas

Necesitan Node y Playwright.

```
node pruebas/generador.js 300   # miles de diseños: sin huecos, sin encimarse y cortables
node pruebas/piezas.js          # lectura de SVG, piezas y espacio para el estaño
node pruebas/pdf.js             # el PDF: regla, tamaño de las piezas y uniones entre hojas
node pruebas/sitio.js           # la página entera, como la usa una persona
```
