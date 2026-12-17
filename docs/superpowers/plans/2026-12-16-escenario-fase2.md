# Escenario en la app — Fase 2 (Lectura / tocar) — Implementation Plan

**Spec:** `docs/superpowers/specs/2026-12-16-escenario-app-design.md` (§5, Fase 2)
**Base:** `main` en `96ddc97` (Fase 1 ya mergeada).

**Goal:** llevar la pantalla de Lectura/tocar al mundo Escenario para el miembro:
barra inferior delgada siempre visible con **Tono −/+**, **Aa que cicla** los presets 18/22/28
con reflow real, **Acordes** (mismo `mostrar_acordes` que Perfil) y **Siguiente con nombre**;
cabecera con **«N de M · Momento · Tono E»**; **fuente del cancionero al pie** visible sin abrir
detalles; y la lectura del miembro sin el portón `facil` (los niveles no aparecen en su lectura).
Se conservan auto-scroll, pantalla encendida, diagramas, transposición, notación, tema, edición y
permisos. No se toca el motor de cifrado.

## Global Constraints (heredadas de Fase 1)

- Motores puros en `lib/motores/` con `.test.ts` (vitest, `npm test`).
- Sin cambios de RLS, esquema ni migraciones. Se reutilizan `guardarTamanoLetra`,
  `guardarMostrarAcordes`, `guardarTransposicion` (`app/repertorio/[cantoId]/acciones.ts`) y
  `cambiarTono` (`app/misas/acciones.ts`), y `useAutoScroll`.
- Todo en español de Chile, tutear; UI y comentarios en español.
- Ningún texto <12px, controles ≥44px, foco visible global ya existente, sin scroll horizontal a 360.
- La lectura no lleva cabecera global ni barra de nav. El acorde/tono es lo único ámbar en lectura.
- No romper `facil` para director/admin ni las pruebas existentes (740 al empezar).

## Review Focus

- **Miembro en Fase 1 con lectura**: desde Buscar abre un canto y desde Mi misa → Empezar entra a la
  ejecución; en ambos ve la barra delgada con Tono −/+, Aa, Acordes y (en misa) Siguiente con nombre,
  y nunca ve la palabra «nivel»/«Fácil».
- **Aa cicla y reflowa**: 18 → 22 → 28 → 18; se guarda con `guardarTamanoLetra`; el cifrado cambia
  de tamaño sin desborde horizontal a 360 (el motor de cifrado ya reflowa por ancho).
- **Acordes**: apagar en la lectura oculta la fila de acordes y diagramas; el estado persiste al
  volver a Perfil y encender allí se refleja en la lectura (misma acción `guardarMostrarAcordes`).
- **Auto-scroll y panel**: siguen accesibles (contenedor «Controles»/botón) y el auto-scroll no se
  detiene al ocultar el panel (el panel no se desmonta).
- **Siguiente en la misa**: muestra el nombre del próximo canto y enlaza a
  `/misas/{misaId}/{siguienteId}`; en el último canto enlaza a la misa (terminar) sin nombre de canto.

## Tasks (para el implementador)

### Task 1: Motor puro `lib/motores/lectura-escenario.ts` + test

- `export function cicloTamano(actualPx: number): number` — Pequeño 18 → Regular 22 → Grande 28 →
  Pequeño 18 (normaliza con `presetDePixeles` y usa `TAMANOS`/`PIXELES` de `./tamano-letra`).
- `export function textoContextoLectura(p: { posicion?: number | null; total?: number | null; momento?: string | null; tono?: string | null }): string`
  — arma «1 de 5 · Entrada · Tono E» omitiendo las partes ausentes; `''` si no hay ninguna.
- `export function textoFuenteCanto(f: { fuenteTitulo: string | null; fuenteNumero: number | null; fuentePagina: number | null }): string`
  — `''` si no hay `fuenteTitulo`; si no: `"{titulo}, canto n.º {n}, pág. {p}."` con las partes que
  existan (mismo formato que ya usa la ficha del canto).
- TDD: test primero, verlo fallar, implementar, verde. `npx vitest run lib/motores/lectura-escenario.test.ts`.

### Task 2: Componente cliente `app/componentes/barra-lectura-escenario.tsx`

Barra inferior delgada (sticky/fixed lo pone la página), `border-t border-borde bg-fondo
pb-[env(safe-area-inset-bottom)]`, con:
- **Tono**: botón − (44×44, `aria-label="Bajar un semitono"`), valor `font-cifrado text-acorde` con
  rótulo «Tono» 12px, botón + (44×44). Usa `useOptimistic` + `guardarTransposicion` (o `cambiarTono`
  si recibe `misa={{misaId, filaId, fijado, puedeFijar}}` y `puedeFijar`), y `router.refresh()`.
  Si `puedeCambiarTono === false` (tono fijado por el director para quien no puede fijarlo): muestra
  el tono sin botones ±. Normaliza con `normalizarSemitonos`.
