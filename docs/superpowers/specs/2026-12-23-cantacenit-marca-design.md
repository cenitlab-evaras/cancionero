# CantaCenit: nombre y logo de la app

Aprobado por el dueño el 2026-12-23 (brainstorming con maquetas en `.superpowers/brainstorm/`).

## Por qué

Cada coro ve su propio logo dentro de la app, pero la app en sí necesita su
marca: el nombre bajo el ícono del iPhone y la apertura al cargar son de
**CantaCenit**, con los arcos de Cenit Lab. Hoy el ícono es el logo del Coro San
José de la Familia y el nombre es «Cancionero», que no sirve para otros coros.

## Qué cambia

- **Nombre:** se escribe `CantaCenit`. En el logotipo, «Canta» va en oro
  `#C6A35B` y «Cenit» en azul `#8FA8CE` (como CENIT LAB).
- **Ícono (elegido: A · Arcos y cruz):** los dos arcos de Cenit Lab (oro a la
  izquierda, azul a la derecha) que se juntan en el cenit, con la cruz que nace
  ahí, sobre fondo oscuro. Es el cuadro final de la apertura actual. Sale en
  192, 512, maskable (con margen seguro), `apple-icon` 180 y favicon.
- **Manifiesto y metadatos:** `name`, `short_name`, `title` y
  `appleWebApp.title` pasan a `CantaCenit`.
- **Apertura:** la misma animación; el texto «Cancionero» pasa a ser el
  logotipo CantaCenit. Debajo sigue el nombre del coro y al pie «powered by
  Cenit Lab».
- **Textos:** «Cancionero» pasa a «CantaCenit» solo donde nombra la app (título
  de las pestañas, «Solo lo lee el admin del Cancionero», correos, mensajes del
  bot de WhatsApp, páginas como la de espera o sin conexión).

## Qué no cambia

- Dentro de la app manda el coro: la cabecera sigue con su logo y su nombre.
- La palabra «cancionero» cuando se refiere al cancionero en papel o PDF del
  coro (importadores y motores como `desdeElCancionero`).
- Los nombres internos que nadie ve: rutas (`/api/cancionero/...` en crm-mj),
  claves de `localStorage` (`cancionero:...`), plantilla de Meta
  `cancionero_solicitud`, identificadores de código.

## Enfoques considerados

1. **Ícono propio de CantaCenit, coro dentro de la app** (elegido): una marca
   para la app que sirve a todos los coros.
2. Ícono con el logo de cada coro (lo de hoy): no sirve con varios coros y es
   lo que el dueño quiere cambiar.
3. Ícono mixto coro + CantaCenit: a 60 px no caben dos logos legibles.

## Aviso para el piloto

El iPhone guarda ícono y nombre al «Agregar a pantalla de inicio». Quien ya la
tenga instalada verá «Cancionero» con el logo del coro hasta borrarla y volver
a agregarla desde Safari. Avisarlo en el grupo del piloto.

## Queda al constructor

- Generar los PNG desde un SVG fuente versionado (`public/marca/cantacenit.svg`).
- Revisar cada mención de «Cancionero» y decidir si nombra la app o el
  cancionero en papel; los tests que comparan textos se actualizan.
