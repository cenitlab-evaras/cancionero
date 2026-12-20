# QR → bot de WhatsApp → solicitudes — diseño

**2026-12-20** · Cancionero (repo `app/`) + un desvío pequeño en `crm-mj`
(`/System/Volumes/Data/www/cenitlab/apps/crm-mj`) · brainstorming con el dueño.

## Intención

El dueño quiere hacer crecer el Cancionero de a una persona, con control. Le
entrega a alguien un **código QR**; esa persona lo escanea, conversa por
**WhatsApp** con un bot que la perfila, y al terminar **al dueño le llega un
WhatsApp** con el resumen. Desde el Cancionero decide qué hacer: **crear un coro
nuevo** con esa persona de director (sin parroquia si no la dio) o **sumarla
como miembro** de un coro existente.

La expansión empieza por **su propio coro** (Coro San José de la Familia, hoy
el único en producción y con él como único integrante): el primer uso real es
«sumar como miembro a San José».

Es el paso 2 de 3 acordados: (1) limpieza de producción — hecha el
2026-12-20; (2) **este diseño**; (3) CRM «Crecimiento» (embudo por origen,
salud de cada coro, métricas por mes), que se apoya en las solicitudes de acá.

## Objetivos

1. Un QR impreso abre WhatsApp con un mensaje ya escrito que identifica el
   **origen** (qué QR fue).
2. Un bot de **preguntas fijas y cálidas, con opciones numeradas, sin IA**
   perfila a la persona.
3. Al terminar queda una **solicitud** en el Cancionero y el dueño recibe un
   **aviso por WhatsApp** con un enlace a ella.
4. El admin aprueba eligiendo **cada vez**: coro nuevo + invitar director, o
   invitar miembro a un coro existente; o descarta.
5. Todo trazable: origen, respuestas, quién aprobó, qué se creó, cuándo.

## No objetivos

- El CRM «Crecimiento» completo (paso 3). Acá solo la bandeja de solicitudes.
- IA dentro del producto (PRD §16): el bot no llama a ningún modelo.
- Auto-registro: el bot **no crea cuentas ni coros**. Nada existe hasta que el
  admin aprueba, y el acceso sigue entrando por las invitaciones por correo.
- Botones nativos de WhatsApp, listas interactivas o multimedia.
- Un número de WhatsApp propio (se usa el de Mod Journey; ver Restricciones).

## Anti-objetivos (sería un fracaso aunque funcione)

- Que un lead del Cancionero aparezca en el CRM de Mod Journey (`leads_mj`), o
  que el bot inmobiliario conteste a alguien que vino por el QR del Cancionero.
- Que el desvío rompa o haga más lento el bot de Mod Journey para sus clientes.
- Que alguien entre al Cancionero sin que el dueño lo haya aprobado.

## Decisiones del dueño

- **Canal:** WhatsApp, con el **número de Mod Journey**.
- **Dónde vive el bot:** en **rutas del Cancionero**; `crm-mj` solo desvía.
- **Tono:** preguntas fijas, cálidas, opciones numeradas; sin IA.
- **Qué pregunta:** quién es y su rol; su coro; cómo llegó.
- **Aviso al dueño:** por WhatsApp (plantilla aprobada por Meta).
- **Al aprobar:** elige cada vez entre coro nuevo + director o miembro de un
  coro existente.
- **CRM de crecimiento:** dentro del Cancionero, solo admin (paso 3).

## Restricciones encontradas

- **Un número de WhatsApp tiene un solo webhook**, y hoy es
  `crm-mj/app/src/app/api/whatsapp/route.ts`. Todo mensaje entra por ahí.
- **Solo el primer mensaje trae el código.** Los siguientes del mismo teléfono
  llegan sin él: `crm-mj` tiene que recordar que ese teléfono conversa con el
  Cancionero.
- El webhook de `crm-mj` **ignora los teléfonos del equipo**
  (`contactos_perfil`) y crea un lead para cualquier número desconocido. El
  desvío tiene que correr **antes** de ambas cosas; si no, el dueño no puede
  probar su propio QR y cada persona del Cancionero crearía un lead de Mod
  Journey.
- WhatsApp no deja que el bot escriba primero: la persona inicia (el QR lo
  resuelve). Fuera de la ventana de 24 h solo se puede escribir con plantilla:
  el aviso al dueño **es** una plantilla, así que no depende de la ventana.
- `invitarMiembro` hoy exige ser **director del coro** (`solo_director`). El
  admin aprobando a un miembro para un coro que no dirige necesita su propio
  camino (ver Aprobación).
