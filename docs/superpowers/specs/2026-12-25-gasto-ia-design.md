# Gasto de IA: tope y panel para el admin

Fecha: 2026-12-25 · Estado: aprobado (decisiones del dueño al final)
Pedido del dueño: «poner un tope de gasto en DeepSeek; opciones desde la app para que yo cambie,
solo admin; ver lo gastado por día, semana, mes, etc., para medir mi gasto».

## Lo que hay hoy

- La IA solo se usa en los widgets de Hoy (`lib/ia/deepseek.ts`, `app/widgets/acciones.ts`).
- Tope por persona: 10 widgets por día, fijo en un trigger de `widget_pedidos`.
- No se registra cuánto cuesta cada pedido.
- DeepSeek es prepago: cobra del saldo cargado (hoy US$ 3,31) y no se pasa de él. La API da el
  saldo (`GET /user/balance`) pero no un historial de gasto. Cada respuesta trae los tokens
  usados (`usage`: entrada con y sin caché, salida).
- Precio de `deepseek-flash` (lo que hoy atiende `deepseek-chat`), por millón de tokens:
  entrada con caché US$ 0,006 / sin caché 0,30 / salida 1,20 en hora punta (01–04 y 06–10 UTC,
  lunes a viernes) y la mitad fuera de ella.

## Propuesta

### 1. Registrar cada pedido

Tabla `ia_consumo` (RLS en la misma migración): fecha y hora, persona, coro, origen (`widget`),
modelo, tokens (entrada con caché, entrada sin caché, salida) y **costo en US$ cobrado en ese
momento**. El costo se guarda porque es el cobro de ese instante (depende de la hora punta y de
la tarifa vigente, que DeepSeek puede cambiar), no un valor que se pueda recalcular después.
Los totales por día, semana y mes se calculan al leer.

- Escribe el servidor después de cada llamada, con una función `security definer` que solo
  inserta la fila de quien pidió.
- Lee solo el admin.
- Tarifas en un motor puro `lib/motores/costo-ia.ts` (con test), con la hora punta.

### 2. Topes que el admin cambia desde la app

Tabla `ia_ajustes` (una fila, solo admin lee y escribe):

| Ajuste | Por defecto |
| --- | --- |
| IA encendida | sí |
| Tope semanal (US$, lunes a domingo, hora de Santiago) | 1,00 |
| Tope mensual (US$) | vacío = sin tope mensual |
| Tope diario (US$) | vacío = sin tope diario |
| Consultas por persona por día | 10 (lo de hoy, ahora editable) |
| Aviso al llegar al | 80 % del tope semanal |

Antes de cada llamada, el servidor revisa con una función de la base si hoy y este mes quedan
por debajo de los topes y si la IA está encendida. Si no:

- el widget dice «La IA del coro llegó a su tope de esta semana. Vuelve el lunes.» (o «de
  este mes» / «de hoy» si se ponen esos topes), y sigue funcionando todo lo que no usa IA;
- no se llama a DeepSeek: el tope es real, no un aviso.

### 3. Panel `/admin/ia` (solo admin)

- Arriba, cuatro tarjetas: **Hoy · Esta semana · Este mes · Saldo en DeepSeek** (el saldo se
  lee en vivo de la API).
- Selector de período: **Día · Semana · Mes · Año · Rango** de fechas.
- Gráfico de barras del gasto por día (o por semana/mes según el período), con la línea del tope.
- Debajo: número de pedidos, costo medio por pedido, proyección a fin de mes y «el saldo alcanza
  para ~N días al ritmo actual».
- Tabla por persona: pedidos y gasto en el período.
- Bloque «Topes»: interruptor de la IA y los cuatro ajustes, con «Guardar».
- Al 80 %: aviso en el panel y en Hoy del admin. Sin correo.

## Seguridad

- Capacidad nueva `administrar_ia` en `lib/permisos.ts` (solo rol global `admin`); la RLS de
  `ia_ajustes` e `ia_consumo` exige admin para leer y escribir, con casos en
  `supabase/seed/verificar-rls.ts`.
- La clave de DeepSeek sigue solo en el servidor; el panel nunca la muestra.

## Recomendación aparte

En platform.deepseek.com, **no actives la recarga automática**: así el saldo cargado es el tope
máximo absoluto, aunque la app fallara.

## Decisiones del dueño (2026-12-25)

1. **Tope semanal US$ 1** (corregido por el dueño: «un dólar a la semana»). Sin tope mensual ni
   diario por ahora (campos vacíos; se pueden poner después).
2. **10 consultas por día por persona**, como hoy, pero editable (el trigger de `widget_pedidos`
   deja de tener el 10 fijo: lee el ajuste).
3. **El admin no tiene límite**: no cuenta para las 5 diarias ni lo frenan los topes (sus
   pedidos sí se registran y suman en el panel). El techo absoluto sigue siendo el saldo cargado
   en DeepSeek.
4. Moneda: dólares (lo que cobra DeepSeek). Pesos queda para después si el dueño lo pide.

### Correcciones del dueño (mismo día, mandan sobre lo anterior)

- El tope principal es **US$ 1 a la semana** (lunes 00:00 a domingo 23:59, hora de Chile), no al
  mes. `ia_ajustes.tope_semanal_usd` = 1,00; el mensual y el diario quedan opcionales (vacío = sin
  tope). Al llegar: «La IA del coro llegó a su tope de esta semana. Vuelve el lunes.» El aviso es
  al 80 % del tope semanal; el panel proyecta a fin de semana y a fin de mes.
- El cupo por persona queda en **10 consultas por día** (no 5), editable desde el panel.
- El interruptor «IA encendida» apaga la IA para todos, también para el admin (es el freno de
  mano); los topes en dinero y el cupo diario no lo frenan a él.
