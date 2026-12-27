# Gestos configurables del repertorio y favorita con presión larga

Fecha: 2026-12-27 · Estado: **aprobado por el dueño** · Rama `momentos-todas`

El dueño pidió «un menú de dedo izquierda y derecha en configuración para que me dé opciones qué
hacer. Y cuando deje presionado el dedo a la canción, que haga favorito on y off».

## 1. Gestos configurables

En **Perfil → «Gestos del repertorio»** hay dos filas:

- **Deslizar a la derecha →**
- **Deslizar a la izquierda ←**

Cada una con una acción elegible:

| Acción | Quién la puede elegir | Qué hace |
| --- | --- | --- |
| Favorita sí/no | todos | alterna la favorita (`app/favoritas/acciones.ts`) |
| Compartir el canto | todos | Web Share API con el enlace del canto; sin ella, copia el enlace y avisa |
| Ninguna | todos | el gesto no descubre nada |
| Agregar a la próxima celebración | director (`asignar_cantos_misa`) | lo de hoy |
| Marcar en ensayo / listo | director (`editar_canto`) | alterna el estado |
| Archivar | director (`archivar_canto`) | pide confirmar (segundo toque) |

«Agregar a un cancionero mío» queda para cuando existan los cancioneros personales: no se muestra,
pero el tipo de acción es una lista cerrada que se extiende sumando un valor (motor + check).

**Por defecto** (preferencia vacía): director → *próxima celebración*, ← *archivar*; miembro →
*favorita*, ← *ninguna*. Si una acción por defecto no está permitida, cae a la siguiente
permitida (favorita a la derecha, ninguna a la izquierda).

### Dónde se guarda

Por persona, en `preferencias_perfil` (clase C, cada uno ve y escribe solo su fila):
`gesto_derecha text` y `gesto_izquierda text`, `null` = por defecto según el rol, con un `check`
de valores válidos. Migración `20261227000000_gestos_repertorio.sql`, sin políticas nuevas; casos
en `supabase/seed/verificar-rls.ts` (propia sí, ajena no, valor inválido rechazado).

### Motor puro

`lib/motores/gestos-repertorio.ts` (+ test, TDD):

- `opcionesDeGesto(permisos)` — la lista ordenada de acciones que el rol puede elegir.
- `gestoPorDefecto(lado, permisos)`.
- `gestoEfectivo(lado, preferida, permisos)` — la preferida si es válida y permitida; si no, el
  defecto. Así una persona que dejó de ser directora no se queda con «Archivar».
- `esAccionGesto(valor)`.

Los permisos entran como booleanos ya calculados con `puede(...)`: el motor no conoce la sesión.

### En la lista

Cualquier miembro tiene sus dos gestos. Se mantiene el **controlador único por lista**
(`GestosDeLista`, delegación de eventos) y los **botones detrás de la fila** que pinta el servidor.
Deslizar descubre el botón; tocarlo ejecuta (dos pasos, como siempre; Archivar pide un tercer toque
de confirmación). Cada acción vuelve a comprobar su capacidad en el servidor (server action con
`obtenerSesion` + `puede` + zod) y la RLS decide.

Tras la acción la fila refleja el cambio al instante (el corazón aparece o desaparece, la etiqueta
del botón de ensayo cambia, la archivada sale) y un aviso corto accesible (`role="status"`); luego
`router.refresh()` reconcilia con la base.

## 2. Mantener presionado = favorita sí/no

- A ~500 ms sin moverse (umbral 8 px): `navigator.vibrate?.(15)`, alterna la favorita, el corazón
  junto al título aparece/desaparece y avisa «Agregada a favoritas» / «Quitada de favoritas».
- Si el dedo se mueve (desplazar o deslizar) no cuenta. Tras una presión larga, el toque **no**
  abre el canto.
- Sin el menú contextual ni la vista previa de iOS en las filas: `-webkit-touch-callout: none`,
  `user-select: none` y `contextmenu` cancelado en táctil.
- El toque normal sigue abriendo el canto. En el modo «Seleccionar» la presión larga no hace nada.
- Teclado y lector de pantalla: el ♡ de la lectura (`corazon-lectura.tsx`) y «Guardar» de Buscar
  y Favoritas siguen siendo el camino accesible; los botones descubiertos son enfocables.

## 3. Vistas

Funciona en «Por momento» (`page.tsx`) y en «Todas» (`vista-todas.tsx`): las dos listas van dentro
del mismo controlador y sus filas usan el mismo marco de gestos.

## Producción

La migración se aplica **antes** de desplegar el código (el código lee las columnas nuevas).