- El repo `app/` es público: el secreto compartido y el token de Meta nunca se
  versionan.

## Approaches

Consideradas:

- **A · Bot de Mod Journey tal cual** (formulario nuevo en `crm-mj`, el lead
  cae en `leads_mj`). Descartada por el dueño: mezcla marcas y bases.
- **B · Bot guiado en el navegador** (`/q/<código>` → página de chat del
  Cancionero). Descartada: el dueño quiere que la conversación sea por
  WhatsApp.
- **C · Número de WhatsApp propio de Cenit Lab** con su webhook. Descartada por
  ahora: trámite con Meta y plantillas nuevas; el dueño eligió el número de MJ.
- **Elegida — Desvío en `crm-mj` + bot en el Cancionero.** `crm-mj` reconoce
  el código, recuerda el teléfono y reenvía; el Cancionero decide la siguiente
  pregunta y devuelve el texto; `crm-mj` lo envía. El Cancionero **no tiene el
  token de Meta**: un solo lugar envía por ese número.

## Diseño

### 1. El QR

- Enlace: `https://wa.me/<número MJ>?text=<mensaje>` con un mensaje como
  «Hola, quiero conocer el Cancionero 🎶 (código CANCIONERO-<ORIGEN>)».
- `<ORIGEN>` es un identificador corto en mayúsculas (`SANJOSE`,
  `JORNADA-ENE`). Un QR = un origen.
- **Orígenes como datos** en el Cancionero (tabla `origen_qr`: código, nombre,
  creado_por, activo), administrados por el admin en la bandeja, con botón para
  **descargar el PNG del QR** (lib `qrcode`, la misma que usa `crm-qr`).
- **Llamada del builder:** si el QR pasa por un enlace corto propio para contar
  escaneos que no terminan en mensaje (como `/q/<código>` de `crm-qr`). Para
  este alcance basta con contar conversaciones iniciadas.

### 2. El desvío en `crm-mj`

Al principio del bucle de mensajes, **antes** del filtro del equipo y de
`leadPorTelefono`:

1. Si el texto contiene `CANCIONERO-<ORIGEN>` → anotar el teléfono en una tabla
   propia de desvíos (`desvio_whatsapp`: telefono, destino='cancionero',
   origen, vence_en = ahora + 7 días, creado_en) y reenviar.
2. Si el teléfono tiene un desvío vigente → reenviar.
3. Si no → flujo normal de Mod Journey, sin cambios.

Reenviar = `POST <CANCIONERO_URL>/api/bot/whatsapp` con
`{ telefono, nombrePerfil, texto, idExterno, ocurridoEn, origen? }` y la
cabecera `x-cancionero-firma` (HMAC-SHA256 del cuerpo con
`CANCIONERO_BOT_SECRETO`, en ambas apps como variable de entorno). La respuesta
trae `{ responder: string[], avisarDueno?: {...}, terminado?: boolean }`.
`crm-mj` envía cada texto con `enviarWhatsApp`, la plantilla al dueño con
`enviarPlantilla`, y si `terminado` deja vencido el desvío.

Despliegue (decisión del dueño): **Claude modifica y despliega `crm-mj`**. El
desvío entra detrás del interruptor `CANCIONERO_DESVIO_ACTIVO=1`; apagado,
el webhook de Mod Journey queda exactamente como hoy, y apagarlo es la vuelta
atrás.

Reglas:

- El mensaje desviado **no** crea lead, no se guarda en las tablas de
  conversación de MJ y no pasa por el modelo ni por la pausa humana.
- Si el Cancionero no responde (timeout 5 s, error o firma inválida), `crm-mj`
  envía un texto fijo («Estamos con problemas, escríbenos en un rato 🙏») y
  registra el error en el log. **No** cae al bot de Mod Journey.
- Un desvío vence a los 7 días sin actividad (cada mensaje lo renueva). Pasado
  eso, ese teléfono vuelve a ser de Mod Journey, salvo que reenvíe el código.
- El teléfono de un miembro del equipo **sí** se desvía si trae el código o
  tiene desvío vigente (para que el dueño pruebe).
- **Envío fallido (decisión de Claude):** el Cancionero marca la conversación
  `terminada` y crea la solicitud al responder, sin esperar confirmación del
  envío. Si `crm-mj` no logra mandar el cierre o la plantilla, se pierde ese
  mensaje; la solicitud igual está en la bandeja, que es la fuente de verdad.
