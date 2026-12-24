# Celebraciones: Matrimonio y Bautizo — diseño

Estado: borrador para aprobación del dueño (2026-12-24).

## 1. Qué es

Hoy el repertorio solo sabe en qué **momento** de la misa va un canto (Entrada, Comunión…). Para
preparar un matrimonio o un bautizo falta saber qué cantos **sirven para esa celebración** y qué
momentos **propios** tiene (la entrada de los novios, el rito del agua…).

Alcance elegido por el dueño: todo.

1. **Marcar cantos** como aptos para Matrimonio o Bautizo. Cualquiera del coro **sugiere** la marca;
   el **director aprueba** (o la pone directo).
2. **Misa de celebración**: al crear una misa se elige Misa, Matrimonio o Bautizo. La de celebración
   trae sus momentos propios, y el armador muestra primero los cantos marcados.
3. **Filtro en Canciones** y **widget** «Cantos para matrimonio», agrupado por momento.

## 2. Datos

- `celebraciones` — catálogo global: `codigo` (`matrimonio`, `bautizo`), `nombre`, `orden`.
  Lectura para internos; escritura solo admin (`editar_catalogo`). Más celebraciones (Confirmación,
  Funeral) se agregan como filas, sin código nuevo.
- `momentos_liturgicos.celebracion` (nuevo, nulo = momento de toda misa). Momentos propios iniciales:
  - Matrimonio: «Entrada de los novios» (antes de Entrada), «Firma de los novios» (después de
    Comunión), «Salida de los novios» (en lugar de Salida, al final).
  - Bautizo: «Rito del agua» (después de Salmos), «Entrega de la luz» (después del rito del agua).
- `misas.tipo_celebracion` (nuevo, nulo = misa de siempre) → `celebraciones.codigo`. No se mezcla con
  `misas.celebracion`, que es el texto del día litúrgico («Domingo 33…»).
- `canto_celebracion` (`canto_id`, `celebracion`, `coro_id` denormalizado): la marca aprobada.
  Select `puede_ver_coro`; insert/delete `es_director_de(coro_id)`.
- `sugerencia_celebracion` (`perfil_id`, `canto_id`, `celebracion`, `coro_id`, `nota`, `created_at`;
  única por persona+canto+celebración): insert propio de cualquier vinculado; select propio o del
  director; delete propio o del director. Aprobar = el director inserta en `canto_celebracion` y se
  borran las sugerencias de ese canto y celebración (una RPC `aprobar_celebracion` para que sea una
  sola transacción).

RLS en la misma migración; casos nuevos en `verificar-rls.ts`.

## 3. Pantallas

- **Lectura del canto** (panel): fila «Celebraciones» con chips Matrimonio / Bautizo. El director los
  activa o desactiva; el miembro ve «Sugerir para matrimonio» (y «Sugerido» si ya lo hizo).
- **Sugerencias** (director): sección nueva «Para celebraciones» con cuántos lo sugirieron, y
  «Aprobar» / «Descartar».
- **Nueva misa**: selector «Tipo»: Misa · Matrimonio · Bautizo (por defecto Misa).
- **Armador** de una misa de celebración: los momentos de siempre más los propios, en su orden; en
  cada momento, primero los cantos marcados para esa celebración, con la etiqueta «Matrimonio».
- **Canciones**: el filtro suma «Matrimonio» y «Bautizo».
- **Widget**: fuente `celebracion` (filtro `celebracion`: `matrimonio` | `bautizo`), forma `escena`:
  los cantos marcados agrupados por momento, cada uno abre su lectura.

## 4. Motores puros (con test)

- `momentosDeMisa(momentos, tipo)`: los generales más los de la celebración, ordenados; una misa
  normal no ve los propios.
- `ordenarParaCelebracion(cantos, marcados)`: los marcados primero, sin perder el orden interno.
- `pendientesDeCelebracion(sugerencias)`: agrupa por canto+celebración y cuenta, sin duplicar.
- La receta del widget suma `celebracion` / `escena`.

## 5. Fuera de alcance

Que el miembro marque directo; marcar desde el importador de PDF; cambiar el tipo de una misa ya
creada que tenga cantos en momentos propios (se permite solo si no los tiene).
