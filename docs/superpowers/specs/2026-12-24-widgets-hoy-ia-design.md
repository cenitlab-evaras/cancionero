# Widgets de Hoy armados con IA — diseño

Estado: construido en la rama `widgets-hoy-ia` (2026-12-24).

## 1. Qué es

La pantalla Hoy (`/`) pasa a ser un tablero de widgets. Cada persona arma los suyos escribiendo en
lenguaje natural («las 5 canciones que más cantamos en Adviento»). DeepSeek convierte el texto en
una **receta**; la app valida la receta y la guarda. Abrir Hoy nunca llama a la IA.

## 2. Cambio de regla: PRD §16

Hoy el PRD §16 dice «sin IA dentro del producto: ni cliente de modelo ni claves». Pasa a decir:

> La app usa IA en un solo lugar: traducir el pedido de un widget de Hoy a una receta. El modelo es
> DeepSeek V4.1 Flash, llamado solo desde el servidor, con la clave `DEEPSEEK_API_KEY` (sin prefijo
> `NEXT_PUBLIC_`). La IA nunca consulta la base ni ve datos del coro: solo recibe el texto del
> pedido y el catálogo de piezas. Ningún otro flujo usa IA.

Se actualizan también `CLAUDE.md` (sección «Qué es») y el skill `pdf-a-cantoral`, que cita §16.

## 3. La receta

```ts
type Receta = {
  nombre: string                                   // «Más cantadas en la comunión»
  fuente: 'cantos' | 'misas' | 'favoritas' | 'lecturas'  // lecturas: las del día (Eucaristía Diaria)
  filtro: {
    momento?: string                               // solo cantos
    orden?: 'mas_cantados' | 'menos_cantados' | 'olvidados'  // solo cantos
    cuando?: 'proximas' | 'pasadas'                // solo misas
    tope?: number                                  // 1–10
  }
  forma: 'lista' | 'ranking' | 'agenda' | 'numero' | 'lecturas' // según la fuente
}
```

Las lecturas de hoy se traen con `traerLecturasDeIglesia` (la misma de H30) y se guardan en memoria del proceso por fecha: 6 h si salió bien, 10 min si falló. Cada parte muestra su cita y el texto se abre al tocarla.

**Playlist** (`proxima_misa` → `playlist`): los cantos de la misa de hoy o la próxima, en orden litúrgico; cada uno abre la lectura de esa misa (con play). **Inscripciones** (`inscripciones` → `inscripcion`): las próximas misas con «Me anoto», que guarda lo mismo que el «Voy» de Mi misa (`aporte = 'asistencia'`) con las actions de siempre.

Quedan fuera: escenas por celebración (Matrimonio, Bautizo…), porque el repertorio no tiene ese dato; ensayos y sugerencias.

- Un esquema zod (`lib/motores/widget-receta.ts`) valida la salida de la IA. Una receta inválida
  no se guarda: se muestra «No pude armarlo» con la sugerencia de reformular.
- `lib/motores/widget-datos.ts` (puro, con test) transforma las filas ya leídas en lo que pinta
  cada forma. La lectura va por `lib/datos/*` con la sesión del usuario: la RLS decide.

## 4. Datos

Tabla `widgets` (RLS en la misma migración):

| columna | tipo |
|---|---|
| id | uuid |
| coro_id | uuid (denormalizado) |
| autor_id | uuid → auth.uid() |
| receta | jsonb (validada con zod antes de escribir) |
| pedido | text (lo que escribió la persona) |
| compartido | boolean, default false |
| orden | int |
| created_at | timestamptz |

Políticas:
- select: `autor_id = auth.uid()` **o** (`compartido` y `puede_ver_coro(coro_id)`).
- insert/update/delete: `autor_id = auth.uid()` y `puede_ver_coro(coro_id)`.
- `compartido = true` solo si `es_director_de(coro_id)` (check en insert/update).

Tope diario: tabla `widget_pedidos` (autor_id, created_at) con RLS de dueño; la action cuenta las
filas del día antes de llamar a la IA. Tope: 10 pedidos por persona al día (el conteo no se
persiste, se calcula).

## 5. Flujo

1. Hoy → «+ Widget» → hoja con el cuadro de texto e ideas.
2. Server action `armarWidget(pedido)`: sesión → `puede(sujeto, 'armar_widget')` → tope diario →
   llamada a DeepSeek (prompt fijo con el catálogo, `response_format` JSON, 8 s de tiempo límite)
   → zod → devuelve la receta sin guardarla.
3. Vista previa con datos reales y chips de la receta; «Reformular» vuelve al pedido.
4. «Guardar en Hoy» → action `guardarWidget(receta)` (vuelve a validar).
5. Director: «Compartir con el coro» activa `compartido`.

Sin señal o si DeepSeek falla: aviso «No pude armarlo ahora» y Hoy sigue funcionando con los
widgets guardados. Hay widgets de fábrica (próxima misa, favoritas) para quien no arma ninguno.

## 6. Costo

~1.500 tokens por pedido → menos de US$0,001. Con 10 pedidos diarios por persona y 30 personas, el
techo es menos de US$9 al mes; el uso real será muy menor.

## 7. Verificación

- Tests de `widget-receta` (recetas válidas, claves ajenas a la fuente, tope fuera de rango) y de
  `widget-datos`.
- Casos nuevos en `verificar-rls.ts`: miembro no ve el widget privado de otro; ve el compartido del
  director; miembro no puede marcar `compartido`; ajeno no ve nada.
- La IA se prueba con un doble en los tests; una prueba manual en local con la clave real.
- App corriendo a 360 px sin scroll horizontal.

## 8. Fuera de alcance

Arrastrar para reordenar (primera versión: subir/bajar), widgets que mezclen dos fuentes, IA en
cualquier otra pantalla.
