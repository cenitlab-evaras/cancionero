# Aviso por WhatsApp al descartar una solicitud — diseño corto

Fecha: 2026-12-22 · Aprobado por el dueño · Cierra el punto «Abierto» de
`2026-12-20-qr-bot-solicitudes-design.md` (si al descartar el bot le escribe).

## Para qué

Quien llegó por el QR y fue descartado no debe quedar esperando una respuesta
que no llegará. El admin decide al descartar si se le avisa.

## Enfoques considerados

- **A · Avisar solo dentro de las 24 h de WhatsApp (elegido).** Texto libre por
  el número de Mod Journey mientras la ventana de servicio esté abierta;
  después, el admin le escribe desde su propio WhatsApp con el texto listo.
  Funciona hoy, sin depender de Meta.
- B · Además una plantilla `cancionero_descartada` para después de 24 h.
  Descartado: otra aprobación de Meta pendiente para un caso de borde.

## Comportamiento (pasado por impeccable · shape)

- En el panel «Descartar» de la ficha (`acciones-solicitud.tsx`):
  - **Dentro de 24 h** desde el último mensaje de la persona
    (`bot_conversacion.updated_at`): casilla **«Avisarle por WhatsApp · hasta
    las HH:MM»**, marcada por defecto, fila entera tocable (≥ 44 px). Debajo,
    el **texto exacto** que se enviará, en tenue, con el nombre puesto.
  - **Pasadas 24 h:** sin casilla. Línea «Pasaron más de 24 h desde su último
    mensaje; WhatsApp ya no deja escribirle desde aquí» y enlace-botón
    **«Escribirle desde mi WhatsApp»** (`https://wa.me/<telefono>?text=…`), que
    abre el WhatsApp personal del admin con el mismo texto. No usa el número de
    Mod Journey (anti-objetivo: que el bot inmobiliario hable con alguien del
    Cancionero).
  - La explicación del panel deja de decir siempre «No se le avisa a la
    persona»: depende de la casilla. La confirmación también:
    «¿Descartar la solicitud de X? Le escribiremos por WhatsApp.» /
    «… No se le avisará.»
- **Resultado:**
  - Enviado: «Solicitud descartada. Le avisamos por WhatsApp.»
  - Falló el envío (o la ventana venció entre que se abrió la página y se
    confirmó): «Solicitud descartada. No se pudo avisarle por WhatsApp.» en
    acento, con el botón «Escribirle desde mi WhatsApp». **El descarte no
    depende del aviso.**
  - Ficha resuelta: «Descartada … · avisada por WhatsApp» o «· sin aviso».

## Texto (aprobado)

> Hola {nombre}, gracias por escribirnos 🙏 Por ahora no podemos sumarte al
> Cancionero. Si más adelante quieres intentarlo, escanea el código QR de nuevo.

No invita a responder: una respuesta caería en el bot del Cancionero (dentro de
la gracia) o en el bot de Mod Journey (fuera de ella). Escanear el QR de nuevo
empieza una conversación nueva, como ya hace el bot.

## Cómo se envía

- El Cancionero (server action `descartarSolicitud`) llama a un endpoint nuevo
  de crm-mj, `POST {CRM_MJ_URL}/api/cancionero/avisar`, con
  `{ telefono, texto }` firmado con HMAC `x-cancionero-firma`
  (`CANCIONERO_BOT_SECRETO`, el mismo del bot).
- crm-mj valida la firma y envía con `enviarWhatsApp` (función existente).
  Responde `{ ok }`. No toca `leads_mj` ni el desvío.
- La ventana de 24 h la decide el Cancionero con un **motor puro con test**
  (`ahora` entra como parámetro); crm-mj no la vuelve a calcular: si Meta
  rechaza, devuelve error y el Cancionero lo informa.
- Se registra en `solicitud` si se avisó (columna nueva, p. ej.
  `aviso_descarte_at timestamptz null`; nombre final del builder). Migración
  con RLS ya activa en la tabla; sin derivados persistidos más allá del hecho.
- Variable nueva en el Cancionero: `CRM_MJ_URL` (p. ej.
  `https://crm.modjourney.cl`; valor real a confirmar en Dokploy de crm-mj).

## Fuera de alcance

- Plantilla de Meta para después de 24 h.
- Avisar al aprobar (eso ya lo hace la invitación por correo).

## Queda para el builder

Nombres de archivos, columna y helpers; orden de despliegue (crm-mj primero: sin
el endpoint, el Cancionero ve un error de red y cae al estado «no se pudo
avisar», que ya está previsto).

## Después del aviso (decisión del dueño, 22-12-2026)

Si la persona responde al aviso (un «Gracias»), el bot no vuelve a abrir las preguntas: durante
7 días desde el descarte (`solicitud.resuelta_en`) contesta una sola frase de cierre
(`GUION.trasDescarte`). Volver a escanear el QR sí empieza de nuevo, como dice el aviso. Pasados
los 7 días, un mensaje cualquiera empieza una conversación nueva. La regla es el motor puro
`sinConversacion` (`lib/motores/aviso-descarte.ts`). Del lado de crm-mj, `/api/cancionero/avisar`
solo escribe a teléfonos con desvío al Cancionero vigente (403 si no).
