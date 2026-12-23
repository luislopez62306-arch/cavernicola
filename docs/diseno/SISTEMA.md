# RIR · Sistema de diseño

Fuente única: `tools/diseno.css`. `python3 tools/build.py` la copia a la app PHP
(`forja-app/public/assets/diseno.css`), a la PWA estática (dentro de `vercel-site/index.html`)
y al artefacto (`tools/dist/forja.html`). No edites las copias.

## Auditoría previa (lo que había)

| Observado | Cambio |
|---|---|
| Titulares en serif cursiva (Instrument Serif) y acento dorado convertido en gris: aspecto editorial, no deportivo | Archivo en ancho expandido para titulares y estrecho para cifras; acento verde lima |
| La acción principal era blanca, igual de llamativa que la selección | La lima marca solo acción principal, selección y progreso |
| Tipografías pedidas a Google Fonts en cada visita | Alojadas en el propio sitio (SIL OFL, licencia en `assets/fonts/OFL.txt`); la política de seguridad ya no autoriza dominios externos |
| Tres capas de variables, unas encima de otras, en la plantilla y en `style.css` | Una capa final con los nombres definitivos; los antiguos quedan como alias |
| En móvil, una sola página de unos 38 000 px | Se resuelve en la experiencia (bloque 4B): vistas y barra inferior |

Lo que se conserva: el motivo de los discos, que además codifica el RIR (rojo 0, azul 1, amarillo 2, verde 3, blanco 4+).

## Color

| Variable | Oscuro | Claro | Uso |
|---|---|---|---|
| `--bg` | `#0E1110` | `#F0F2EE` | Fondo |
| `--surface` / `--surface-2` | `#171B19` / `#202522` | `#FFFFFF` / `#E7EBE4` | Tarjetas y campos |
| `--line` / `--line-2` | `#2C332F` / `#49554D` | `#D4DAD1` / `#98A498` | Bordes |
| `--fg` / `--fg2` / `--mut` | texto principal, secundario y auxiliar | | |
| `--accent` + `--accent-ink` | `#C5F23C` + `#131A03` | igual | Relleno lima con texto oscuro |
| `--accent-text` | `#C5F23C` | `#3F5C00` | Lima **como texto o borde**: en claro se oscurece para que se lea |
| `--ok` / `--aviso` / `--error` | estados | | |

Regla: nunca uses `--accent` como color de texto. Para eso está `--accent-text`.

## Tipografía

Archivo variable (ancho 62–125 %, peso 100–900), subconjuntos latino y latino extendido.

* Titulares: peso 750, ancho 112 %.
* Subtítulos: peso 700, ancho 106 %.
* Cifras (kilos, series, reloj): peso 650, ancho 78 %, numerales tabulares.
* Texto: 100 %. Escala `--t-xs` 12 · `--t-s` 14 · `--t-m` 16 · `--t-l` 20 · `--t-xl` 25 · `--t-2xl` · `--t-3xl`.

## Forma y movimiento

Espacio `--e1`…`--e7` (4–48 px). Radios `--r-lg` 16 (tarjetas), `--r-md` 10 (campos), píldora (botones).
Objetivo táctil mínimo `--toque` 44 px. Movimiento `--dur` 160 ms; con «reducir movimiento» no hay animaciones.

## Componentes

| Clase | Para qué |
|---|---|
| `.btn`, `.btn.gold`, `.btn.peligro` | Secundaria, principal, destructiva |
| `.tarjeta` | Superficie con borde |
| `.insignia` (`.activa`) | Etiqueta corta |
| `.barra > i` | Progreso (ancho en `style.width`) |
| `.estado.vacio` | Pantalla sin datos: título y siguiente paso |
| `.estado.cargando` | Espera |
| `.estado.error` / `.estado.exito` | Resultado de una acción |
| `.campo` | Etiqueta más control |
| `.cifra` | Número de marcador |
| `.pestanas` | Dos o tres secciones hermanas |
| `.barra-inf` | Navegación inferior en móvil (cinco destinos) |
| `.admin-nav` | Secciones del panel |
| `.cifras > .cifra` | Indicadores del panel |
| `.tabla` (`.ancha`) | Tabla desplazable y accesible por teclado; `.ancha` para más de tres columnas |

## Comprobaciones automáticas

`tests/fase4/diseno.js`: sin peticiones externas, tipografía cargada, botón principal lima en ambos temas,
contraste WCAG 2 AA con axe en las páginas PHP (oscuro y claro), nada fuera de pantalla a 320, 375, 390,
430 y 1280 px, y sin movimiento cuando se pide. Las pruebas automáticas de accesibilidad detectan solo
parte de los problemas; no sustituyen probar con lector de pantalla ni en teléfonos reales.