- Idempotencia: el Cancionero descarta un `idExterno` ya procesado (Meta
  reintenta webhooks) y responde `{ responder: [] }`.

### 3. El bot en el Cancionero

Ruta `POST /api/bot/whatsapp` (runtime Node). Valida la firma, busca o crea la
**conversación** del teléfono y avanza un paso.

**Motor puro** `lib/motores/bot-perfil.ts` (con su `.test.ts`): recibe el
guion, las respuestas guardadas y el texto nuevo; devuelve qué guardar, la
siguiente pregunta y si terminó. Sin base, sin red, sin reloj (el «ahora»
entra por parámetro). Modelo reutilizado de `crm-mj` (`Paso`/`Campo`/`Opcion`
con `soloSi`), reescrito en el Cancionero, no importado.

**Guion** (`lib/bot/guion.ts`, textos en tuteo, cálidos):

1. Saludo + nombre. («¡Hola! 🎶 Soy el asistente del Cancionero, la app de
   cantos para coros. ¿Cómo te llamas?») — texto libre; si WhatsApp trae
   nombre de perfil, se ofrece: «¿Te llamo {nombre}? 1) Sí 2) Otro nombre».
2. Rol en el coro: 1) Dirijo un coro 2) Toco un instrumento 3) Canto
   4) Todavía no estoy en un coro.
3. Si 1–3: nombre del coro (texto libre).
4. Parroquia o comunidad (texto libre; «0» = no tiene / prefiero no decir).
5. Ciudad (texto libre).
6. Integrantes: 1) Menos de 10 2) 10 a 20 3) 21 a 40 4) Más de 40.
7. Correo (texto libre, validado con zod; es por donde llegará la invitación).
8. Cómo llegó: **se salta** si el QR trae origen; si no: 1) Me lo pasó alguien
   del coro 2) Lo vi en la parroquia 3) Otro.
9. Cierre: «¡Gracias, {nombre}! Ya le avisé a Eduardo; te llegará un correo
   para entrar cuando esté listo 🙌».

Reglas del motor:

- Opción válida = `n`, `n)`, o la etiqueta exacta (sin tildes ni mayúsculas).
  Respuesta inválida → repite la pregunta con «Responde con el número 🙂», sin
  contar más de 2 reintentos seguidos (al tercero acepta texto libre y lo
  marca para revisión).
- «0» o «saltar» se aceptan solo donde la pregunta lo permite.
- Una conversación terminada que vuelve a escribir recibe: «Ya tenemos tu
  solicitud; te escribimos pronto». Si escribe el código de nuevo después de
  descartada, empieza una conversación nueva.
- Con rol 4 (no está en un coro) el guion salta 3–6.
- **Correo (llamada del builder-check, decisión de Claude):** se pide hasta
  que sea válido, sin el límite de reintentos ni el «texto libre para
  revisión»: la invitación depende de él. La solicitud solo se crea con correo
  válido.

**Al terminar:** se crea la `solicitud` y la respuesta pide `avisarDueno` con
el resumen (nombre, rol, coro, ciudad, integrantes, origen) y el enlace
`https://cantoral.cenitlab.cl/admin/solicitudes/<id>`.

### 4. Datos (migración nueva, RLS en la misma migración)

- `origen_qr` — id, codigo (único, `^[A-Z0-9-]{2,30}$`), nombre, activo,
  creado_por, created_at.
- `bot_conversacion` — id, telefono, origen_codigo (nullable), respuestas
  (jsonb, por campo), paso_actual, reintentos, estado (`en_curso` |
  `terminada` | `abandonada`), ultimo_id_externo, created_at, updated_at.
  `abandonada` se **calcula al leer** (sin actividad > 7 días), no se guarda.
  Respuestas = datos crudos del usuario, no derivados.
- `bot_mensaje_procesado` — id_externo (pk), procesado_en: la idempotencia.
- `solicitud` — id, conversacion_id, telefono, nombre, email, rol_declarado,
  coro_nombre, parroquia, ciudad, integrantes, origen_codigo, estado
  (`pendiente` | `aprobada_coro_nuevo` | `aprobada_miembro` | `descartada`),
  resuelta_por, resuelta_en, coro_id (el creado o al que se sumó),
  invitacion_id, nota.

RLS: las cuatro tablas solo las lee y escribe el **admin** (`perfiles.rol =
'admin'`). El endpoint del bot escribe con `createAdminClient()` **solo
después de validar la firma HMAC**: es la segunda excepción aprobada al uso de
la clave secreta (la primera es invitar). Casos nuevos en
`supabase/seed/verificar-rls.ts`: director, miembro y externo no ven ni
escriben ninguna de las cuatro.

