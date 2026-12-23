# Portfolio de Paco Sanchez

Portfolio personal de diseño digital, experimentación con tecnología e interactividad. El sitio está hecho con HTML, CSS y JavaScript sin dependencias de instalación; `content.json`, `teaching.json` y `parallel.mjs` contienen el contenido que compone las páginas.

## Requisitos

- Node.js 22 o superior.
- Git para clonar y versionar el proyecto.

## Desarrollo local

Desde la carpeta raíz del repositorio, generá las páginas y revisá el sitio en `http://localhost:4173`:

```sh
node compose.mjs
node serve.mjs
```

El servidor local queda activo en esa terminal. Abrí la dirección indicada y detenelo con `Ctrl+C`.

## Validación

```sh
node compose.mjs
node verify.mjs
```

La verificación comprueba las páginas de proyectos, sus enlaces internos y las imágenes referenciadas. GitHub Actions ejecuta estos pasos en cada push y pull request.

## Estructura

- `content.json`, `teaching.json`, `parallel.mjs` y `filters.mjs`: contenido y datos del portfolio.
- `compose.mjs`: genera la página principal y las páginas de cada proyecto en `dist/`.
- `i18n.mjs` y `locales/en.json`: idiomas del sitio (ver «Idiomas»).
- `profiles.json`: selección de proyectos por perfil (`?perfil=`).
- `dist/`: sitio estático generado, listo para servir desde un hosting estático.
- `verify.mjs`: comprobaciones estructurales del sitio.
- `.openai/hosting.json`: configuración de publicación del proyecto existente en Codex Sites.

