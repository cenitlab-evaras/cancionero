# Acordes básicos — diseño (2026-12-25)

## Por qué

El dueño: «una función de acordes básicos, solo las notas mínimas de la canción para poder tocar
en guitarra». Un guitarrista que no domina Am7, D/F# o Gsus4 tiene que poder tocar el mismo
canto con acordes que sí sabe, sin que alguien reescriba el cifrado.

## Qué

- Botón **«Básico»** en la barra de lectura de cada canto. Lo usa cualquiera, cuando lo necesita
  (no es un modo de perfil).
- Encendido, cada acorde se muestra simplificado, **en el mismo tono** (después de transponer):
  - se quitan extensiones y agregados: `7M`/`maj7`, `9`, `11`, `13`, `sus2`, `sus4`, `add9`, `6`…
    (`C7M → C`, `Gsus4 → G`, `Dadd9 → D`, `Em9 → Em`);
  - se quita el bajo: `D/F# → D`, `C/G → C`;
  - **se quedan las séptimas simples**: `G7`, `Am7`, `E7`;
  - disminuidos y aumentados pasan a menor y mayor: `Bdim`, `B°`, `Bm7b5 → Bm`; `Caug`, `C+ → C`.
  - lo que no se reconoce como acorde se deja igual.
- Los **diagramas** (tocar un acorde) muestran el básico.
- Se **recuerda por canto y por persona**, como la transposición.
- Con «Básico» encendido, **«Corregir este acorde» se apaga**: corregir un simplificado guardaría
  algo que no está en el cifrado real.

## No

- No cambia el cifrado guardado ni su historial.
- No sugiere cejilla ni cambia de tono (descartado en la conversación).
- No es una preferencia global del perfil.

## Enfoques

- **A (elegido):** motor puro `acordeBasico()` aplicado al pintar (`basico(transponer(cifrado, n))`),
  bandera `basico` en `preferencias_lectura` (donde ya vive la transposición, con su RLS).
  Te sigue en cualquier teléfono.
- B: misma función, bandera en localStorage. Sin migración, pero no sigue a la cuenta.
- C (descartado): guardar una versión simplificada del canto. Rompe «cero derivados persistidos».

## Para el constructor

- Motor `lib/motores/acorde-basico.ts` con test (tabla de casos de arriba, invariante: idempotente,
  respeta el tono, no toca lo que no es acorde). Composición con diagramas:
  `acordesDeCanto(basico(transponer(cifrado, n)))`.
- Migración: columna `basico boolean not null default false` en `preferencias_lectura`; casos en
  `verificar-rls.ts` (cada uno solo su fila).
- Acción para alternar, junto a la de transponer. La misa (`/misas/[id]/[filaId]`) usa la misma
  lectura: el botón vale ahí también.
- Lugar y forma del botón en la barra: criterio del constructor, con el lenguaje de la barra actual
  (44 px, marcado como el auto scroll encendido).