Teléfonos: guardados en E.164 sin `+`, tal como llegan de Meta.

### 5. Aprobación (pantalla del admin)

- `/admin/solicitudes` — bandeja: pendientes primero; por fila nombre, rol,
  coro declarado, ciudad, integrantes, origen, hace cuánto. Pestañas Pendientes
  · Resueltas. Enlace desde «Cuentas y coros» y desde «Más» del admin, con la
  cuenta de pendientes.
- `/admin/solicitudes/[id]` — el detalle con todas las respuestas y tres
  acciones:
  - **Crear coro nuevo** — formulario precargado (nombre del coro, parroquia
    vacía si no la dio) → crea el coro y llama a la lógica de `invitarDirector`
    con el correo de la solicitud. Estado `aprobada_coro_nuevo`.
  - **Sumar como miembro** — selector de coro (por defecto el del admin si es
    único, hoy San José) → crea la invitación de **miembro** para ese coro.
    Capacidad nueva `invitar_miembro_como_admin` (admin: `true`) para que el
    admin no necesite ser director del coro; la RLS de `invitacion` ya deja
    escribir al admin. Estado `aprobada_miembro`.
  - **Descartar** — con nota opcional. Estado `descartada`. No avisa a la
    persona (llamada del dueño, ver Abierto).
- **Correo con cuenta o ya en el coro (decisión de Claude):** si el correo ya
  tiene acceso al coro elegido, la acción responde «Ya es miembro de ese coro»
  y no crea nada. Si tiene cuenta pero no acceso, se usa el camino existente de
  las invitaciones para cuentas existentes (enlace mágico); no hay excepción
  nueva a la clave secreta.
- Las tres son server actions con `obtenerSesion()` → `puede()` → zod; la
  RLS vuelve a decidir.
- `/admin/solicitudes/origenes` — lista de orígenes, crear uno, activar o
  desactivar, **descargar QR** (PNG) y copiar el enlace.

### 6. Aviso al dueño

Plantilla de Meta (categoría *utility*), nombre sugerido
`cancionero_solicitud`, enviada por `crm-mj` al teléfono del dueño
(variable `CANCIONERO_TELEFONO_DUENO` en `crm-mj`):

> Nueva solicitud en el Cancionero: {{1}} ({{2}}) del coro {{3}}, {{4}}.
> Llegó por {{5}}. Revísala aquí: {{6}}

{{1}} nombre · {{2}} rol · {{3}} coro o «sin coro» · {{4}} ciudad ·
{{5}} origen · {{6}} enlace. **El dueño la tramita** en el Business Manager de
Mod Journey (decisión del dueño). Si Meta la rechaza o la variable no está, el
aviso **cae a correo** (SMTP del Cancionero) y la solicitud igual queda en la bandeja (el aviso no es la
fuente de verdad).

## Verificación

- Motor del bot con test: cada rama del guion, opciones válidas e inválidas,
  reintentos, saltar origen, rol 4, conversación terminada que vuelve a
  escribir.
- RLS: casos nuevos en `verificar-rls.ts` y `npm run verificar:rls` en verde.
- Endpoint: firma inválida → 401; `idExterno` repetido → sin efecto.
- `crm-mj`: tests del desvío (con código, con desvío vigente, vencido, equipo
  con código, Cancionero caído) y los tests existentes del webhook en verde
  (no cambia el flujo de MJ).
- Corriendo: Playwright a 360 px de la bandeja y el detalle con las tres
  acciones (base local); una conversación completa simulada contra el endpoint
  local con un script que firma los mensajes.
- En producción, prueba de punta a punta con el teléfono del dueño y el QR
  `SANJOSE`.

## Qué queda para el builder

- Nombres finales de archivos, componentes y columnas, respetando lo de arriba.
- Diseño visual de la bandeja dentro del lenguaje Escenario (`docs/DESIGN.md`).
- Si conviene un enlace corto propio para contar escaneos (1).
- Cómo se ordenan los cambios entre los dos repos para que ninguno se rompa si
  se despliega antes que el otro (el desvío sin el endpoint debe degradar al
  texto fijo de error).

## Abierto (del dueño)

- El texto final de la plantilla de Meta y del guion (los de arriba son
  propuesta).
- Si al **descartar** el bot le escribe a la persona (dentro de 24 h es texto
  libre; después requiere otra plantilla).
