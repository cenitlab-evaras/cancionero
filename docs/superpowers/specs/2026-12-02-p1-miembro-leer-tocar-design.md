# P1 del miembro: cantar o cantar + instrumento, y volver al origen — brief

**2026-12-02** · Cantoral · shape del P1 elegido en la crítica UX.

## Trabajo y audiencia

El miembro del coro —guitarra, voz, a veces teclado— entra de pie, con una mano
libre, en la luz baja de la iglesia. Puede llegar por «Mi misa» o por «Tus
favoritas». Necesita dos cosas según lo que vaya a hacer: letra grande si solo
lee, cifrado y tono si toca; y volver exactamente al lugar de donde vino.

## Resultado y prueba

- Al primer ingreso, una pregunta breve: **Cantar** o **Cantar + instrumento**.
  Queda guardada.
- La lectura simple ya **no apaga los acordes por ser simple**: muestra cifrado
  y tono si la persona eligió Cantar + instrumento, y letra sin acordes si
  eligió Cantar.
- El ← de la lectura vuelve al origen (`Tus favoritas`, `Misas`, etc.), no
  siempre al catálogo.
- Prueba: Playwright a 360 px con miembro en Cantar y en Cantar + instrumento;
  volver desde Favoritas aterriza en Favoritas; tests puros de la regla de acordes.

## Dirección elegida

- **La tarea es la preferencia de acordes.** No se inventa un segundo estado:
  Cantar guarda `mostrar_acordes = false`; Cantar + instrumento,
  `mostrar_acordes = true`. Ambos
  dejan `modo = 'simple'` para conservar la superficie simple. «Ver la app
  completa» sigue guardando `modo = 'normal'`.
- **Una regla pura nueva** en `lib/motores/modo.ts`: en lectura, los acordes
  dependen de la preferencia guardada, no del modo; probada en su `.test.ts`.
- **Cambio desde Mi perfil:** un control «Cantar» para miembros, con la
  misma acción de preferencia propia (RLS decide).
- **Retorno con origen:** `?desde=` validado contra una lista corta
  (`favoritas`, `misas`, `historial`, `sugerencias`); texto y destino del ←
  cambian con el origen; sin `desde`, cae en «Volver a las canciones».

## Alcance y límites

**Entra:** tarjeta de tarea en Mi misa, control en Mi perfil, regla de acordes
en la lectura simple, tono visible con acordes, retorno con origen desde
Favoritas (y demás orígenes listados), tests y verificación.

**No entra:** cambiar la barra del miembro, el admin, el orden de «Más», el
lugar de Favoritas, ni redirigir `/repertorio`, `/historial` y `/sugerencias`
en modo simple. Eso es la tanda siguiente.

## Estados

- Primer ingreso (sin `modo` guardado): se muestra la tarjeta.
- Miembro que ya eligió: no se repite la tarjeta; cambia en Mi perfil.
- Miembro con `mostrar_acordes` guardado en false: lectura sin acordes.
- Director/admin: no ven la tarjeta ni el control; su lectura no cambia.
- `desde` inválido o ausente: «Volver a las canciones».

## Interacción

```text
Mi misa (primer ingreso)
┌──────────────────────────────────┐
│ ¿Cómo vas a cantar?              │
│ Cantar → letra grande, sin acordes│
│ Cantar + instrumento → cifrado y tono│
│ Ver la app completa               │
└──────────────────────────────────┘

Lectura (miembro que eligió Cantar + instrumento)
┌──────────────────────────────────┐
│ ← Volver a tus favoritas         │
│ DO   SOL   LAm                    │
│ letra con acordes…                │
│ [Tono E] [Aa] [auto] [Siguiente]  │
└──────────────────────────────────┘
```

La manija conserva el tono cuando hay acordes, en simple y en normal. En
simple no se agrega el interruptor de acordes: la tarea se cambia en Mi perfil.

## Llamadas mías (a revisar)

- Reutilizar `mostrar_acordes` en vez de una columna nueva: evita migración y
  mantiene una sola fuente de «acordes sí/no».
- El primer ingreso deja `modo = 'simple'` en ambas tareas; la diferencia es el
  cifrado, no la densidad de la app.
- El control de Mi perfil se muestra solo a miembros (`rolLocal = 'miembro'`).