La publicación principal es [GitHub Pages](https://pacosanx.github.io/portfolio-paco-sanchez/). El workflow configura `SITE_BASE_PATH=/portfolio-paco-sanchez` y `SITE_ORIGIN=https://pacosanx.github.io`; el generador y la verificación admiten también la raíz local.

Espora define su secuencia en `presentation`, dentro de `development-projects.json`, usando los mismos bloques del lector de proyectos. `dist/espora.css` alterna escalas y mantiene el video completo entre ambos márgenes. Los tres GIFs de `assets/development/espora/interacciones` son fragmentos del recorrido original (jardín: 8,5–14,5 s; nodos: 139–146 s; visor: 640–646 s) y tienen una imagen estática para la preferencia de movimiento reducido. El reporte se presenta únicamente como una captura secundaria.

## Idiomas

El sitio se genera en español (`/`, `/proyectos/…`) y en inglés (`/en/`, `/en/projects/…`) con el mismo generador: imágenes, orden y diseño son compartidos. El español es la fuente; `locales/en.json` asocia cada texto en español con su traducción, agrupado por página.

- Al agregar o cambiar un texto en español, agregá o actualizá su entrada en `locales/en.json`. Si falta, la página en inglés lo muestra en español, `compose.mjs` avisa y `verify.mjs` falla; la lista queda en `.qa/traducciones-pendientes.json`.
- `iguales` reúne los textos que no cambian (nombres, herramientas). `scripts` reúne los que arma el navegador.
- En `compose.mjs`, `filters.mjs` y `parallel.mjs`, los textos visibles se escriben con `t('…')`.
- El texto de un enlace dentro de un párrafo tiene que aparecer igual en la traducción del párrafo.
- El selector ES / EN lleva a la misma página en el otro idioma y conserva el perfil. Perfiles en inglés: `/en/?profile=creative`, `immersive`, `ux` o `web`.

## Presentaciones de proyectos

`dist/layout-system.css` centraliza la grilla, la escala de espaciado y las reglas tipográficas compartidas. Las secciones se separan 96 px en escritorio y 64 px en pantallas menores; las fichas adaptan sus columnas al ancho de su contenedor, incluido el panel lateral.

El índice presenta áreas y búsqueda en la columna izquierda, con opciones de texto y selección subrayada. En pantallas de hasta 800 px, los controles pasan encima del listado. Área y búsqueda se combinan y se pueden restablecer juntas.

`content.json` es la fuente de las fichas y del panel de lectura. Las descripciones introducen el proyecto; los bloques `text` usan `heading` para organizar el recorrido sin repetir la introducción. La tipografía de las piezas se conserva como obra; las placas explicativas se escriben como HTML.

Los bloques `gallery` admiten `columns` de 1 a 4. Las vistas principales se muestran amplias y los detalles se agrupan; todas las imágenes se pueden ampliar. `surface` define un fondo compartido y `seamless: true` elimina separaciones. Los medios consecutivos con el mismo fondo forman una banda continua. El lector responde a su propio ancho, tanto en página completa como dentro del panel.

`assets/fachada`, `assets/presentation` y `assets/previews` contienen medios locales y se copian a `dist/assets` al generar. Las previews del índice se definen en `preview-selection.json`. Los archivos de revisión y las copias previas se conservan fuera de la publicación en `.qa/`.

`theme` permite adaptar el fondo y los colores de lectura de una ficha completa, incluido el visor. Esquemática combina una vista `overview` de la pieza entera con una vista `bleed` que llega a los bordes; sus variantes `srcset` conservan la legibilidad sin cargar siempre el original completo. La secuencia editorial de Maradona Alien usa `layout: "original-sequence"` para respetar el orden y las composiciones del proyecto original.

Cada vista previa reúne tres imágenes: una pieza completa (`role: "whole"`) y dos vistas complementarias. `crop` y `clipPath` excluyen los fondos exteriores sin modificar la obra original. La composición acompaña la altura del título activo y se mantiene dentro de la ventana.

Las composiciones del índice alternan posiciones y escalas según el proyecto. Los recortes de presentación de Fachada e INMSON usan viewports SVG sobre los originales; el mapa de Fachada reúne veinte pantallas numeradas. Vaivén conserva su pase de ocho páginas con los originales sobre transparencia, sin el tramado del GIF anterior, y respeta la preferencia de movimiento reducido.

Los bloques `book` muestran un editorial en 3D que se hojea de la tapa a la contratapa, y de ahí se da vuelta para volver a la tapa (`assets/libros/libro.js`, con una copia reducida de three.js). `source` es la carpeta de imágenes, `spreads` la cantidad de dobles páginas, `foldouts` las que son desplegables (`ambas` o `derecha`), `spine` el color del lomo y `boards` el de las tapas, si es otro. `unfold` es para una hoja plegada en cruz, que se abre hasta ser un afiche (`p0` es el interior y `p1`, el afiche): `top` si del interior al afiche se abre hacia arriba, `left` si se abre hacia la izquierda. `title` la nombra, si no es la pieza principal del proyecto. `matte` le saca el brillo a la tapa. Las cartas de Editorial espacial salen de `tools/corregir-cartas.py`. `flaps` anota los insertos de cada doble página, hojitas que se pasan como una página más: `area` (todo el inserto, de 0 a 1 sobre la doble), `fold` (dónde está el pliegue) y `opens` (hacia dónde se da vuelta: `up`, `down` o `left`). Con `fold` en 0.5, el inserto va cosido al lomo y se pasa con las flechas, antes que la página. Con `spine: "cover"` la tapa dobla sobre el lomo. `cuts` es para un libro con las hojas cortadas al medio, como Registros: `halves` dice qué páginas recorre cada mitad y `strips`, qué franja del alto ocupa una hoja más angosta; las dos mitades se pasan por separado. Las páginas se generan con `python tools/exportar-libro.py <id>` a partir de los originales, que no están en el repo. Sin WebGL 2 se ven las mismas páginas como imágenes. Lo usan los siete editoriales, como primer contenido (en Maradona Alien, debajo del texto de la publicación impresa) y sin reemplazar el resto de la presentación.

Los bloques `placeholder` reservan piezas pendientes con un rectángulo rojo grande y un título accesible. No cuentan como imágenes ni simulan una interacción disponible.

INMSON presenta una vista general, dos loops complementarios en dos columnas (dibujar en primera persona y atravesar los trazos) y una franja pequeña de registros de uso. Los medios de `assets/inmson/` provienen de las capturas de Unity realizadas el 15 de octubre de 2026: `04-primera-persona.mp4` (25–30 s), `05-atravesar-dibujo.mp4` (4–9 s), `vista-previa.jpg`. Los loops están optimizados a 560 × 315 y 8 fps; cada uno tiene una captura estática para movimiento reducido. Son demostraciones automatizadas de la escena original, conservada sin cambios.

La interacción de INMSON se presenta sin introducción ni epígrafe exterior. Los videos `20231003_123236.mp4` y `VID_20231010_125503357.mp4`, aportados por Paco, documentan el uso con visor y la versión táctil en tablet. Se publican en `assets/inmson/` a 960 px de ancho; los videos completos se convierten a H.264/AAC con reproducción manual y audio original.

METAPHEX usa `presentationLayout: "behance-original"` y `behance-presentation.mjs` para conservar sus veinte módulos originales: introducción, títulos y vínculos, proporciones de los videos, placas tipográficas, pausas de 56/84 px, capturas completas y mosaico de dieciséis GIFs en dos filas. Los bloques `spacer` conservan los módulos de texto en blanco; cada bloque identifica su `sourceModule` para contrastarlo con Behance.




Editorial Registros conserva sus 26 módulos de Behance mediante `presentationLayout: "behance-original"`: las diez imágenes de apertura, las pausas en blanco, los tres GIFs y las once composiciones de fotografías (incluidas las dos de 2 × 2). Los párrafos, el enlace de la reserva y la cursiva de Medium se mantienen en la introducción, sobre el fondo #001829.

Los hovers de Vaivén (18:75) y Cuando Acecha la Maldad (18:114) usan las imágenes originales de Figma y `geometry` con sus recortes, tamaños, posiciones y giros. Vaivén conserva cinco piezas; el afiche se presenta como una sola pieza completa. El lector de previews admite una o más imágenes y estos dos grupos no flotan después de aparecer.

## Mapa de proyectos

`mapa/` es una herramienta de trabajo: un grafo en 3D que conecta los proyectos por tipo de diseño, formato, técnica y herramienta. Se abre con `mapa/index.html` y no forma parte del sitio publicado ni de `compose.mjs`. Cada pieza es un objeto 3D según su soporte (libro, afiche, celular, notebook, visor, etc.); un proyecto con varias las enumera en `piezas`, dentro de `mapa/datos.js`. El objeto está definido en `FORMAS`, dentro de `mapa/objetos.js`, y dibujado con three.js (`mapa/three.js`, copia local). Los editoriales se hojean enteros, de la tapa a la contratapa, al elegirlos o acercarse: la tapa, la contratapa y las dobles páginas de cada uno, en orden y con sus desplegables, están en `LIBROS`, dentro de `mapa/imagenes.py`. El fanzine de registros tiene las hojas cortadas y cada mitad se pasa por su cuenta: qué muestra cada una está en `PARTIDOS`, dentro de `mapa/objetos.js`. Una línea blanca une las piezas de un mismo proyecto. Los puntos que rodean a cada una son sus etiquetas: el color marca la categoría y el tamaño, cuántas piezas la comparten. La clasificación está en `mapa/datos.js`: la primera etiqueta de cada categoría es la principal y define el grupo; dos proyectos quedan conectados cuando comparten una etiqueta escrita igual. El tamaño sigue la lista `IMPORTANCIA` del mismo archivo, que toma el orden del portfolio. Al sumar un proyecto a `content.json` hay que agregarlo también ahí (y en `IMPORTANCIA`), con su miniatura en `mapa/img/<id>.webp`, y después correr `python3 mapa/imagenes.py`, que genera las miniaturas de la ficha (`imagenes.js`), las texturas de los objetos (`texturas.js`) y las páginas de los editoriales (`paginas.js`); necesita red, Pillow y ffmpeg. Con `--libros` rehace solo los editoriales. Las páginas de Maradona, el espacial y Dillom salen de los archivos originales (segundo argumento, por defecto `D:/BACK UP/FACULTAD`), que no están en el repo: sin esa carpeta, esos libros quedan como están. El modelo de Piraña sale de su `.blend` con `mapa/pirana.py`, que genera `pirana.js`.