- **Aa**: botón 44px alto con «Aa» y el nombre del preset (`NOMBRES_TAMANO[presetDePixeles(tamano)]`);
  al tocar guarda `cicloTamano(tamano)` con `guardarTamanoLetra` (useOptimistic + refresh) y
  `aria-label` que anuncia el siguiente preset.
- **Acordes**: botón `role="switch"` `aria-checked={mostrarAcordes}` con pista marfil/apagado como el
  de Perfil (`app/mi-perfil/interruptor-acordes.tsx`), acción `guardarMostrarAcordes` + refresh.
- **Controles**: botón/`children` opcional para abrir el panel existente (manija «Controles»).
- **Siguiente** (opcional): fila `h-11` con `Siguiente` (12px tenue) + nombre (14.5px semibold) +
  flecha; `href` recibido. Si no hay `siguiente`, no se dibuja.
- Todo ≥44px; textos ≥12px; sin desborde a 360px.

### Task 3: Integrar en lectura de canto (`app/repertorio/[cantoId]/page.tsx`)

- Miembro (`sesion.sujeto.rolLocal === 'miembro'`): `const facil = false` (sin portón de nivel en
  su lectura: acordes tocables, herramientas de lectura, diagramas, «Sobre este canto»).
- Bajo el título (o en la cinta): línea de contexto `textoContextoLectura({ momento: momentos del
  canto?.join(', '), tono: tonalidadActual nombrada })` en 12px tenues.
- Al pie del cifrado (fuera de `<details>`): `textoFuenteCanto(canto)` en 12px tenues si no vacío.
- Barra Escenario en la pila inferior: reemplaza la manija/`Controles` como control principal, pero
  **conserva el panel** (`PanelLectura`) accesible desde un botón «Controles» de la nueva barra (o
  manija equivalente): el panel NO se desmonta (auto-scroll vive adentro). `Controles` se monta con
  `sinAutoScroll` y `sinTamano` para no duplicar Aa/acordes; la nueva barra llama las mismas actions.
  `SoloLetra`/Acordes de la barra usan la misma acción `guardarMostrarAcordes`.
- La página debe seguir sin cabecera global ni nav.

### Task 4: Integrar en ejecución de misa (`app/misas/[id]/[filaId]/page.tsx`)

- `const facil = sesion.sujeto.rolLocal === 'miembro' ? false : sesion.nivel === 'facil'`.
- Contexto visible: `textoContextoLectura({ posicion: paso.posicion, total: paso.total, momento:
  fila.momentoNombre, tono: tonalidadActual nombrada })` — p. ej. «1 de 5 · Entrada · Tono E».
- Fuente al pie: `textoFuenteCanto(canto)` visible si no vacío.
- Barra Escenario en el pie con Tono ± (misa={{misaId, filaId, fijado: tono.fijado, puedeFijar}}),
  Aa, Acordes y **Siguiente con nombre**: `siguiente = paso.siguiente ? { href:
  '/misas/'+misa.id+'/'+paso.siguiente, titulo: misa.cantos.find(c=>c.id===paso.siguiente)!.titulo } :
  null`; si `paso.siguiente` es null, fila «Terminar la misa» → `/misas/{misa.id}`.
- Conservar barra superior actual (volver, nombre, HojaPartes, lecturas, Ayuda), panel de controles
  (transponer/notación/tema) no desmontado, auto-scroll accesible desde «Controles»/BarraLector
  (puede conservarse `BarraLector` arriba de la barra Escenario o integrar su auto-scroll; decide
  la forma más simple que no pierda el hook `useAutoScroll`).

### Task 5: Verificación y commit

- `npm test` (≥740 + nuevos), `npm run lint`, `npm run build`.
- Playwright headless a 360×780 con Supabase local (mismo método que Fase 1: `NEXT_PUBLIC_SUPABASE_URL=
  http://localhost:3001/supabase SUPABASE_DEV_PROXY_TARGET=http://127.0.0.1:56321 npm run dev -- -p 3001`,
  login `musico@cantoral.local` con `SEED_PASSWORD` de `.env.development.local`; si no hay misa futura,
  insertar temporal en local y borrarla después): abrir canto desde `/buscar?q=jardin` y ejecución vía
  `/misas/...`; verificar barra, ciclo Aa (18→22→28), acordes on/off, siguiente con nombre, contexto,
  fuente, sin scroll horizontal, sin errores de consola, sin textos <12px en lo nuevo, objetivos ≥44px.
- Commit(s) convencionales y reporte con pasos/evidencia.
