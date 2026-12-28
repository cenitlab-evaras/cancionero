/**
 * Verificación de la RLS con SESIONES REALES — docs/PRD.md §15, pasos 3 y 6.
 *
 * No razona sobre el SQL: inicia sesión como cada usuario de la semilla y
 * compara qué filas le devuelve la base. Es el complemento del recorrido por la
 * app: si el no-vinculado recibe filas que no debería, la política está mal
 * aunque la pantalla se vea bien.
 *
 *   npm run verificar:rls
 */
import { createClient } from '@supabase/supabase-js'
import { createHash, randomBytes } from 'node:crypto'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const PASSWORD = process.env.SEED_PASSWORD!

if (!URL || !PUBLISHABLE || !PASSWORD) {
  throw new Error('Faltan variables de entorno (ver .env.example).')
}

type Resultado = { descripcion: string; ok: boolean; detalle: string }
const resultados: Resultado[] = []

function comprobar(descripcion: string, ok: boolean, detalle: string) {
  resultados.push({ descripcion, ok, detalle })
  console.log(`${ok ? '✓' : '✗'} ${descripcion} — ${detalle}`)
}

async function sesion(email: string) {
  const c = createClient(URL, PUBLISHABLE, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw new Error(`No se pudo entrar como ${email}: ${error.message}`)
  return c
}

// El link lleva un token de 32 bytes en claro; la base guarda solo su SHA-256.
// El verificador arma el hash igual que la server action: así prueba la RPC con
// el mismo valor que va a recibir en producción.
function tokenNuevo() {
  return randomBytes(32).toString('hex')
}

function hashDeToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

async function main() {
  const musico = await sesion('musico@cantoral.local')
  const ajeno = await sesion('ajeno@cantoral.local')
  const pendiente = await sesion('pendiente@cantoral.local')
  const director = await sesion('director@cantoral.local')

  // --- Acto 1: el miembro ve el repertorio de su coro -------------------------
  const { data: cantosMusico } = await musico.from('cantos').select('id, titulo')
  const { data: cantosDirector } = await director.from('cantos').select('id')
  // Contra lo que ve el DIRECTOR del mismo coro, no contra un número fijo:
  // desde H8 el repertorio crece por la app y un literal se rompe solo.
  comprobar(
    'musico@ ve el mismo repertorio que el director de su coro',
    (cantosMusico?.length ?? 0) === (cantosDirector?.length ?? -1) &&
      (cantosMusico?.length ?? 0) >= 12,
    `${cantosMusico?.length ?? 0} cantos, el director ve ${cantosDirector?.length ?? 0}`
  )

  // --- Acto 2: el ajeno ve solo el suyo (lado negativo) ----------------------
  const { data: cantosAjeno } = await ajeno.from('cantos').select('id, titulo')
  comprobar(
    'ajeno@ ve 1 canto (el del coro de control)',
    cantosAjeno?.length === 1,
    `${cantosAjeno?.length ?? 0} cantos: ${cantosAjeno?.map((c) => c.titulo).join(', ') ?? '—'}`
  )

  // --- Acto 3: el ajeno NO obtiene un canto de San José por su id ---------
  const idAjeno = cantosMusico?.[0]?.id
  const { data: fuga } = await ajeno.from('cantos').select('id').eq('id', idAjeno!)
  comprobar(
    'ajeno@ pidiendo por id un canto de San José recibe CERO filas',
    (fuga?.length ?? 0) === 0,
    `${fuga?.length ?? 0} filas`
  )

  // --- Acto 4: el no aprobado no obtiene nada (el portón) --------------------
  const { data: cantosPendiente } = await pendiente.from('cantos').select('id')
  const { data: corosPendiente } = await pendiente.from('coros').select('id')
  comprobar(
    'pendiente@ (no aprobado) no obtiene ningún canto ni coro',
    (cantosPendiente?.length ?? 0) === 0 && (corosPendiente?.length ?? 0) === 0,
    `${cantosPendiente?.length ?? 0} cantos, ${corosPendiente?.length ?? 0} coros`
  )

  // --- Escritura: el miembro no puede editar; el director sí -----------------
  const { error: errEscrituraMusico } = await musico
    .from('cantos')
    .update({ notas: 'intento de un miembro' })
    .eq('id', idAjeno!)
    .select()
  const { data: filasMusico } = await musico.from('cantos').select('notas').eq('id', idAjeno!).single()
  comprobar(
    'musico@ no puede escribir un canto (la RLS lo frena)',
    filasMusico?.notas !== 'intento de un miembro',
    errEscrituraMusico ? `error: ${errEscrituraMusico.message}` : 'cero filas afectadas, la nota no cambió'
  )

  const { data: escrituraDirector } = await director
    .from('cantos')
    .update({ notas: 'nota del director' })
    .eq('id', idAjeno!)
    .select('id')
  comprobar(
    'director@ sí puede escribir un canto de su coro',
    (escrituraDirector?.length ?? 0) === 1,
    `${escrituraDirector?.length ?? 0} filas afectadas`
  )
  // Se deja como estaba.
  await director.from('cantos').update({ notas: null }).eq('id', idAjeno!)

  // --- Catálogo global: visible para los internos aprobados -----------------
  // El catálogo pasó de 11 a 12 el 2026-11-18 (`20261118000000_momento_salida.sql`
  // agregó «Salida»). El número se actualiza, no se borra la comprobación: lo
  // que protege es que el miembro vea el catálogo global completo.
  // 2026-12-24: 12 de toda misa + 5 propios de Matrimonio y Bautizo = 17.
  const { data: momentosMusico } = await musico.from('momentos_liturgicos').select('id')
  comprobar(
    'musico@ ve los 18 momentos (catálogo global, clase D)',
    momentosMusico?.length === 18,
    `${momentosMusico?.length ?? 0} momentos`
  )

  // --- H3 · Las preferencias son privadas: nadie ve las de otro -------------
  // El id sale de la sesión, no de `perfiles`: la política deja ver los perfiles
  // del equipo, así que un `limit(1)` podría traer el de otra persona.
  const idMusico = (await musico.auth.getUser()).data.user!.id
  const idDirector = (await director.auth.getUser()).data.user!.id
  const { data: coroMusico } = await musico.from('coro_acceso').select('coro_id').limit(1).single()

  // --- Privacidad de perfiles (2026-12-22): solo tu coro ---------------------
  // Antes, cualquier cuenta aprobada leía nombre y correo de TODAS las cuentas.
  const idPerfilAjeno = (await ajeno.auth.getUser()).data.user!.id
  const idPendientePerfil = (await pendiente.auth.getUser()).data.user!.id
  const { data: perfilesMusico } = await musico.from('perfiles').select('id')
  const vistosMusico = new Set((perfilesMusico ?? []).map((p) => p.id as string))
  comprobar(
    'musico@ ve su perfil y el del director de su coro',
    vistosMusico.has(idMusico) && vistosMusico.has(idDirector),
    `${vistosMusico.size} perfiles`
  )
  comprobar(
    'musico@ NO ve el perfil (ni el correo) de ajeno@, de otro coro',
    !vistosMusico.has(idPerfilAjeno),
    vistosMusico.has(idPerfilAjeno) ? 'LO VE' : 'no lo ve'
  )
  const { data: musicoVistoPorAjeno } = await ajeno
    .from('perfiles')
    .select('email')
    .eq('id', idMusico)
  comprobar(
    'ajeno@ pidiendo por id el perfil de musico@ recibe CERO filas',
    (musicoVistoPorAjeno?.length ?? 0) === 0,
    `${musicoVistoPorAjeno?.length ?? 0} filas`
  )
  const { data: perfilesPendiente } = await pendiente.from('perfiles').select('id')
  comprobar(
    'pendiente@ (sin aprobar) solo ve su propio perfil',
    (perfilesPendiente ?? []).every((p) => p.id === idPendientePerfil),
    `${perfilesPendiente?.length ?? 0} perfiles`
  )

  const { error: errPropia } = await musico.from('preferencias_lectura').upsert(
    {
      perfil_id: idMusico,
      canto_id: idAjeno!,
      coro_id: coroMusico!.coro_id,
      transposicion: 2,
      tamano_letra: 18,
    },
    { onConflict: 'perfil_id,canto_id' }
  )

  const { data: propia } = await musico
    .from('preferencias_lectura')
    .select('transposicion')
    .eq('canto_id', idAjeno!)
  comprobar(
    'musico@ ve su propia preferencia',
    propia?.[0]?.transposicion === 2,
    errPropia ? `error al guardar: ${errPropia.message}` : `transposición ${propia?.[0]?.transposicion ?? '—'}`
  )

  // Solo la fila de musico@: el director puede tener la SUYA en ese canto (el
  // primer canto sin orden explícito cambia cuando una fila se reescribe).
  const { data: ajenaParaDirector } = await director
    .from('preferencias_lectura')
    .select('transposicion')
    .eq('canto_id', idAjeno!)
    .eq('perfil_id', idMusico)
  comprobar(
    'director@ NO ve la preferencia del miembro (ni el director ni el admin)',
    (ajenaParaDirector?.length ?? 0) === 0,
    `${ajenaParaDirector?.length ?? 0} filas`
  )

  const { error: errPrefAjena } = await musico.from('preferencias_lectura').insert({
    perfil_id: idDirector,
    canto_id: idAjeno!,
    coro_id: coroMusico!.coro_id,
    transposicion: 5,
    tamano_letra: 16,
  })
  comprobar(
    'musico@ no puede escribir la preferencia de otra persona',
    !!errPrefAjena,
    errPrefAjena ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
  )

  // --- Acordes básicos (2026-12-25) · misma fila, misma política -------------
  // Como `guardarBasico`: el upsert lleva solo `basico`, no la transposición.
  const { error: errBasico } = await musico.from('preferencias_lectura').upsert(
    {
      perfil_id: idMusico,
      canto_id: idAjeno!,
      coro_id: coroMusico!.coro_id,
      basico: true,
    },
    { onConflict: 'perfil_id,canto_id' }
  )
  const { data: conBasico } = await musico
    .from('preferencias_lectura')
    .select('transposicion, basico')
    .eq('canto_id', idAjeno!)
  comprobar(
    'musico@ guarda «Básico» en su fila sin pisar la transposición',
    conBasico?.[0]?.basico === true && conBasico?.[0]?.transposicion === 2,
    errBasico
      ? `error al guardar: ${errBasico.message}`
      : `básico ${conBasico?.[0]?.basico ?? '—'}, transposición ${conBasico?.[0]?.transposicion ?? '—'}`
  )

  const { data: basicoParaDirector } = await director
    .from('preferencias_lectura')
    .select('basico')
    .eq('perfil_id', idMusico)
  comprobar(
    'director@ NO ve el «Básico» del miembro',
    (basicoParaDirector?.length ?? 0) === 0,
    `${basicoParaDirector?.length ?? 0} filas`
  )

  const { data: basicoCambiadoPorDirector } = await director
    .from('preferencias_lectura')
    .update({ basico: false })
    .eq('perfil_id', idMusico)
    .eq('canto_id', idAjeno!)
    .select('id')
  const { data: basicoTrasDirector } = await musico
    .from('preferencias_lectura')
    .select('basico')
    .eq('canto_id', idAjeno!)
  comprobar(
    'director@ NO puede apagar el «Básico» del miembro',
    (basicoCambiadoPorDirector?.length ?? 0) === 0 && basicoTrasDirector?.[0]?.basico === true,
    `${basicoCambiadoPorDirector?.length ?? 0} filas tocadas, básico ${basicoTrasDirector?.[0]?.basico ?? '—'}`
  )

  // Como `guardarTransposicion`: el upsert lleva solo la transposición.
  await musico.from('preferencias_lectura').upsert(
    {
      perfil_id: idMusico,
      canto_id: idAjeno!,
      coro_id: coroMusico!.coro_id,
      transposicion: 3,
    },
    { onConflict: 'perfil_id,canto_id' }
  )
  const { data: trasTransponer } = await musico
    .from('preferencias_lectura')
    .select('transposicion, basico')
    .eq('canto_id', idAjeno!)
  comprobar(
    'cambiar el tono no apaga el «Básico»',
    trasTransponer?.[0]?.basico === true && trasTransponer?.[0]?.transposicion === 3,
    `básico ${trasTransponer?.[0]?.basico ?? '—'}, transposición ${trasTransponer?.[0]?.transposicion ?? '—'}`
  )

  // Se deja como estaba.
  await musico.from('preferencias_lectura').delete().eq('canto_id', idAjeno!)

  // --- H6 · Misas ----------------------------------------------------
  // Solo corren si hay una misa armada; la semilla no crea ninguna.
  const { data: misa } = await director
    .from('misas')
    .select('id, coro_id, nombre')
    .limit(1)
    .maybeSingle()

  if (!misa) {
    console.log('\n· sin misas armadas: se omiten las comprobaciones de H6')
  } else {
    const { data: veMusico } = await musico.from('misas').select('id').eq('id', misa.id)
    comprobar(
      'musico@ ve la misa de su coro',
      (veMusico?.length ?? 0) === 1,
      `${veMusico?.length ?? 0} filas`
    )

    const { data: veAjeno } = await ajeno.from('misas').select('id').eq('id', misa.id)
    comprobar(
      'ajeno@ pidiendo la misa por id recibe CERO filas',
      (veAjeno?.length ?? 0) === 0,
      `${veAjeno?.length ?? 0} filas`
    )

    const { data: vePendiente } = await pendiente.from('misas').select('id')
    comprobar(
      'pendiente@ (no aprobado) no obtiene ninguna misa',
      (vePendiente?.length ?? 0) === 0,
      `${vePendiente?.length ?? 0} filas`
    )

    const { error: errCrear } = await musico
      .from('misas')
      .insert({ coro_id: misa.coro_id, nombre: 'intento de un miembro' })
    comprobar(
      'musico@ no puede crear una misa (la RLS lo frena)',
      !!errCrear,
      errCrear ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
    )

    const { data: unMomento } = await musico.from('momentos_liturgicos').select('id').limit(1).single()
    const { error: errAgregar } = await musico.from('misa_cantos').insert({
      misa_id: misa.id,
      canto_id: idAjeno!,
      momento_id: unMomento!.id,
      orden: 999,
      coro_id: misa.coro_id,
    })
    comprobar(
      'musico@ no puede agregar un canto a la misa',
      !!errAgregar,
      errAgregar ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
    )

    const { data: antes } = await musico
      .from('misa_cantos')
      .select('id, orden')
      .eq('misa_id', misa.id)
      .order('orden')
    await musico.from('misa_cantos').delete().eq('id', antes![0]!.id)
    const { data: despues } = await musico
      .from('misa_cantos')
      .select('id')
      .eq('misa_id', misa.id)
    comprobar(
      'musico@ no puede quitar un canto de la misa',
      (despues?.length ?? 0) === (antes?.length ?? 0),
      `${antes?.length ?? 0} antes, ${despues?.length ?? 0} después`
    )

    const { data: escrituraDirector } = await director
      .from('misas')
      .update({ nombre: misa.nombre })
      .eq('id', misa.id)
      .select('id')
    comprobar(
      'director@ sí puede editar la misa de su coro',
      (escrituraDirector?.length ?? 0) === 1,
      `${escrituraDirector?.length ?? 0} filas afectadas`
    )

    // El "listo cuando" de H6: el orden que se ve es el que se guardó.
    const ordenes = (antes ?? []).map((f: { orden: number }) => f.orden)
    comprobar(
      'el orden guardado es consecutivo desde 0, sin huecos ni repetidos',
      JSON.stringify(ordenes) === JSON.stringify(ordenes.map((_, i) => i)),
      JSON.stringify(ordenes)
    )
  }

  // --- Lecturas de la misa · misa_lectura, RLS y RPC (2026-11-20) ------------
  // La tabla nueva y la RPC de guardado. La RPC es `security invoker`: el
  // delete y el insert pasan por la RLS de `misa_lectura`, y `es_director_de`
  // devuelve un error claro en vez de cero filas afectadas. Las tres sesiones
  // prueban lo mismo que la matriz de las misas: el director guarda, el coro
  // lee, el ajeno ni ve ni escribe.
  if (!misa) {
    console.log('· sin misas armadas: se omiten las comprobaciones de lecturas')
  } else {
    const parte = {
      tipo: 'primera',
      referencia: 'Isaías 55, 1-11',
      texto: 'Esto dice el Señor: vengan a mí.',
      fuente: 'manual',
    }

    // El director guarda las cuatro partes con una sola llamada; acá va una
    // sola para que el conteo sea exacto y fácil de leer.
    const { error: errGuardarDirector } = await director.rpc('guardar_lecturas', {
      p_misa_id: misa.id,
      p_partes: [parte],
    })
    const { data: lecturasDirector } = await director
      .from('misa_lectura')
      .select('id, tipo, referencia, texto')
      .eq('misa_id', misa.id)
    comprobar(
      'director@ guarda las lecturas de su misa por la RPC',
      !errGuardarDirector && lecturasDirector?.length === 1,
      errGuardarDirector
        ? `error: ${errGuardarDirector.message}`
        : `${lecturasDirector?.length ?? 0} filas`
    )

    const { data: lecturasMusico } = await musico
      .from('misa_lectura')
      .select('id, tipo, texto')
      .eq('misa_id', misa.id)
    comprobar(
      'musico@ ve la lectura de su coro',
      lecturasMusico?.[0]?.texto === parte.texto,
      `${lecturasMusico?.length ?? 0} filas · ${lecturasMusico?.[0]?.tipo ?? '—'}`
    )

    // La RPC también se prueba por acción directa: los predicados de la tabla
    // podrían dejar pasar un delete vacío silencioso; lo que tiene que pasar es
    // un error.
    const { error: errGuardarMusico } = await musico.rpc('guardar_lecturas', {
      p_misa_id: misa.id,
      p_partes: [{ tipo: 'salmo', texto: 'intento de un miembro' }],
    })
    const { data: lecturasTrasMusico } = await director
      .from('misa_lectura')
      .select('tipo')
      .eq('misa_id', misa.id)
    comprobar(
      'musico@ no puede guardar lecturas: la RPC le responde «No tienes permiso»',
      errGuardarMusico?.message === 'No tienes permiso' &&
        (lecturasTrasMusico ?? []).every((l) => l.tipo !== 'salmo'),
      errGuardarMusico ? `la RPC falló: ${errGuardarMusico.message}` : 'LA RPC NO FALLÓ: falta el permiso'
    )

    const { data: lecturasAjeno } = await ajeno.from('misa_lectura').select('id')
    comprobar(
      'ajeno@ no ve ninguna lectura de San José',
      (lecturasAjeno?.length ?? 0) === 0,
      `${lecturasAjeno?.length ?? 0} filas`
    )

    // Para el ajeno la misa ni siquiera existe: la RLS filtra el `select` de la
    // RPC y esta corta con «La misa no existe». Falla igual, que es lo que
    // importa.
    const { error: errGuardarAjeno } = await ajeno.rpc('guardar_lecturas', {
      p_misa_id: misa.id,
      p_partes: [{ tipo: 'primera', texto: 'intento de un ajeno' }],
    })
    comprobar(
      'ajeno@ no puede guardar lecturas: su RPC falla',
      !!errGuardarAjeno,
      errGuardarAjeno ? `la RPC falló: ${errGuardarAjeno.message}` : 'LA RPC NO FALLÓ: la política está mal'
    )

    // La nota de una sugerencia: solo con misa y hasta 280 caracteres. El check
    // es la última línea, no el formulario — la prueba va por acción directa.
    // Se busca un par canto/momento que este perfil no haya usado, para que un
    // rechazo inesperado no pueda confundirse con el índice único.
    const { data: usadas } = await musico
      .from('sugerencia')
      .select('canto_id, momento_id')
      .eq('perfil_id', idMusico)
    const par = (cantosMusico ?? [])
      .flatMap((c) =>
        (momentosMusico ?? []).map((m) => ({ canto_id: c.id as string, momento_id: m.id as string }))
      )
      .find((p) => !(usadas ?? []).some((u) => u.canto_id === p.canto_id && u.momento_id === p.momento_id))

    if (!par) {
      comprobar(
        'una sugerencia con misa y nota se acepta',
        false,
        'NO SE PUDO PROBAR: no quedó un par canto/momento libre para el miembro'
      )
    } else {
      const baseNota = {
        perfil_id: idMusico,
        canto_id: par.canto_id,
        momento_id: par.momento_id,
        coro_id: misa.coro_id,
      }

      const { error: errNotaGeneral } = await musico
        .from('sugerencia')
        .insert({ ...baseNota, misa_id: null, nota: 'Un porqué sin misa' })
      comprobar(
        'una sugerencia general con nota la rechaza el check de la base',
        errNotaGeneral?.code === '23514',
        errNotaGeneral ? 'el check lo rechazó' : 'SE ESCRIBIÓ: falta el check'
      )

      const { data: conNota, error: errNotaMisa } = await musico
        .from('sugerencia')
        .insert({ ...baseNota, misa_id: misa.id, nota: 'Porque habla del perdón.' })
        .select('nota')
        .maybeSingle()
      comprobar(
        'una sugerencia con misa y nota de hasta 280 caracteres se acepta',
        conNota?.nota === 'Porque habla del perdón.',
        errNotaMisa ? `RECHAZADA: ${errNotaMisa.message}` : 'nota guardada'
      )

      // Se deja el coro como estaba: sin la sugerencia de prueba. El par se
      // eligió libre, así que cualquier fila que quede con estas claves es de
      // acá — también la general si el check hubiera fallado en rechazarla.
      await musico
        .from('sugerencia')
        .delete()
        .eq('perfil_id', idMusico)
        .eq('canto_id', par.canto_id)
        .eq('momento_id', par.momento_id)
    }

    // Y la misa, sin lecturas: la semilla no siembra ninguna.
    await director.from('misa_lectura').delete().eq('misa_id', misa.id)
  }

  // --- H7 · Gobernar el coro -------------------------------------------------
  const admin = await sesion('admin@cantoral.local')

  // El admin aprueba cuentas y administra coros: sigue viendo todos los perfiles.
  const { data: ajenoVistoPorAdmin } = await admin
    .from('perfiles')
    .select('id')
    .eq('id', idPerfilAjeno)
  comprobar(
    'admin@ ve el perfil de ajeno@ (otro coro)',
    (ajenoVistoPorAdmin?.length ?? 0) === 1,
    `${ajenoVistoPorAdmin?.length ?? 0} filas`
  )

  const { data: coroMusico2 } = await musico.from('coro_acceso').select('coro_id').limit(1).single()
  const coroId = coroMusico2!.coro_id
  const idPendiente = (
    await admin.from('perfiles').select('id').eq('email', 'pendiente@cantoral.local').single()
  ).data!.id

  // El miembro no gobierna: ni admite gente ni cambia roles.
  const { error: errAdmitir } = await musico
    .from('coro_acceso')
    .insert({ perfil_id: idPendiente, coro_id: coroId, rol_local: 'miembro' })
  comprobar(
    'musico@ no puede admitir a nadie al coro (la RLS lo frena)',
    !!errAdmitir,
    errAdmitir ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
  )

  const { error: errAprobar } = await musico
    .from('perfiles')
    .update({ aprobado: true })
    .eq('id', idPendiente)
  const { data: sigueSinAprobar } = await admin
    .from('perfiles')
    .select('aprobado')
    .eq('id', idPendiente)
    .single()
  comprobar(
    'musico@ no puede aprobar un perfil',
    sigueSinAprobar?.aprobado === false,
    errAprobar ? `error: ${errAprobar.message}` : 'cero filas afectadas, sigue sin aprobar'
  )

  const { error: errCoro } = await musico.from('coros').insert({ nombre: 'Coro del miembro' })
  comprobar(
    'musico@ no puede crear un coro',
    !!errCoro,
    errCoro ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
  )

  // LA PUERTA VIEJA ESTÁ CERRADA: desde las invitaciones ya no existe política
  // de INSERT en `coro_acceso`. El director no vincula perfiles existentes, ni
  // antes ni después de aprobarlos; el único alta es la RPC de la invitación.
  const { error: errVinculoDirecto } = await director
    .from('coro_acceso')
    .insert({ perfil_id: idPendiente, coro_id: coroId, rol_local: 'miembro' })
  comprobar(
    'director@ NO puede vincular a nadie directo en coro_acceso (el alta es por invitación)',
    !!errVinculoDirecto,
    errVinculoDirecto ? 'la RLS rechazó el insert' : 'SE VINCULÓ: falta cerrar el insert'
  )

  // La aprobación manual sigue existiendo como legado (§10 del diseño).
  await admin.from('perfiles').update({ aprobado: true }).eq('id', idPendiente)
  const { data: yaAprobado } = await admin
    .from('perfiles')
    .select('aprobado')
    .eq('id', idPendiente)
    .single()
  comprobar('admin@ sí puede aprobar un perfil', yaAprobado?.aprobado === true, 'aprobado')

  // Se vuelve a cerrar el portón a propósito: lo que sigue comprueba que quien
  // lo abre ahora es `aceptar_invitacion`, no un update del admin.
  await admin.from('perfiles').update({ aprobado: false }).eq('id', idPendiente)

  // --- Invitaciones (2026-11-25) ---------------------------------------------
  // El flujo completo en la base: quién crea cada invitación, que el invitado
  // no lea la tabla, que la vista pública no filtre correos ajenos y que la
  // aceptación sea la única puerta que escribe `coro_acceso`.
  const idAdmin = (await admin.auth.getUser()).data.user!.id
  const expira = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
  const emailInvitado = 'pendiente@cantoral.local'

  // Si una corrida anterior se cortó antes de limpiar, se borran las pendientes
  // de prueba para no chocar con el índice único de invitación pendiente.
  await admin
    .from('invitacion')
    .delete()
    .in('email', [
      emailInvitado,
      'invitado-miembro@cantoral.local',
      'director@cantoral.local',
      'director-prueba@cantoral.local',
      'sin-aprobar@cantoral.local',
    ])

  // 0 · Una invitación VENCIDA no sirve ni para mirar ni para aceptar. Se crea
  // con `expira_en` en el pasado y se borra enseguida para liberar el índice
  // único de pendientes del mismo email/coro.
  const hashVencido = hashDeToken(tokenNuevo())
  const { data: invitacionVencida, error: errInvitaVencida } = await director
    .from('invitacion')
    .insert({
      email: emailInvitado,
      coro_id: coroId,
      rol_local: 'miembro',
      token_hash: hashVencido,
      creada_por: idDirector,
      expira_en: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    })
    .select('id')
    .single()
  comprobar(
    'director@ crea una invitación de miembro vencida',
    !!invitacionVencida && !errInvitaVencida,
    errInvitaVencida?.message ?? '1 invitación'
  )

  const { error: errAceptaVencida } = await pendiente.rpc('aceptar_invitacion', {
    p_hash: hashVencido,
  })
  const { data: publicaVencida } = await pendiente.rpc('invitacion_publica', {
    p_hash: hashVencido,
  })
  comprobar(
    'una invitación vencida no se puede aceptar',
    !!errAceptaVencida,
    errAceptaVencida?.message ?? 'SE ACEPTÓ: falta mirar expira_en'
  )
  comprobar(
    'invitacion_publica de una invitación vencida devuelve CERO filas',
    (publicaVencida?.length ?? 0) === 0,
    `${publicaVencida?.length ?? 0} filas`
  )
  await admin.from('invitacion').delete().eq('id', invitacionVencida?.id ?? '')

  // 1 · El admin invita a un director. La invitación es desechable: sirve para
  // probar quién puede verla, editarla y borrarla, no para aceptarla.
  const { data: invitacionSoloAdmin, error: errInvitaSoloAdmin } = await admin
    .from('invitacion')
    .insert({
      email: 'director-prueba@cantoral.local',
      coro_id: coroId,
      rol_local: 'director',
      token_hash: hashDeToken(tokenNuevo()),
      creada_por: idAdmin,
      expira_en: expira,
    })
    .select('id')
    .single()
  comprobar(
    'admin@ invita a un director',
    !!invitacionSoloAdmin && !errInvitaSoloAdmin,
    errInvitaSoloAdmin?.message ?? '1 invitación'
  )

  // 2 · Un director NO invita a otro director: eso es del admin.
  const { error: errDirectorInvitaDirector } = await director.from('invitacion').insert({
    email: 'otro-director@cantoral.local',
    coro_id: coroId,
    rol_local: 'director',
    token_hash: hashDeToken(tokenNuevo()),
    creada_por: idDirector,
    expira_en: expira,
  })
  comprobar(
    'director@ NO puede invitar a un director',
    !!errDirectorInvitaDirector,
    errDirectorInvitaDirector ? 'la RLS rechazó el insert' : 'SE INVITÓ: la política está mal'
  )

  // 3 · Un director invita a un miembro en SU coro, y no en otro. Esta es la
  // invitación que después acepta `pendiente@`: el caso positivo del alta.
  const tokenMiembro = tokenNuevo()
  const hashMiembro = hashDeToken(tokenMiembro)
  const { data: invitacionMiembro, error: errInvitaMiembro } = await director
    .from('invitacion')
    .insert({
      email: emailInvitado,
      coro_id: coroId,
      rol_local: 'miembro',
      token_hash: hashMiembro,
      creada_por: idDirector,
      expira_en: expira,
    })
    .select('id')
    .single()
  comprobar(
    'director@ invita a un miembro en su coro',
    !!invitacionMiembro && !errInvitaMiembro,
    errInvitaMiembro?.message ?? '1 invitación'
  )

  // 3b · El director ve las de miembro, pero no puede convertirlas en una de
  // director: eso sería nombrar un director sin el admin.
  const { data: veSuInvitacion } = await director
    .from('invitacion')
    .select('id, rol_local')
    .eq('id', invitacionMiembro?.id ?? '')
  comprobar(
    'director@ ve las invitaciones de miembro de su coro',
    veSuInvitacion?.[0]?.rol_local === 'miembro',
    `${veSuInvitacion?.length ?? 0} filas`
  )

  const { data: promovida, error: errPromueveInvitacion } = await director
    .from('invitacion')
    .update({ rol_local: 'director' })
    .eq('id', invitacionMiembro?.id ?? '')
    .select('rol_local')
  const { data: trasPromocion } = await admin
    .from('invitacion')
    .select('rol_local')
    .eq('id', invitacionMiembro?.id ?? '')
    .single()
  comprobar(
    'director@ NO puede convertir su invitación de miembro en una de director',
    (promovida?.length ?? 0) === 0 && trasPromocion?.rol_local === 'miembro',
    errPromueveInvitacion?.message ?? `${promovida?.length ?? 0} filas afectadas`
  )

  const { data: coroAjeno } = await ajeno.from('coro_acceso').select('coro_id').limit(1).single()
  const { error: errInvitaOtroCoro } = await director.from('invitacion').insert({
    email: 'invitado-otro@cantoral.local',
    coro_id: coroAjeno!.coro_id,
    rol_local: 'miembro',
    token_hash: hashDeToken(tokenNuevo()),
    creada_por: idDirector,
    expira_en: expira,
  })
  comprobar(
    'director@ NO invita a un miembro en otro coro',
    !!errInvitaOtroCoro,
    errInvitaOtroCoro ? 'la RLS rechazó el insert' : 'SE INVITÓ: la política está mal'
  )

  // 4 · Un miembro no invita a nadie.
  const { error: errInvitaMusico } = await musico.from('invitacion').insert({
    email: 'otro-miembro@cantoral.local',
    coro_id: coroId,
    rol_local: 'miembro',
    token_hash: hashDeToken(tokenNuevo()),
    creada_por: idMusico,
    expira_en: expira,
  })
  comprobar(
    'musico@ no puede invitar a nadie',
    !!errInvitaMusico,
    errInvitaMusico ? 'la RLS rechazó el insert' : 'SE INVITÓ: la política está mal'
  )

  // 4a · Decisión del dueño 2026-12-20: el admin invita MIEMBROS a cualquier
  // coro (aprobar solicitudes del bot) sin ser director de él. Se borra al final.
  const { data: invAdminMiembro, error: errAdminMiembro } = await admin
    .from('invitacion')
    .insert({
      email: 'miembro-por-admin@cantoral.local',
      coro_id: coroAjeno!.coro_id,
      rol_local: 'miembro',
      token_hash: hashDeToken(tokenNuevo()),
      creada_por: idAdmin,
      expira_en: expira,
    })
    .select('id')
    .single()
  comprobar(
    'admin@ invita a un miembro en un coro donde no es director',
    !!invAdminMiembro && !errAdminMiembro,
    errAdminMiembro?.message ?? '1 invitación'
  )
  await admin.from('invitacion').delete().eq('id', invAdminMiembro?.id ?? '')

  // El director sigue sin poder invitar a un director (mismo caso del paso 2,
  // contra el coro ajeno: la rama nueva no le abre nada).
  const { error: errDirDirAjeno } = await director.from('invitacion').insert({
    email: 'otro-director-2@cantoral.local',
    coro_id: coroAjeno!.coro_id,
    rol_local: 'director',
    token_hash: hashDeToken(tokenNuevo()),
    creada_por: idDirector,
    expira_en: expira,
  })
  comprobar(
    'director@ sigue sin poder invitar a un director (tras ampliar invitacion_insert)',
    !!errDirDirAjeno,
    errDirDirAjeno ? 'la RLS rechazó el insert' : 'SE INVITÓ: la política está mal'
  )

  // 4b · Las invitaciones de director son del ADMIN: el director no las ve, no
  // las edita y no las borra. La invitación de prueba se creó arriba.
  const { data: veInvitacionDirector } = await director
    .from('invitacion')
    .select('id')
    .eq('id', invitacionSoloAdmin?.id ?? '')
  comprobar(
    'director@ NO ve las invitaciones de director de su coro',
    (veInvitacionDirector?.length ?? 0) === 0,
    `${veInvitacionDirector?.length ?? 0} filas`
  )

  const { data: editaInvitacionDirector, error: errEditaInvitacionDirector } = await director
    .from('invitacion')
    .update({ email: 'secuestrada@cantoral.local' })
    .eq('id', invitacionSoloAdmin?.id ?? '')
    .select('id')
  const { data: invitacionIntacta } = await admin
    .from('invitacion')
    .select('email')
    .eq('id', invitacionSoloAdmin?.id ?? '')
    .single()
  comprobar(
    'director@ NO puede editar una invitación de director',
    (editaInvitacionDirector?.length ?? 0) === 0 &&
      invitacionIntacta?.email === 'director-prueba@cantoral.local',
    errEditaInvitacionDirector?.message ?? `${editaInvitacionDirector?.length ?? 0} filas afectadas`
  )

  const { data: borraInvitacionDirector, error: errBorraInvitacionDirector } = await director
    .from('invitacion')
    .delete()
    .eq('id', invitacionSoloAdmin?.id ?? '')
    .select('id')
  const { data: sigueInvitacionDirector } = await admin
    .from('invitacion')
    .select('id')
    .eq('id', invitacionSoloAdmin?.id ?? '')
  comprobar(
    'director@ NO puede borrar una invitación de director',
    (borraInvitacionDirector?.length ?? 0) === 0 &&
      (sigueInvitacionDirector?.length ?? 0) === 1,
    errBorraInvitacionDirector?.message ?? `${borraInvitacionDirector?.length ?? 0} filas afectadas`
  )

  const { data: adminEditaInvitacion } = await admin
    .from('invitacion')
    .update({ expira_en: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString() })
    .eq('id', invitacionSoloAdmin?.id ?? '')
    .select('id')
  comprobar(
    'admin@ sí puede actualizar una invitación de director',
    (adminEditaInvitacion?.length ?? 0) === 1,
    `${adminEditaInvitacion?.length ?? 0} filas afectadas`
  )

  const { data: adminBorraInvitacion } = await admin
    .from('invitacion')
    .delete()
    .eq('id', invitacionSoloAdmin?.id ?? '')
    .select('id')
  const { data: yaNoEsta } = await admin
    .from('invitacion')
    .select('id')
    .eq('id', invitacionSoloAdmin?.id ?? '')
  comprobar(
    'admin@ sí puede borrar una invitación de director',
    (adminBorraInvitacion?.length ?? 0) === 1 && (yaNoEsta?.length ?? 0) === 0,
    `${adminBorraInvitacion?.length ?? 0} filas borradas`
  )

  // 5 · El invitado no lee la tabla: la invitación se consulta por RPC.
  const { data: invitacionesPendiente } = await pendiente.from('invitacion').select('id')
  comprobar(
    'pendiente@ (el invitado) NO lee la tabla de invitaciones',
    (invitacionesPendiente?.length ?? 0) === 0,
    `${invitacionesPendiente?.length ?? 0} filas`
  )

  // 6 · La vista pública: con el email correcto muestra el coro; con otro, nada.
  const { data: publicaPropia } = await pendiente.rpc('invitacion_publica', { p_hash: hashMiembro })
  const { data: nombreCoro } = await admin.from('coros').select('nombre').eq('id', coroId).single()
  comprobar(
    'invitacion_publica(hash) le muestra el coro al email correcto',
    publicaPropia?.[0]?.coro_nombre === nombreCoro?.nombre &&
      publicaPropia?.[0]?.rol_local === 'miembro',
    publicaPropia?.[0]
      ? `${publicaPropia[0].coro_nombre} · ${publicaPropia[0].rol_local}`
      : '0 filas'
  )

  const { data: publicaAjena } = await ajeno.rpc('invitacion_publica', { p_hash: hashMiembro })
  comprobar(
    'invitacion_publica(hash) con otro email devuelve CERO filas',
    (publicaAjena?.length ?? 0) === 0,
    `${publicaAjena?.length ?? 0} filas`
  )

  // Aceptar con el email equivocado tampoco abre la puerta.
  const { error: errAceptaAjena } = await ajeno.rpc('aceptar_invitacion', { p_hash: hashMiembro })
  comprobar(
    'ajeno@ no puede aceptar una invitación que no es de su email',
    !!errAceptaAjena,
    errAceptaAjena?.message ?? 'SE ACEPTÓ: la función no mira el email'
  )

  // 7 · Aceptar como MIEMBRO: crea el vínculo con el rol de la invitación,
  // marca la invitación y abre el portón del perfil.
  const { data: coroAceptado, error: errAceptar } = await pendiente.rpc('aceptar_invitacion', {
    p_hash: hashMiembro,
  })
  const { data: invitacionAceptada } = await admin
    .from('invitacion')
    .select('aceptada_en')
    .eq('id', invitacionMiembro?.id ?? '')
    .single()
  const { data: accesoAceptado } = await admin
    .from('coro_acceso')
    .select('rol_local')
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
    .maybeSingle()
  const { data: perfilAceptado } = await admin
    .from('perfiles')
    .select('aprobado')
    .eq('id', idPendiente)
    .single()

  comprobar(
    'aceptar_invitacion(hash) devuelve el coro y crea el coro_acceso como miembro',
    !errAceptar && coroAceptado === coroId && accesoAceptado?.rol_local === 'miembro',
    errAceptar?.message ??
      `coro ${coroAceptado === coroId ? 'correcto' : 'distinto'} · rol ${accesoAceptado?.rol_local ?? '—'}`
  )
  comprobar(
    'aceptar_invitacion marca aceptada_en y aprueba el perfil',
    !!invitacionAceptada?.aceptada_en && perfilAceptado?.aprobado === true,
    `aceptada_en ${invitacionAceptada?.aceptada_en ? 'sí' : 'NO'} · aprobado ${perfilAceptado?.aprobado ?? '—'}`
  )

  // El mismo token no se usa dos veces.
  const { error: errRepetida } = await pendiente.rpc('aceptar_invitacion', { p_hash: hashMiembro })
  comprobar(
    'el mismo token no se puede aceptar dos veces',
    !!errRepetida,
    errRepetida?.message ?? 'SE ACEPTÓ DE NUEVO: falta el control de uso único'
  )

  // Una invitación aceptada es HISTORIA: el director solo reenvía o revoca
  // pendientes. Este es el guard de `aceptada_en is null` de las políticas.
  const { data: editaAceptada } = await director
    .from('invitacion')
    .update({ expira_en: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() })
    .eq('id', invitacionMiembro?.id ?? '')
    .select('id')
  const { data: borraAceptada } = await director
    .from('invitacion')
    .delete()
    .eq('id', invitacionMiembro?.id ?? '')
    .select('id')
  const { data: sigueAceptada } = await admin
    .from('invitacion')
    .select('id')
    .eq('id', invitacionMiembro?.id ?? '')
  comprobar(
    'director@ NO puede editar ni borrar una invitación ya aceptada',
    (editaAceptada?.length ?? 0) === 0 &&
      (borraAceptada?.length ?? 0) === 0 &&
      (sigueAceptada?.length ?? 0) === 1,
    `${editaAceptada?.length ?? 0} editadas · ${borraAceptada?.length ?? 0} borradas`
  )

  // El recién llegado ve el repertorio en su siguiente entrada.
  const recienLlegado = await sesion('pendiente@cantoral.local')
  const { data: veRepertorio } = await recienLlegado.from('cantos').select('id')
  const { data: veDirector } = await director.from('cantos').select('id')
  comprobar(
    'el recién admitido ve el mismo repertorio que el director',
    (veRepertorio?.length ?? 0) === (veDirector?.length ?? -1),
    `${veRepertorio?.length ?? 0} cantos`
  )

  // 8 · El admin asciende al que ya es miembro: invitación de DIRECTOR al mismo
  // email. El upsert de la aceptación cambia el rol local a director.
  const tokenAscenso = tokenNuevo()
  const hashAscenso = hashDeToken(tokenAscenso)
  const { data: invitacionAscenso, error: errInvitaAscenso } = await admin
    .from('invitacion')
    .insert({
      email: emailInvitado,
      coro_id: coroId,
      rol_local: 'director',
      token_hash: hashAscenso,
      creada_por: idAdmin,
      expira_en: expira,
    })
    .select('id')
    .single()
  comprobar(
    'admin@ invita como director a quien ya es miembro',
    !!invitacionAscenso && !errInvitaAscenso,
    errInvitaAscenso?.message ?? '1 invitación'
  )

  const { data: coroAscendido, error: errAscenso } = await pendiente.rpc('aceptar_invitacion', {
    p_hash: hashAscenso,
  })
  const { data: accesoAscendido } = await admin
    .from('coro_acceso')
    .select('rol_local')
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
    .maybeSingle()
  comprobar(
    'aceptar una invitación de director asciende al miembro a director',
    !errAscenso && coroAscendido === coroId && accesoAscendido?.rol_local === 'director',
    errAscenso?.message ?? `rol ${accesoAscendido?.rol_local ?? '—'}`
  )

  // El upsert de la aceptación NO degrada a un director: si ya dirigía el coro
  // y acepta una invitación de miembro, conserva el rol. Se invita a sí mismo
  // —es el único director sembrado— y se comprueba que sigue dirigiendo.
  const tokenNoDegrada = tokenNuevo()
  const { data: invitacionNoDegrada, error: errInvitacionNoDegrada } = await director
    .from('invitacion')
    .insert({
      email: 'director@cantoral.local',
      coro_id: coroId,
      rol_local: 'miembro',
      token_hash: hashDeToken(tokenNoDegrada),
      creada_por: idDirector,
      expira_en: expira,
    })
    .select('id')
    .single()

  if (!invitacionNoDegrada) {
    comprobar(
      'aceptar una invitación de miembro NO degrada a un director',
      false,
      `NO SE PUDO PROBAR: ${errInvitacionNoDegrada?.message ?? 'no se creó la invitación'}`
    )
  } else {
    const { error: errAceptaNoDegrada } = await director.rpc('aceptar_invitacion', {
      p_hash: hashDeToken(tokenNoDegrada),
    })
    const { data: sigueDirector } = await admin
      .from('coro_acceso')
      .select('rol_local')
      .eq('perfil_id', idDirector)
      .eq('coro_id', coroId)
      .single()
    comprobar(
      'aceptar una invitación de miembro NO degrada a un director',
      !errAceptaNoDegrada && sigueDirector?.rol_local === 'director',
      errAceptaNoDegrada?.message ?? `rol ${sigueDirector?.rol_local ?? '—'}`
    )
    await admin.from('invitacion').delete().eq('id', invitacionNoDegrada.id)
  }

  // 9 · La aprobación se puede revocar: un director sin aprobar deja de
  // gobernar las invitaciones. Se comprueba el join a `perfiles.aprobado` que
  // ahora llevan todos los predicados de director.
  await admin.from('perfiles').update({ aprobado: false }).eq('id', idDirector)
  const { error: errInvitaRevocado } = await director.from('invitacion').insert({
    email: 'sin-aprobar@cantoral.local',
    coro_id: coroId,
    rol_local: 'miembro',
    token_hash: hashDeToken(tokenNuevo()),
    creada_por: idDirector,
    expira_en: expira,
  })
  await admin.from('perfiles').update({ aprobado: true }).eq('id', idDirector)
  comprobar(
    'un director con la aprobación revocada no puede invitar',
    !!errInvitaRevocado,
    errInvitaRevocado ? 'la RLS rechazó el insert' : 'SE INVITÓ: falta mirar perfiles.aprobado'
  )

  // 10 · Las filas de director: solo el admin las toca. El `using` del update y
  // del delete mira la fila ACTUAL, así que un director no puede degradar ni
  // borrar a otro director; el `with check` le impide lo simétrico, convertir
  // un miembro en director.
  const { data: degradadoPorDirector } = await director
    .from('coro_acceso')
    .update({ rol_local: 'miembro' })
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
    .select('rol_local')
  comprobar(
    'director@ NO puede degradar una fila de director',
    (degradadoPorDirector?.length ?? 0) === 0,
    `${degradadoPorDirector?.length ?? 0} filas afectadas`
  )

  await director
    .from('coro_acceso')
    .delete()
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
  const { data: directorSigue } = await admin
    .from('coro_acceso')
    .select('rol_local')
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
    .single()
  comprobar(
    'director@ NO puede borrar una fila de director',
    directorSigue?.rol_local === 'director',
    directorSigue?.rol_local === 'director' ? 'la fila sigue ahí' : 'SE BORRÓ: la política está mal'
  )

  const { data: ascendidoPorDirector, error: errAscensoDirector } = await director
    .from('coro_acceso')
    .update({ rol_local: 'director' })
    .eq('perfil_id', idMusico)
    .eq('coro_id', coroId)
    .select('rol_local')
  const { data: rolMusicoTrasIntento } = await admin
    .from('coro_acceso')
    .select('rol_local')
    .eq('perfil_id', idMusico)
    .eq('coro_id', coroId)
    .single()
  comprobar(
    'director@ NO puede convertir a un miembro en director (el with check lo frena)',
    (ascendidoPorDirector?.length ?? 0) === 0 && rolMusicoTrasIntento?.rol_local === 'miembro',
    errAscensoDirector?.message ?? `${ascendidoPorDirector?.length ?? 0} filas afectadas`
  )

  const { data: adminTocaDirector } = await admin
    .from('coro_acceso')
    .update({ rol_local: 'miembro' })
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
    .select('rol_local')
  const { data: adminRestaura } = await admin
    .from('coro_acceso')
    .update({ rol_local: 'director' })
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
    .select('rol_local')
  comprobar(
    'admin@ sí puede actualizar una fila de director',
    adminTocaDirector?.[0]?.rol_local === 'miembro' && adminRestaura?.[0]?.rol_local === 'director',
    `miembro → ${adminRestaura?.[0]?.rol_local ?? '—'}`
  )

  // Se deja como estaba: sin vínculo, sin invitaciones y el portón cerrado.
  const { data: borrada } = await admin
    .from('coro_acceso')
    .delete()
    .eq('perfil_id', idPendiente)
    .eq('coro_id', coroId)
    .select('id')
  comprobar(
    'admin@ sí puede borrar una fila de director',
    (borrada?.length ?? 0) === 1,
    `${borrada?.length ?? 0} filas borradas`
  )

  // Se deja como estaba: se borran TODAS las invitaciones de prueba, incluidas
  // las aceptadas (el admin puede), y el perfil vuelve a estar sin aprobar.
  await admin
    .from('invitacion')
    .delete()
    .in('email', [emailInvitado, 'director@cantoral.local', 'director-prueba@cantoral.local'])
  await admin.from('perfiles').update({ aprobado: false }).eq('id', idPendiente)

  // --- H8 · Editar el repertorio ---------------------------------------------
  const { data: coroDelMusico } = await musico.from('coro_acceso').select('coro_id').limit(1).single()

  const { error: errCrearCanto } = await musico.from('cantos').insert({
    coro_id: coroDelMusico!.coro_id,
    titulo: 'Canto del miembro',
    cifrado: '[C]No debería existir',
  })
  comprobar(
    'musico@ no puede crear un canto por acción directa',
    !!errCrearCanto,
    errCrearCanto ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
  )

  // Cargar un canto nuevo es solo del admin (capacidad `cargar_canto`): el
  // director corrige los de su coro, pero no los da de alta.
  const { data: cantoDelDirector, error: errCantoDirector } = await director
    .from('cantos')
    .insert({ coro_id: coroDelMusico!.coro_id, titulo: 'Canto del director', cifrado: '[C]No' })
    .select('id')
  comprobar(
    'director@ no puede cargar un canto nuevo (solo el admin)',
    !!errCantoDirector,
    errCantoDirector ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
  )
  const idDelDirector = errCantoDirector ? undefined : cantoDelDirector?.[0]?.id
  if (idDelDirector) await admin.from('cantos').delete().eq('id', idDelDirector)

  const { data: cantoDelAdmin, error: errCantoAdmin } = await admin
    .from('cantos')
    .insert({ coro_id: coroDelMusico!.coro_id, titulo: 'Canto del admin', cifrado: '[C]Sí' })
    .select('id')
  comprobar(
    'admin@ sí puede cargar un canto nuevo',
    !errCantoAdmin && (cantoDelAdmin?.length ?? 0) === 1,
    errCantoAdmin?.message ?? 'creado'
  )
  if ((cantoDelAdmin?.length ?? 0) > 0) {
    await admin.from('cantos').delete().eq('id', cantoDelAdmin![0]!.id)
  }

  // El director puede dar de alta un autor (H8), pero no renombrar el catálogo.
  const nombreNuevo = `Autor de prueba ${resultados.length}`
  const { data: autorNuevo, error: errAutor } = await director
    .from('autores')
    .insert({ nombre: nombreNuevo })
    .select('id')
  comprobar(
    'director@ sí puede dar de alta un autor (H8)',
    (autorNuevo?.length ?? 0) === 1,
    errAutor ? `error: ${errAutor.message}` : '1 fila'
  )

  const { data: renombrado } = await director
    .from('autores')
    .update({ nombre: 'Renombrado por el director' })
    .eq('id', autorNuevo![0].id)
    .select('id')
  comprobar(
    'director@ NO puede renombrar un autor: el catálogo es de la instalación',
    (renombrado?.length ?? 0) === 0,
    `${renombrado?.length ?? 0} filas afectadas`
  )

  const { error: errAutorMusico } = await musico.from('autores').insert({ nombre: 'Autor del miembro' })
  comprobar(
    'musico@ no puede dar de alta un autor',
    !!errAutorMusico,
    errAutorMusico ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
  )

  // Se deja como estaba.
  await admin.from('autores').delete().eq('id', autorNuevo![0].id)

  // --- H10 · Estado del canto -------------------------------------------------
  // El estado es del CANTO, no de quien lo mira: lo mueve el director y lo ve
  // todo el coro. No hay política nueva —cae dentro de `cantos_write`— así que
  // lo que hay que comprobar es justamente eso: que la política vieja alcanza.
  const { data: estadoAntes } = await director
    .from('cantos')
    .select('estado')
    .eq('id', idAjeno!)
    .single()

  const { error: errEstadoMusico } = await musico
    .from('cantos')
    .update({ estado: 'en_ensayo' })
    .eq('id', idAjeno!)
  const { data: trasIntento } = await musico.from('cantos').select('estado').eq('id', idAjeno!).single()
  comprobar(
    'musico@ no puede cambiar el estado de un canto (la RLS lo frena)',
    trasIntento?.estado === estadoAntes?.estado,
    errEstadoMusico
      ? `error: ${errEstadoMusico.message}`
      : `cero filas afectadas, sigue en «${trasIntento?.estado}»`
  )

  const { data: estadoDirector } = await director
    .from('cantos')
    .update({ estado: 'en_ensayo' })
    .eq('id', idAjeno!)
    .select('estado')
  comprobar(
    'director@ sí puede poner un canto de su coro en ensayo',
    estadoDirector?.[0]?.estado === 'en_ensayo',
    `${estadoDirector?.length ?? 0} filas afectadas`
  )

  // El `check` de la migración es la última línea: ni el director escribe un
  // estado que no existe.
  //
  // ESTA COMPROBACIÓN CAMBIÓ DE VALOR EL 2026-09-03. H10 la escribió con
  // `archivado`, que entonces estaba fuera del dominio a propósito. Al cerrar
  // §16 ese estado pasó a ser legítimo y la comprobación empezó a fallar — hizo
  // exactamente lo que tenía que hacer: avisar de que el dominio se movió. Se
  // cambia el valor por uno que sigue sin existir, no se borra la comprobación.
  const { error: errEstadoInvalido } = await director
    .from('cantos')
    .update({ estado: 'suspendido' })
    .eq('id', idAjeno!)
  comprobar(
    'ni el director puede escribir un estado inexistente: el check lo rechaza',
    !!errEstadoInvalido,
    errEstadoInvalido ? 'la base rechazó «archivado»' : 'SE ESCRIBIÓ: falta el check'
  )

  // Se deja como estaba.
  await director.from('cantos').update({ estado: estadoAntes?.estado ?? 'listo' }).eq('id', idAjeno!)

  // --- Cejilla por canto (2026-12-25) -----------------------------------------
  // Columna nueva en `cantos`, sin política nueva: cae dentro de `cantos_update`
  // (solo el director del coro). Se comprueba que la política vieja alcanza, que
  // el check acota el rango y que cambiar la cejilla NO crea una versión del
  // cifrado (el trigger de historial dispara solo si cambia el cifrado).
  const { count: versionesAntesCejilla } = await director
    .from('canto_version')
    .select('id', { count: 'exact', head: true })
    .eq('canto_id', idAjeno!)

  const { error: errCejillaMusico } = await musico
    .from('cantos')
    .update({ cejilla: 3 })
    .eq('id', idAjeno!)
  const { data: cejillaTrasMusico } = await musico
    .from('cantos')
    .select('cejilla')
    .eq('id', idAjeno!)
    .single()
  comprobar(
    'musico@ no puede poner la cejilla de un canto (la RLS lo frena)',
    cejillaTrasMusico?.cejilla === 0,
    errCejillaMusico
      ? `error: ${errCejillaMusico.message}`
      : `cero filas afectadas, sigue en ${cejillaTrasMusico?.cejilla}`
  )

  const { data: cejillaAjeno } = await ajeno
    .from('cantos')
    .update({ cejilla: 3 })
    .eq('id', idAjeno!)
    .select('id')
  const { data: cejillaTrasAjeno } = await director
    .from('cantos')
    .select('cejilla')
    .eq('id', idAjeno!)
    .single()
  comprobar(
    'ajeno@ no puede poner la cejilla de un canto de otro coro',
    (cejillaAjeno?.length ?? 0) === 0 && cejillaTrasAjeno?.cejilla === 0,
    `${cejillaAjeno?.length ?? 0} filas afectadas, sigue en ${cejillaTrasAjeno?.cejilla}`
  )

  const { data: cejillaDirector } = await director
    .from('cantos')
    .update({ cejilla: 2 })
    .eq('id', idAjeno!)
    .select('cejilla')
  const { count: versionesTrasCejilla } = await director
    .from('canto_version')
    .select('id', { count: 'exact', head: true })
    .eq('canto_id', idAjeno!)
  comprobar(
    'director@ sí puede poner la cejilla en un canto de su coro, sin crear una versión',
    cejillaDirector?.[0]?.cejilla === 2 && versionesTrasCejilla === versionesAntesCejilla,
    `${cejillaDirector?.length ?? 0} filas, cejilla ${cejillaDirector?.[0]?.cejilla}, versiones ${versionesAntesCejilla} → ${versionesTrasCejilla}`
  )

  const { error: errCejillaFuera } = await director
    .from('cantos')
    .update({ cejilla: 8 })
    .eq('id', idAjeno!)
  comprobar(
    'ni el director puede poner la cejilla en el 8: el check lo rechaza',
    !!errCejillaFuera,
    errCejillaFuera ? 'la base rechazó 8' : 'SE ESCRIBIÓ: falta el check'
  )

  // Se deja como estaba.
  await director.from('cantos').update({ cejilla: 0 }).eq('id', idAjeno!)

  // --- Audio o video de referencia por canto (2026-12-25) ---------------------
  // Columna nueva en `cantos`, sin política nueva: la gobierna `cantos_update`
  // (solo el director del coro). El check exige https y ≤ 500; cambiar el
  // enlace no crea una versión del cifrado.
  const REFERENCIA = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  const { data: referenciaAntes } = await director
    .from('cantos')
    .select('referencia_url')
    .eq('id', idAjeno!)
    .single()
  const { count: versionesAntesReferencia } = await director
    .from('canto_version')
    .select('id', { count: 'exact', head: true })
    .eq('canto_id', idAjeno!)

  const { data: referenciaMusico } = await musico
    .from('cantos')
    .update({ referencia_url: REFERENCIA })
    .eq('id', idAjeno!)
    .select('id')
  comprobar(
    'musico@ no puede poner el enlace de referencia de un canto (la RLS lo frena)',
    (referenciaMusico?.length ?? 0) === 0,
    `${referenciaMusico?.length ?? 0} filas afectadas`
  )

  const { data: referenciaAjeno } = await ajeno
    .from('cantos')
    .update({ referencia_url: REFERENCIA })
    .eq('id', idAjeno!)
    .select('id')
  comprobar(
    'ajeno@ no puede poner el enlace de referencia de un canto de otro coro',
    (referenciaAjeno?.length ?? 0) === 0,
    `${referenciaAjeno?.length ?? 0} filas afectadas`
  )

  const { data: referenciaDirector } = await director
    .from('cantos')
    .update({ referencia_url: REFERENCIA })
    .eq('id', idAjeno!)
    .select('referencia_url')
  const { count: versionesTrasReferencia } = await director
    .from('canto_version')
    .select('id', { count: 'exact', head: true })
    .eq('canto_id', idAjeno!)
  comprobar(
    'director@ sí pone el enlace de referencia en un canto de su coro, sin crear una versión',
    referenciaDirector?.[0]?.referencia_url === REFERENCIA &&
      versionesTrasReferencia === versionesAntesReferencia,
    `${referenciaDirector?.length ?? 0} filas, versiones ${versionesAntesReferencia} → ${versionesTrasReferencia}`
  )

  const { error: errReferenciaHttp } = await director
    .from('cantos')
    .update({ referencia_url: 'http://www.youtube.com/watch?v=dQw4w9WgXcQ' })
    .eq('id', idAjeno!)
  const { error: errReferenciaLarga } = await director
    .from('cantos')
    .update({ referencia_url: 'https://ejemplo.cl/' + 'a'.repeat(500) })
    .eq('id', idAjeno!)
  comprobar(
    'ni el director guarda un enlace http ni uno de más de 500: el check los rechaza',
    !!errReferenciaHttp && !!errReferenciaLarga,
    `http: ${errReferenciaHttp ? 'rechazado' : 'SE ESCRIBIÓ'} · largo: ${errReferenciaLarga ? 'rechazado' : 'SE ESCRIBIÓ'}`
  )

  // Se deja como estaba.
  await director
    .from('cantos')
    .update({ referencia_url: referenciaAntes?.referencia_url ?? null })
    .eq('id', idAjeno!)

  // --- H11 · La preferencia de perfil es privada ------------------------------
  // Tabla nueva, política nueva: hay que comprobarla, no suponer que se hereda
  // de `preferencias_lectura` porque "se le parece".
  const { error: errPrefPerfilPropia } = await musico
    .from('preferencias_perfil')
    .upsert({ perfil_id: idMusico, mostrar_acordes: false }, { onConflict: 'perfil_id' })
  const { data: prefPropia } = await musico.from('preferencias_perfil').select('mostrar_acordes')
  comprobar(
    'musico@ guarda y ve su propia preferencia de perfil (H11)',
    prefPropia?.[0]?.mostrar_acordes === false,
    errPrefPerfilPropia ? `error: ${errPrefPerfilPropia.message}` : 'mostrar_acordes = false'
  )

  const { data: prefAjenaDirector } = await director
    .from('preferencias_perfil')
    .select('perfil_id')
    .eq('perfil_id', idMusico)
  comprobar(
    'director@ NO ve la preferencia de perfil del miembro',
    (prefAjenaDirector?.length ?? 0) === 0,
    `${prefAjenaDirector?.length ?? 0} filas`
  )

  const { data: prefAjenaAdmin } = await admin
    .from('preferencias_perfil')
    .select('perfil_id')
    .eq('perfil_id', idMusico)
  comprobar(
    'admin@ tampoco la ve: no hay excepción para el administrador',
    (prefAjenaAdmin?.length ?? 0) === 0,
    `${prefAjenaAdmin?.length ?? 0} filas`
  )

  const { error: errEscribirAjena } = await musico
    .from('preferencias_perfil')
    .upsert({ perfil_id: idDirector, mostrar_acordes: false }, { onConflict: 'perfil_id' })
  comprobar(
    'musico@ no puede apagarle los acordes a otra persona',
    !!errEscribirAjena,
    errEscribirAjena ? 'la RLS rechazó el upsert' : 'SE ESCRIBIÓ: la política está mal'
  )

  // --- Dos columnas en la lectura (2026-12-25) --------------------------------
  // Columna nueva en `preferencias_perfil`, sin política nueva: cada uno la
  // escribe en su fila y nadie más la toca. El check acota a 1 o 2.
  const { error: errColumnasPropia } = await musico
    .from('preferencias_perfil')
    .upsert({ perfil_id: idMusico, columnas: 2 }, { onConflict: 'perfil_id' })
  const { data: columnasPropia } = await musico.from('preferencias_perfil').select('columnas')
  comprobar(
    'musico@ guarda sus dos columnas de lectura',
    !errColumnasPropia && columnasPropia?.[0]?.columnas === 2,
    errColumnasPropia ? `error: ${errColumnasPropia.message}` : `columnas = ${columnasPropia?.[0]?.columnas}`
  )

  const { data: columnasDirector } = await director
    .from('preferencias_perfil')
    .update({ columnas: 1 })
    .eq('perfil_id', idMusico)
    .select('perfil_id')
  const { data: columnasTrasDirector } = await musico.from('preferencias_perfil').select('columnas')
  comprobar(
    'director@ no puede cambiarle las columnas al miembro',
    (columnasDirector?.length ?? 0) === 0 && columnasTrasDirector?.[0]?.columnas === 2,
    `${columnasDirector?.length ?? 0} filas afectadas, sigue en ${columnasTrasDirector?.[0]?.columnas}`
  )

  const { error: errColumnasFuera } = await musico
    .from('preferencias_perfil')
    .update({ columnas: 3 })
    .eq('perfil_id', idMusico)
  comprobar(
    'nadie guarda tres columnas: el check lo rechaza',
    !!errColumnasFuera,
    errColumnasFuera ? 'la base rechazó 3' : 'SE ESCRIBIÓ: falta el check'
  )

  // --- Gestos del repertorio (2026-12-27) -------------------------------------
  // Dos columnas nuevas en `preferencias_perfil`, sin política nueva: cada uno
  // elige sus gestos, nadie más los toca, y el check acota a la lista del motor.
  const { error: errGestosPropios } = await musico
    .from('preferencias_perfil')
    .upsert(
      { perfil_id: idMusico, gesto_derecha: 'compartir', gesto_izquierda: 'favorita' },
      { onConflict: 'perfil_id' }
    )
  const { data: gestosPropios } = await musico
    .from('preferencias_perfil')
    .select('gesto_derecha, gesto_izquierda')
  comprobar(
    'musico@ guarda sus gestos del repertorio',
    !errGestosPropios &&
      gestosPropios?.[0]?.gesto_derecha === 'compartir' &&
      gestosPropios?.[0]?.gesto_izquierda === 'favorita',
    errGestosPropios
      ? `error: ${errGestosPropios.message}`
      : `→ ${gestosPropios?.[0]?.gesto_derecha}, ← ${gestosPropios?.[0]?.gesto_izquierda}`
  )

  const { data: gestosDirector } = await director
    .from('preferencias_perfil')
    .update({ gesto_derecha: 'archivar' })
    .eq('perfil_id', idMusico)
    .select('perfil_id')
  const { data: gestosTrasDirector } = await musico.from('preferencias_perfil').select('gesto_derecha')
  comprobar(
    'director@ no puede cambiarle los gestos al miembro',
    (gestosDirector?.length ?? 0) === 0 && gestosTrasDirector?.[0]?.gesto_derecha === 'compartir',
    `${gestosDirector?.length ?? 0} filas afectadas, sigue en ${gestosTrasDirector?.[0]?.gesto_derecha}`
  )

  const { data: gestosAjenosAdmin } = await admin
    .from('preferencias_perfil')
    .select('gesto_derecha')
    .eq('perfil_id', idMusico)
  comprobar(
    'admin@ no ve los gestos del miembro',
    (gestosAjenosAdmin?.length ?? 0) === 0,
    `${gestosAjenosAdmin?.length ?? 0} filas`
  )

  const { error: errGestoFuera } = await musico
    .from('preferencias_perfil')
    .update({ gesto_izquierda: 'borrar_todo' })
    .eq('perfil_id', idMusico)
  comprobar(
    'nadie guarda un gesto fuera de la lista: el check lo rechaza',
    !!errGestoFuera,
    errGestoFuera ? 'la base rechazó el valor' : 'SE ESCRIBIÓ: falta el check'
  )

  // Se deja como estaba: sin fila, que es el estado por defecto (acordes a la
  // vista) y el que la app trata como "todavía nadie eligió".
  await musico.from('preferencias_perfil').delete().eq('perfil_id', idMusico)

  // ---------------------------------------------------------------------------
  // H14 · Ficha del miembro — el "listo cuando" de §17, lado seguridad.
  //
  // Lo que hay que probar acá y no en un test unitario: que la ficha sea
  // escribible por su dueño SIN abrir la puerta a escribirse el rol, y que el
  // director la lea sin que la lean los demás.
  // ---------------------------------------------------------------------------

  const { data: coroParaPerfil } = await musico
    .from('coro_acceso')
    .select('coro_id')
    .limit(1)
    .single()
  const coroSanJose = coroParaPerfil!.coro_id

  const { error: errFichaPropia } = await musico.from('ficha_miembro').upsert(
    {
      perfil_id: idMusico,
      coro_id: coroSanJose,
      tesitura: 'tenor',
      disponibilidad: 'casi_siempre',
      fecha_nacimiento: '1995-04-10',
    },
    { onConflict: 'perfil_id,coro_id' }
  )
  comprobar(
    'musico@ carga su propia ficha (H14)',
    !errFichaPropia,
    errFichaPropia ? `RECHAZADA: ${errFichaPropia.message}` : 'guardada'
  )

  const { data: fichaVistaPorDirector } = await director
    .from('ficha_miembro')
    .select('tesitura, disponibilidad, fecha_nacimiento')
    .eq('perfil_id', idMusico)
    .eq('coro_id', coroSanJose)
  comprobar(
    'director@ ve la ficha de su miembro',
    fichaVistaPorDirector?.[0]?.tesitura === 'tenor',
    `${fichaVistaPorDirector?.length ?? 0} filas · tesitura ${fichaVistaPorDirector?.[0]?.tesitura ?? '—'}`
  )

  const { data: fichaAjenaMusico } = await musico
    .from('ficha_miembro')
    .select('perfil_id')
    .eq('perfil_id', idDirector)
  comprobar(
    'musico@ NO ve la ficha de otra persona',
    (fichaAjenaMusico?.length ?? 0) === 0,
    `${fichaAjenaMusico?.length ?? 0} filas`
  )

  const { data: fichaVistaPorAjeno } = await ajeno
    .from('ficha_miembro')
    .select('perfil_id')
    .eq('coro_id', coroSanJose)
  comprobar(
    'ajeno@ no ve ninguna ficha de San José',
    (fichaVistaPorAjeno?.length ?? 0) === 0,
    `${fichaVistaPorAjeno?.length ?? 0} filas`
  )

  const { error: errFichaAjena } = await musico.from('ficha_miembro').upsert(
    { perfil_id: idDirector, coro_id: coroSanJose, tesitura: 'bajo' },
    { onConflict: 'perfil_id,coro_id' }
  )
  comprobar(
    'musico@ no puede escribir la ficha de otro',
    !!errFichaAjena,
    errFichaAjena ? 'la RLS rechazó el upsert' : 'SE ESCRIBIÓ: la política está mal'
  )

  // El punto del hito: la ficha vive en otra tabla PARA QUE escribirla no sea
  // una puerta a `rol_local`. Que siga cerrada es lo que hay que comprobar.
  const { data: ascenso } = await musico
    .from('coro_acceso')
    .update({ rol_local: 'director' })
    .eq('perfil_id', idMusico)
    .eq('coro_id', coroSanJose)
    .select('rol_local')
  comprobar(
    'musico@ sigue sin poder ascenderse a director (la ficha no abrió esa puerta)',
    (ascenso?.length ?? 0) === 0,
    (ascenso?.length ?? 0) === 0 ? 'cero filas afectadas' : 'SE ASCENDIÓ: la política está mal'
  )

  // Se deja el coro como estaba.
  await musico.from('ficha_miembro').delete().eq('perfil_id', idMusico).eq('coro_id', coroSanJose)

  // --- Acto 8: archivar un canto es del director (§16, cerrado el 2026-09-03) --
  {
    const { data: unCanto } = await director
      .from('cantos')
      .select('id, estado')
      .eq('coro_id', coroSanJose)
      .neq('estado', 'archivado')
      .limit(1)
      .single()

    const { data: archivado } = await director
      .from('cantos')
      .update({ estado: 'archivado' })
      .eq('id', unCanto!.id)
      .select('estado')
      .maybeSingle()
    comprobar(
      'director@ archiva un canto de su coro',
      archivado?.estado === 'archivado',
      archivado?.estado ?? 'no se pudo'
    )

    // El canto archivado NO desaparece de la base: sigue ahí para el historial
    // y para las misas donde se cantó. Eso es lo que separa archivar de borrar.
    const { data: sigueVivo } = await musico.from('cantos').select('id').eq('id', unCanto!.id)
    comprobar(
      'un canto archivado sigue existiendo para el coro (no es un borrado)',
      (sigueVivo?.length ?? 0) === 1,
      (sigueVivo?.length ?? 0) === 1 ? 'la fila está' : 'DESAPARECIÓ: se borró de verdad'
    )

    // Se restaura ANTES de probar al miembro: si no, el canto ya está archivado
    // por el director y la comprobación pasaría por eso, no por la RLS.
    await director.from('cantos').update({ estado: unCanto!.estado }).eq('id', unCanto!.id)

    await musico.from('cantos').update({ estado: 'archivado' }).eq('id', unCanto!.id)
    const { data: trasIntentoArchivo } = await musico
      .from('cantos')
      .select('estado')
      .eq('id', unCanto!.id)
      .single()
    comprobar(
      'musico@ no puede archivar un canto',
      trasIntentoArchivo?.estado !== 'archivado',
      trasIntentoArchivo?.estado !== 'archivado'
        ? `sigue en «${trasIntentoArchivo?.estado}»`
        : 'SE ARCHIVÓ: la política está mal'
    )

    // Un estado inventado lo frena el `check`, no la RLS: el director puede
    // escribir la columna, pero no cualquier cosa en ella.
    const { error: errBasura } = await director
      .from('cantos')
      .update({ estado: 'borrado' })
      .eq('id', unCanto!.id)
    comprobar(
      'ni el director puede inventar un estado',
      !!errBasura,
      errBasura ? 'el check de la columna lo rechazó' : 'SE ESCRIBIÓ: falta el check'
    )

    // Se deja el repertorio como estaba.
    await director.from('cantos').update({ estado: unCanto!.estado }).eq('id', unCanto!.id)
  }

  // --- Acto 9: H15 · la primera escritura del miembro en dato compartido ------
  {
    const { data: misaPropia } = await director
      .from('misas')
      .select('id')
      .eq('coro_id', coroSanJose)
      .limit(1)
      .single()

    // Se guarda lo que había para poder dejarlo igual: la semilla siembra
    // inscripciones y sus asserts cuentan, así que el verificador no puede
    // llevarse una fila por el camino.
    const { data: previa } = await musico
      .from('misa_participante')
      .select('aporte, instrumento')
      .eq('misa_id', misaPropia!.id)
      .eq('perfil_id', idMusico)
      .maybeSingle()

    const { data: inscrito } = await musico
      .from('misa_participante')
      .upsert(
        {
          misa_id: misaPropia!.id,
          perfil_id: idMusico,
          coro_id: coroSanJose,
          aporte: 'instrumental',
          instrumento: 'guitarra',
        },
        { onConflict: 'misa_id,perfil_id' }
      )
      .select('aporte')
      .maybeSingle()
    comprobar(
      'musico@ se inscribe a una misa de su coro (§19.5: escribe su propia fila)',
      inscrito?.aporte === 'instrumental',
      inscrito?.aporte ?? 'no se pudo'
    )

    // LA NOVEDAD FRENTE A H11 Y H14: acá el miembro SÍ ve lo ajeno, porque para
    // eso existe el dato — que el coro se vea a sí mismo.
    const { data: veAlDirector } = await musico
      .from('misa_participante')
      .select('perfil_id')
      .eq('misa_id', misaPropia!.id)
    comprobar(
      'musico@ ve las inscripciones de sus compañeros (a diferencia de la ficha)',
      (veAlDirector?.length ?? 0) >= 1,
      `${veAlDirector?.length ?? 0} filas visibles`
    )

    const { error: errAjena } = await musico.from('misa_participante').insert({
      misa_id: misaPropia!.id,
      perfil_id: idDirector,
      coro_id: coroSanJose,
      aporte: 'vocal',
      instrumento: null,
    })
    comprobar(
      'musico@ no puede inscribir a otra persona',
      !!errAjena,
      errAjena ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
    )

    // Ni el DIRECTOR inscribe a nadie: la inscripción es una declaración de la
    // persona sobre sí misma, y eso no es una excepción del rol.
    const { error: errDirectorInscribe } = await director.from('misa_participante').insert({
      misa_id: misaPropia!.id,
      perfil_id: idMusico,
      coro_id: coroSanJose,
      aporte: 'vocal',
      instrumento: null,
    })
    comprobar(
      'director@ tampoco puede inscribir a otro',
      !!errDirectorInscribe,
      errDirectorInscribe ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: nadie declara por nadie'
    )

    // EL AGUJERO QUE CIERRA LA FORÁNEA COMPUESTA: coro_id propio (que sí puede
    // ver) con la misa de OTRO coro. Los dos predicados de la política pasan;
    // lo único que lo frena es la integridad referencial.
    const { data: misaAjena } = await ajeno.from('misas').select('id').limit(1).maybeSingle()
    if (!misaAjena) {
      // NO se salta en silencio. Es la comprobación más importante del hito: si
      // no hay con qué correrla, el verificador tiene que decirlo y ponerse en
      // rojo, no dar 52/52 habiendo probado 51.
      comprobar(
        'musico@ no puede inscribirse a una misa de otro coro con su propio coro_id',
        false,
        'NO SE PUDO PROBAR: el coro de control no tiene ninguna misa sembrada'
      )
    } else {
      const { error: errCruzada } = await musico.from('misa_participante').insert({
        misa_id: misaAjena.id,
        perfil_id: idMusico,
        coro_id: coroSanJose,
        aporte: 'vocal',
        instrumento: null,
      })
      comprobar(
        'musico@ no puede inscribirse a una misa de otro coro con su propio coro_id',
        !!errCruzada,
        errCruzada ? 'la foránea compuesta lo rechazó' : 'SE ESCRIBIÓ: falta la foránea compuesta'
      )
    }

    // El `check` condicional de B2, del lado de la base.
    const { error: errSinInstrumento } = await musico.from('misa_participante').upsert(
      {
        misa_id: misaPropia!.id,
        perfil_id: idMusico,
        coro_id: coroSanJose,
        aporte: 'instrumental',
        instrumento: null,
      },
      { onConflict: 'misa_id,perfil_id' }
    )
    comprobar(
      'tocar sin decir qué se toca lo rechaza la base, no solo el formulario',
      !!errSinInstrumento,
      errSinInstrumento ? 'el check condicional lo rechazó' : 'SE ESCRIBIÓ: falta el check'
    )

    // 2026-11-25 · el «Voy» del modo simple: asistencia no lleva instrumento…
    const { data: asistio, error: errAsistio } = await musico
      .from('misa_participante')
      .upsert(
        {
          misa_id: misaPropia!.id,
          perfil_id: idMusico,
          coro_id: coroSanJose,
          aporte: 'asistencia',
          instrumento: null,
        },
        { onConflict: 'misa_id,perfil_id' }
      )
      .select('aporte')
      .maybeSingle()
    comprobar(
      'musico@ puede decir «Voy» sin voz ni instrumento',
      !errAsistio && asistio?.aporte === 'asistencia',
      errAsistio?.message ?? (asistio?.aporte ?? 'no se pudo')
    )

    // …y con instrumento no entra: la base lo rechaza, no solo la pantalla.
    const { error: errAsistioConInstrumento } = await musico.from('misa_participante').upsert(
      {
        misa_id: misaPropia!.id,
        perfil_id: idMusico,
        coro_id: coroSanJose,
        aporte: 'asistencia',
        instrumento: 'guitarra',
      },
      { onConflict: 'misa_id,perfil_id' }
    )
    comprobar(
      '«Voy» con instrumento lo rechaza la base',
      !!errAsistioConInstrumento,
      errAsistioConInstrumento ? 'el check condicional lo rechazó' : 'SE ESCRIBIÓ: falta el check'
    )

    const { data: veAjeno } = await ajeno
      .from('misa_participante')
      .select('perfil_id')
      .eq('misa_id', misaPropia!.id)
    comprobar(
      'ajeno@ no ve ninguna inscripción de este coro',
      (veAjeno?.length ?? 0) === 0,
      `${veAjeno?.length ?? 0} filas`
    )

    // Se deja la misa exactamente como estaba.
    if (previa) {
      await musico.from('misa_participante').upsert(
        {
          misa_id: misaPropia!.id,
          perfil_id: idMusico,
          coro_id: coroSanJose,
          aporte: previa.aporte,
          instrumento: previa.instrumento,
        },
        { onConflict: 'misa_id,perfil_id' }
      )
    } else {
      await musico
        .from('misa_participante')
        .delete()
        .eq('misa_id', misaPropia!.id)
        .eq('perfil_id', idMusico)
    }
  }

  // --- Acto 10: H17 · la segunda escritura del miembro en dato compartido -----
  {
    const { data: unCanto } = await musico
      .from('cantos')
      .select('id')
      .eq('coro_id', coroSanJose)
      .limit(1)
      .single()
    const { data: unMomento2 } = await musico
      .from('momentos_liturgicos')
      .select('id')
      .limit(1)
      .single()
    const { data: miMisa } = await director
      .from('misas')
      .select('id')
      .eq('coro_id', coroSanJose)
      .limit(1)
      .single()

    const base = {
      perfil_id: idMusico,
      canto_id: unCanto!.id,
      momento_id: unMomento2!.id,
      coro_id: coroSanJose,
    }

    await musico
      .from('sugerencia')
      .delete()
      .eq('perfil_id', idMusico)
      .eq('canto_id', unCanto!.id)
      .eq('momento_id', unMomento2!.id)

    const { data: propuesta } = await musico
      .from('sugerencia')
      .insert({ ...base, misa_id: null })
      .select('canto_id')
      .maybeSingle()
    comprobar(
      'musico@ propone un canto de su coro (§19.5, segunda escritura)',
      !!propuesta,
      propuesta ? 'la propuesta entró' : 'no se pudo'
    )

    // La misma propuesta dos veces no infla el ranking: lo frena el índice
    // único PARCIAL, que existe porque en Postgres dos NULL no son iguales y un
    // único normal habría dejado pasar infinitas propuestas generales.
    const { error: errDoble } = await musico
      .from('sugerencia')
      .insert({ ...base, misa_id: null })
    comprobar(
      'la misma propuesta general no se puede repetir (índice parcial sobre misa_id nulo)',
      !!errDoble,
      errDoble ? 'la base la rechazó' : 'SE DUPLICÓ: el índice parcial falta'
    )

    // Pero la general y la de misa SON distintas: pedir algo en general no es
    // pedirlo para el domingo. Es la consecuencia de haber pedido las dos cosas.
    const { data: paraLaMisa } = await musico
      .from('sugerencia')
      .insert({ ...base, misa_id: miMisa!.id })
      .select('misa_id')
      .maybeSingle()
    comprobar(
      'la propuesta para una misa convive con la general: son dos preguntas',
      !!paraLaMisa,
      paraLaMisa ? 'las dos filas coexisten' : 'se rechazó: el índice parcial está de más'
    )

    const { data: veDirector } = await director
      .from('sugerencia')
      .select('canto_id')
      .eq('perfil_id', idMusico)
    comprobar(
      'el coro ve las propuestas de sus compañeros, con quién las hizo',
      (veDirector?.length ?? 0) >= 1,
      `${veDirector?.length ?? 0} filas visibles`
    )

    const { error: errAjena2 } = await musico.from('sugerencia').insert({
      ...base,
      perfil_id: idDirector,
      misa_id: null,
    })
    comprobar(
      'musico@ no puede proponer en nombre de otro',
      !!errAjena2,
      errAjena2 ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
    )

    // PROPONER NO ES ASIGNAR: el límite de §19.5, comprobado en la base y no
    // solo en la pantalla.
    const { error: errAsignar } = await musico.from('misa_cantos').insert({
      misa_id: miMisa!.id,
      canto_id: unCanto!.id,
      momento_id: unMomento2!.id,
      orden: 99,
      coro_id: coroSanJose,
    })
    comprobar(
      'proponer no le abrió la puerta a asignar: el canto lo mete el director',
      !!errAsignar,
      errAsignar ? 'la RLS le rechaza misa_cantos' : 'SE ASIGNÓ: H17 abrió una puerta'
    )

    // El agujero entre coros, otra vez: canto ajeno con el coro propio.
    const { data: cantoAjeno } = await ajeno.from('cantos').select('id').limit(1).maybeSingle()
    if (!cantoAjeno) {
      comprobar(
        'musico@ no puede proponer un canto de otro coro',
        false,
        'NO SE PUDO PROBAR: el coro de control no tiene cantos'
      )
    } else {
      const { error: errCruzada2 } = await musico.from('sugerencia').insert({
        ...base,
        canto_id: cantoAjeno.id,
        misa_id: null,
      })
      comprobar(
        'musico@ no puede proponer un canto de otro coro con su propio coro_id',
        !!errCruzada2,
        errCruzada2 ? 'la foránea compuesta lo rechazó' : 'SE ESCRIBIÓ: falta la foránea compuesta'
      )
    }

    const { data: veAjeno2 } = await ajeno.from('sugerencia').select('canto_id')
    comprobar(
      'ajeno@ no ve ninguna propuesta de este coro',
      (veAjeno2?.length ?? 0) === 0,
      `${veAjeno2?.length ?? 0} filas`
    )

    const { error: errRetirarAjena } = await director
      .from('sugerencia')
      .delete()
      .eq('perfil_id', idMusico)
      .eq('canto_id', unCanto!.id)
    const { data: sigue } = await musico
      .from('sugerencia')
      .select('canto_id')
      .eq('perfil_id', idMusico)
      .eq('canto_id', unCanto!.id)
    comprobar(
      'ni el director puede retirar la propuesta de otro',
      (sigue?.length ?? 0) > 0,
      errRetirarAjena || (sigue?.length ?? 0) > 0
        ? 'las propuestas siguen ahí'
        : 'SE BORRARON: la política está mal'
    )

    // Se deja el coro como estaba: la semilla vuelve a poner las suyas.
    await musico
      .from('sugerencia')
      .delete()
      .eq('perfil_id', idMusico)
      .eq('canto_id', unCanto!.id)
      .eq('momento_id', unMomento2!.id)
  }

  // --- Acto 15: el historial del cifrado (H19-A) ----------------------------
  //
  // ES UNA CLASE DE TABLA NUEVA en este producto: la leen todos y NO LA ESCRIBE
  // NADIE. Las cuatro comprobaciones de abajo son la única prueba de que eso es
  // cierto — la matriz de `permisos.ts` no tiene siquiera una capacidad para
  // escribir acá, así que si la política estuviera floja nada en el código lo
  // delataría.
  {
    const { data: versionesMusico } = await musico
      .from('canto_version')
      .select('id, canto_id, cifrado')
    comprobar(
      'musico@ VE el historial de cambios de su coro',
      (versionesMusico?.length ?? 0) > 0,
      `${versionesMusico?.length ?? 0} versiones — el miembro tiene que poder ver que un acorde cambió`
    )

    const { data: versionesAjeno } = await ajeno.from('canto_version').select('id')
    comprobar(
      'ajeno@ no ve ninguna versión de San José',
      (versionesAjeno?.length ?? 0) === 0,
      `${versionesAjeno?.length ?? 0} filas`
    )

    const unaVersion = versionesMusico?.[0]
    if (!unaVersion) {
      comprobar(
        'el historial es de solo lectura para todos',
        false,
        'NO SE PUDO PROBAR: no hay ninguna versión sembrada'
      )
    } else {
      // El miembro no escribe.
      const { error: errInsertMiembro } = await musico.from('canto_version').insert({
        canto_id: unaVersion.canto_id,
        coro_id: (await musico.from('cantos').select('coro_id').eq('id', unaVersion.canto_id).maybeSingle()).data?.coro_id,
        cifrado: 'inventado por el miembro',
      })
      comprobar(
        'musico@ no puede fabricar una versión',
        !!errInsertMiembro,
        errInsertMiembro ? 'la RLS lo rechazó' : 'SE ESCRIBIÓ: la tabla tiene política de escritura'
      )

      // Y EL DIRECTOR TAMPOCO. Esta es la comprobación que da sentido al hito:
      // un historial que la parte interesada puede editar o borrar no es un
      // historial, es una sugerencia.
      const { error: errInsertDirector } = await director.from('canto_version').insert({
        canto_id: unaVersion.canto_id,
        coro_id: (await director.from('cantos').select('coro_id').eq('id', unaVersion.canto_id).maybeSingle()).data?.coro_id,
        cifrado: 'inventado por el director',
      })
      comprobar(
        'NI EL DIRECTOR puede fabricar una versión',
        !!errInsertDirector,
        errInsertDirector ? 'la RLS lo rechazó' : 'SE ESCRIBIÓ: el historial no es confiable'
      )

      const { error: errBorrar } = await director
        .from('canto_version')
        .delete()
        .eq('id', unaVersion.id)
      const { data: sigueAhi } = await director
        .from('canto_version')
        .select('id')
        .eq('id', unaVersion.id)
      comprobar(
        'ni el director puede borrar una versión',
        (sigueAhi?.length ?? 0) === 1,
        errBorrar || (sigueAhi?.length ?? 0) === 1
          ? 'la versión sigue ahí'
          : 'SE BORRÓ: el historial se puede reescribir'
      )

      const { error: errEditar } = await director
        .from('canto_version')
        .update({ cifrado: 'reescrito' })
        .eq('id', unaVersion.id)
      const { data: intacta } = await director
        .from('canto_version')
        .select('cifrado')
        .eq('id', unaVersion.id)
        .maybeSingle()
      comprobar(
        'ni el director puede reescribir una versión',
        intacta?.cifrado === unaVersion.cifrado,
        errEditar || intacta?.cifrado === unaVersion.cifrado
          ? 'el texto guardado no cambió'
          : 'SE REESCRIBIÓ: el historial no prueba nada'
      )

      // EL TRIGGER, que es la otra mitad del hito: el rastro no depende de que
      // la aplicación se acuerde de escribirlo.
      const { data: cantoPrueba } = await director
        .from('cantos')
        .select('id, cifrado')
        .eq('id', unaVersion.canto_id)
        .maybeSingle()
      if (cantoPrueba) {
        const original = cantoPrueba.cifrado
        // Los ids que YA estaban. Es como se limpia después: se borran los que
        // aparecieron, no los que no coinciden con una lista de fechas copiada
        // de la semilla — dos verdades que algún día se separan.
        const { data: previas } = await director
          .from('canto_version')
          .select('id')
          .eq('canto_id', cantoPrueba.id)
        const idsPrevios = new Set((previas ?? []).map((v) => v.id))
        const antes = (
          await director.from('canto_version').select('id', { count: 'exact', head: true }).eq('canto_id', cantoPrueba.id)
        ).count ?? 0

        await director
          .from('cantos')
          .update({ cifrado: `${original}\n[G]Línea de prueba de H19-A` })
          .eq('id', cantoPrueba.id)

        const { data: nueva } = await director
          .from('canto_version')
          .select('cifrado, reemplazado_por')
          .eq('canto_id', cantoPrueba.id)
          .order('reemplazado_en', { ascending: false })
          .limit(1)
          .maybeSingle()
        const despues = (
          await director.from('canto_version').select('id', { count: 'exact', head: true }).eq('canto_id', cantoPrueba.id)
        ).count ?? 0

        comprobar(
          'editar el cifrado deja una versión SOLA, con el texto anterior y quién lo cambió',
          despues === antes + 1 && nueva?.cifrado === original && !!nueva?.reemplazado_por,
          `${antes} → ${despues} versiones · texto anterior ${nueva?.cifrado === original ? 'guardado' : 'PERDIDO'} · autor ${nueva?.reemplazado_por ? 'registrado' : 'NULO'}`
        )

        // Y que un update que NO toca el cifrado no ensucie el historial.
        const antesRuido = despues
        await director
          .from('cantos')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', cantoPrueba.id)
        const ruido = (
          await director.from('canto_version').select('id', { count: 'exact', head: true }).eq('canto_id', cantoPrueba.id)
        ).count ?? 0
        comprobar(
          'guardar sin tocar el cifrado NO crea una versión',
          ruido === antesRuido,
          `${antesRuido} → ${ruido} versiones`
        )

        // Se deja el canto como estaba. Devolverlo deja SU PROPIA fila —es el
        // comportamiento del hito, no un descuido— así que hay que barrer las
        // dos: la de la prueba y la de la vuelta atrás.
        await director.from('cantos').update({ cifrado: original }).eq('id', cantoPrueba.id)

        // La clave de servicio es la única que puede borrar acá, y eso mismo es
        // lo que las comprobaciones de arriba acaban de demostrar. Si falta, se
        // dice: dejar basura en silencio haría fallar la semilla mañana por un
        // motivo que nadie ataría a esto.
        const SECRETA = process.env.SUPABASE_SECRET_KEY
        if (!SECRETA) {
          console.log(
            '  ! sin SUPABASE_SECRET_KEY: quedan 2 versiones de prueba en el historial de ese canto'
          )
        } else {
          const servicio = createClient(URL, SECRETA, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
          const { data: ahora } = await servicio
            .from('canto_version')
            .select('id')
            .eq('canto_id', cantoPrueba.id)
          const nuevas = (ahora ?? []).map((v) => v.id).filter((id) => !idsPrevios.has(id))
          if (nuevas.length > 0) {
            await servicio.from('canto_version').delete().in('id', nuevas)
          }
        }
      }

      // El miembro no restaura: restaurar es escribir `cantos`, y eso sigue
      // siendo del director desde H1.
      const { data: cantoMusico } = await musico.from('cantos').select('id, cifrado').limit(1).maybeSingle()
      const { data: pisado } = await musico
        .from('cantos')
        .update({ cifrado: '[C]pisado por el miembro' })
        .eq('id', cantoMusico!.id)
        .select('id')
      comprobar(
        'musico@ no puede restaurar (ni escribir) un cifrado',
        (pisado?.length ?? 0) === 0,
        `${pisado?.length ?? 0} filas afectadas`
      )
    }
  }

  // --- Acto 16: H23 · la partitura y su bucket ---------------------------------
  //
  // Dos capas de RLS que tienen que decir lo mismo: la fila (`partitura`) y los
  // archivos (`storage.objects`, con la huella en la ruta). El caso se arma acá
  // mismo —un borrador con una fuente de mentira— y se limpia al final con la
  // clave de servicio: no depende de que la semilla del ensayo esté subida.
  {
    const SECRETA = process.env.SUPABASE_SECRET_KEY
    const { data: coroDir } = await director.from('coro_acceso').select('coro_id').limit(1).single()
    const coroId = coroDir!.coro_id as string
    // Un canto del coro que todavía no tenga partitura publicada.
    const { data: conPartitura } = await director.from('partitura').select('canto_id')
    const ocupados = new Set((conPartitura ?? []).map((p) => p.canto_id))
    const { data: candidatos } = await director.from('cantos').select('id').eq('coro_id', coroId)
    const cantoId = (candidatos ?? []).map((c) => c.id).find((id) => !ocupados.has(id))!
    const huella = 'a'.repeat(64)
    const base = `${coroId}/${cantoId}/${huella}`
    const bucket = (c: typeof director) => c.storage.from('partituras')

    // Escribir la fila: el director sí, el miembro no.
    const { error: errMusico } = await musico.from('partitura').insert({
      canto_id: cantoId,
      coro_id: coroId,
      origen: 'musicxml',
      huella,
      ruta_fuente: `${base}/fuente.musicxml`,
    })
    comprobar('musico@ no puede subir una partitura (insert rechazado)', !!errMusico, errMusico?.message ?? 'se insertó')

    const { data: borrador, error: errDirector } = await director
      .from('partitura')
      .insert({ canto_id: cantoId, coro_id: coroId, origen: 'musicxml', huella, ruta_fuente: `${base}/fuente.musicxml` })
      .select('id')
      .single()
    comprobar('director@ puede subir una partitura en borrador', !!borrador, errDirector?.message ?? '1 fila')

    // Subir archivos: el director solo la FUENTE; las pistas son del conversor.
    const { error: errFuente } = await bucket(director).upload(`${base}/fuente.musicxml`, '<score-partwise/>', {
      contentType: 'application/xml',
      upsert: true,
    })
    comprobar('director@ puede subir la fuente al bucket', !errFuente, errFuente?.message ?? 'subida')
    const { error: errPistaDir } = await bucket(director).upload(`${base}/pistas/voces/tenor.mp3`, 'x', {
      contentType: 'audio/mpeg',
    })
    comprobar('ni el director sube una pista (eso es del conversor)', !!errPistaDir, errPistaDir?.message ?? 'se subió')
    const { error: errPistaMus } = await bucket(musico).upload(`${base}/fuente.musicxml`, 'x', { upsert: true })
    comprobar('musico@ no puede subir nada al bucket', !!errPistaMus, errPistaMus?.message ?? 'se subió')

    // Leer el borrador: solo el director.
    const { data: verMusico } = await musico.from('partitura').select('id').eq('canto_id', cantoId)
    const { data: verDirector } = await director.from('partitura').select('id').eq('canto_id', cantoId)
    comprobar(
      'el borrador lo ve el director y no el miembro',
      (verDirector?.length ?? 0) === 1 && (verMusico?.length ?? 0) === 0,
      `director ${verDirector?.length ?? 0} · musico ${verMusico?.length ?? 0}`
    )
    const firmaBorrador = await bucket(musico).createSignedUrl(`${base}/fuente.musicxml`, 60)
    comprobar('musico@ no puede firmar un archivo de un borrador', !!firmaBorrador.error, firmaBorrador.error?.message ?? 'firmó')

    // Publicada: la ve todo el coro, y nadie de fuera.
    await director
      .from('partitura')
      .update({ estado: 'publicada', publicada_at: new Date().toISOString() })
      .eq('id', borrador?.id ?? '')
    const firmaMusico = await bucket(musico).createSignedUrl(`${base}/fuente.musicxml`, 60)
    comprobar('publicada, musico@ firma y baja el archivo', !!firmaMusico.data?.signedUrl, firmaMusico.error?.message ?? 'firmada')
    const firmaAjeno = await bucket(ajeno).createSignedUrl(`${base}/fuente.musicxml`, 60)
    const { data: filaAjeno } = await ajeno.from('partitura').select('id').eq('canto_id', cantoId)
    comprobar(
      'ajeno@ no ve la fila ni puede firmar sus archivos',
      !!firmaAjeno.error && (filaAjeno?.length ?? 0) === 0,
      `${filaAjeno?.length ?? 0} filas · ${firmaAjeno.error?.message ?? 'firmó'}`
    )
    const { data: rutaRara } = await bucket(musico).createSignedUrl('no-es-un-uuid/x/y/z.mp3', 60)
    comprobar('una ruta mal formada no rompe la política: solo dice que no', !rutaRara?.signedUrl, 'sin firma')

    // La URL firmada vence: copiada a otra sesión deja de servir (H23-5, con 1 s en vez de 1 h).
    const corta = await bucket(musico).createSignedUrl(`${base}/fuente.musicxml`, 1)
    const antes = corta.data ? (await fetch(corta.data.signedUrl)).status : 0
    await new Promise((r) => setTimeout(r, 2500))
    const despues = corta.data ? (await fetch(corta.data.signedUrl)).status : 0
    comprobar('una URL firmada sirve mientras vale y después no', antes === 200 && despues >= 400, `${antes} → ${despues}`)

    // Se deja como estaba: la fila y el archivo, con la clave de servicio.
    if (SECRETA) {
      const servicio = createClient(URL, SECRETA, { auth: { autoRefreshToken: false, persistSession: false } })
      await servicio.storage.from('partituras').remove([`${base}/fuente.musicxml`, `${base}/pistas/voces/tenor.mp3`])
      await servicio.from('partitura').delete().eq('canto_id', cantoId).eq('huella', huella)
    } else {
      console.log('  (sin SUPABASE_SECRET_KEY: el caso de prueba de la partitura quedó en la base)')
    }
  }

  // --- Acto 17: H27 · el tono de cada canto en la misa ------------------------
  //
  // Sin política nueva: fijar el tono es escribir la fila de `misa_cantos`, que
  // ya es solo del director. Se comprueba en vez de suponerlo, y con la columna
  // nueva, que es la que esta vez importa.
  {
    const { data: fila } = await director.from('misa_cantos').select('id, transposicion').limit(1).single()
    const original = fila!.transposicion as number | null

    const { data: delMiembro } = await musico
      .from('misa_cantos')
      .update({ transposicion: 3 })
      .eq('id', fila!.id)
      .select('id')
    comprobar('musico@ no puede fijar el tono de un canto en la misa', (delMiembro?.length ?? 0) === 0, `${delMiembro?.length ?? 0} filas afectadas`)

    const { data: delDirector } = await director
      .from('misa_cantos')
      .update({ transposicion: 1 })
      .eq('id', fila!.id)
      .select('transposicion')
    const { data: loVeElMiembro } = await musico.from('misa_cantos').select('transposicion').eq('id', fila!.id).single()
    comprobar(
      'director@ fija el tono y el miembro lo lee',
      delDirector?.[0]?.transposicion === 1 && loVeElMiembro?.transposicion === 1,
      `director → ${delDirector?.[0]?.transposicion ?? '—'} · musico lee ${loVeElMiembro?.transposicion ?? '—'}`
    )

    const { error: fueraDeRango } = await director.from('misa_cantos').update({ transposicion: 12 }).eq('id', fila!.id)
    comprobar('ni el director guarda un tono fuera de −11…11', !!fueraDeRango, fueraDeRango?.message ?? 'se guardó')

    // Se deja como estaba.
    await director.from('misa_cantos').update({ transposicion: original }).eq('id', fila!.id)
  }

  // --- Acto 18: el orden de los cantos en cada momento (2026-10-17) -----------
  // Una columna nueva en `canto_momentos`; la política de escritura es la de
  // siempre (solo el director). Se comprueba que sigue mandando sobre ella.
  {
    const { data: vinculo } = await director.from('canto_momentos').select('id, orden').limit(1).single()
    const original = vinculo!.orden as number | null

    const { data: delMiembro } = await musico
      .from('canto_momentos')
      .update({ orden: 7 })
      .eq('id', vinculo!.id)
      .select('id')
    comprobar('musico@ no puede ordenar los cantos de un momento', (delMiembro?.length ?? 0) === 0, `${delMiembro?.length ?? 0} filas afectadas`)

    const { data: delDirector } = await director
      .from('canto_momentos')
      .update({ orden: 5 })
      .eq('id', vinculo!.id)
      .select('orden')
    comprobar('director@ ordena los cantos de un momento', delDirector?.[0]?.orden === 5, `orden → ${delDirector?.[0]?.orden ?? '—'}`)

    const { error: negativo } = await director.from('canto_momentos').update({ orden: -1 }).eq('id', vinculo!.id)
    comprobar('ni el director guarda un lugar negativo', !!negativo, negativo?.message ?? 'se guardó')

    await director.from('canto_momentos').update({ orden: original }).eq('id', vinculo!.id)
  }

  // --- Acto 19: arrastrar un canto a otro momento (2026-10-17) ----------------
  // Soltar un canto en otra sección cambia el `momento_id` de su vínculo. La
  // política es la misma (`canto_momentos_write`): solo el director del coro.
  {
    const { data: vinculo } = await director
      .from('canto_momentos')
      .select('id, canto_id, momento_id')
      .limit(1)
      .single()
    const { data: suyos } = await director.from('canto_momentos').select('momento_id').eq('canto_id', vinculo!.canto_id)
    const { data: todos } = await director.from('momentos_liturgicos').select('id')
    const ocupados = new Set((suyos ?? []).map((v) => v.momento_id))
    const otro = (todos ?? []).find((m) => !ocupados.has(m.id))!.id

    const { data: delMiembro } = await musico
      .from('canto_momentos')
      .update({ momento_id: otro })
      .eq('id', vinculo!.id)
      .select('id')
    comprobar('musico@ no puede cambiar un canto de momento', (delMiembro?.length ?? 0) === 0, `${delMiembro?.length ?? 0} filas afectadas`)

    const { data: delDirector } = await director
      .from('canto_momentos')
      .update({ momento_id: otro })
      .eq('id', vinculo!.id)
      .select('momento_id')
    comprobar('director@ cambia un canto de momento', delDirector?.[0]?.momento_id === otro, `momento → ${delDirector?.[0]?.momento_id ?? '—'}`)

    // Se deja como estaba.
    await director.from('canto_momentos').update({ momento_id: vinculo!.momento_id }).eq('id', vinculo!.id)
  }

  // --- Acto 20: favoritas personales (2026-11-25) -----------------------------
  // Cada uno ve y escribe solo las suyas, y solo de un canto que la RLS de
  // `cantos` ya le deja ver. Anclar un canto de otro coro tiene que fallar en
  // la base, no solo esconderse en la pantalla.
  {
    const { data: cantoVisible } = await musico
      .from('cantos')
      .select('id')
      .eq('coro_id', coroSanJose)
      .neq('estado', 'archivado')
      .limit(1)
      .single()
    const idPerfilAjeno = (await ajeno.auth.getUser()).data.user!.id

    const { error: errAnclar } = await musico.from('canto_favorito').insert({
      perfil_id: idMusico,
      canto_id: cantoVisible!.id,
    })
    comprobar(
      'musico@ ancla una favorita de un canto visible',
      !errAnclar,
      errAnclar?.message ?? 'anclada'
    )

    // La recién anclada (musico@ puede tener otras de antes en la base local).
    const { data: suyas } = await musico.from('canto_favorito').select('canto_id').eq('canto_id', cantoVisible!.id)
    comprobar('musico@ ve su favorita', (suyas?.length ?? 0) === 1, `${suyas?.length ?? 0} filas`)

    const { data: delAjeno } = await ajeno.from('canto_favorito').select('canto_id')
    comprobar(
      'ajeno@ no ve las favoritas de otro',
      (delAjeno?.length ?? 0) === 0,
      `${delAjeno?.length ?? 0} filas`
    )

    const { error: errCantoInvisible } = await ajeno.from('canto_favorito').insert({
      perfil_id: idPerfilAjeno,
      canto_id: cantoVisible!.id,
    })
    comprobar(
      'ajeno@ no puede anclar un canto que no ve',
      !!errCantoInvisible,
      errCantoInvisible ? 'la RLS lo rechazó' : 'SE ESCRIBIÓ: la política está mal'
    )

    // ON CONFLICT DO NOTHING, no DO UPDATE: la tabla no tiene política de
    // `update` a propósito, y el upsert normal la exigiría y la RLS lo
    // rechazaría. Anclar dos veces tiene que ser idempotente, no editable.
    const { error: errDoble } = await musico.from('canto_favorito').upsert(
      { perfil_id: idMusico, canto_id: cantoVisible!.id },
      { onConflict: 'perfil_id,canto_id', ignoreDuplicates: true }
    )
    comprobar('anclar dos veces no duplica', !errDoble, errDoble?.message ?? 'sigue habiendo una')

    const { data: borrada } = await musico
      .from('canto_favorito')
      .delete()
      .eq('canto_id', cantoVisible!.id)
      .select('canto_id')
    comprobar('musico@ suelta su favorita', (borrada?.length ?? 0) === 1, `${borrada?.length ?? 0} filas`)
  }

  // --- Acto 21: solicitudes del bot (2026-12-20) -----------------------------
  // Las cuatro tablas son solo del admin: director y músico no leen ni escriben.
  {
    const filas: Record<string, Record<string, unknown>> = {
      origen_qr: { codigo: 'RLS-PRUEBA', nombre: 'Prueba RLS' },
      bot_conversacion: { telefono: '0000000001', paso: 'inicio' },
      bot_mensaje_procesado: { id_externo: 'rls-prueba-msg' },
      solicitud: { telefono: '0000000001', nombre: 'Prueba RLS' },
    }
    const claveBorrado: Record<string, string> = {
      origen_qr: 'codigo',
      bot_conversacion: 'telefono',
      bot_mensaje_procesado: 'id_externo',
      solicitud: 'telefono',
    }
    for (const tabla of Object.keys(filas)) {
      const clave = claveBorrado[tabla]
      const valor = filas[tabla][clave] as string
      // Limpieza previa por si una corrida anterior se cortó.
      await admin.from(tabla).delete().eq(clave, valor)

      const { error: errAdmin } = await admin.from(tabla).insert(filas[tabla])
      comprobar(`admin@ inserta en ${tabla}`, !errAdmin, errAdmin?.message ?? 'insertada')
      const { data: leeAdmin } = await admin.from(tabla).select('*').eq(clave, valor)
      comprobar(`admin@ lee ${tabla}`, (leeAdmin?.length ?? 0) === 1, `${leeAdmin?.length ?? 0} filas`)

      for (const [nombre, cliente] of [
        ['director@', director],
        ['musico@', musico],
      ] as const) {
        const { data: lee } = await cliente.from(tabla).select('*')
        comprobar(`${nombre} NO lee ${tabla}`, (lee?.length ?? 0) === 0, `${lee?.length ?? 0} filas`)
        const { error: errIns } = await cliente
          .from(tabla)
          .insert({ ...filas[tabla], [clave]: `${valor}-x` })
        comprobar(
          `${nombre} NO inserta en ${tabla}`,
          !!errIns,
          errIns ? 'la RLS rechazó el insert' : 'SE ESCRIBIÓ: la política está mal'
        )
      }

      await admin.from(tabla).delete().eq(clave, valor)
      // Por si un insert "x" se hubiera colado, no queda basura.
      await admin.from(tabla).delete().eq(clave, `${valor}-x`)
    }
  }

  // --- Acto 22: comentarios con captura (2026-12-22) ------------------------
  // `feedback` + bucket privado `feedback`. Cada uno ve lo suyo, el admin ve y
  // revisa todo, nadie borra. Tope de 5 por autor por día (America/Santiago).
  //
  // Limpieza: los usuarios NO pueden borrar (no hay política de delete), así que
  // las filas y los objetos de prueba se sacan con la clave de servicio, antes
  // (por si una corrida anterior se cortó) y después. Sin ella el tope de 5 haría
  // fallar las corridas repetidas el mismo día, por eso el caso la exige.
  {
    const SECRETA = process.env.SUPABASE_SECRET_KEY
    if (!SECRETA) {
      comprobar('feedback: hay clave de servicio para limpiar', false, 'falta SUPABASE_SECRET_KEY')
    } else {
      const servicio = createClient(URL, SECRETA, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
      const bucketFb = (c: typeof musico) => c.storage.from('feedback')
      // Nombres con la forma exigida: <uid>/<13 dígitos>.jpg
      const objeto = (uid: string, n: number) => `${uid}/17000000000${String(n).padStart(2, '0')}.jpg`
      const rutaMusico = objeto(idMusico, 1)
      const rutaDirector = objeto(idDirector, 1)
      const limpiar = async () => {
        await servicio.from('feedback').delete().in('autor_id', [idMusico, idDirector, idAdmin])
        const propios = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => objeto(idMusico, n))
        const delAdmin = [1, 2, 3, 4, 5, 6].map((n) => objeto(idAdmin, n))
        await servicio.storage
          .from('feedback')
          .remove([...propios, ...delAdmin, rutaDirector, `${idMusico}/rls-prueba.jpg`])
      }
      await limpiar()

      // Una imagen mínima: lo que importa es el tipo y el tamaño, no el contenido.
      const imagen = (bytes: number, type = 'image/jpeg') =>
        new Blob([new Uint8Array(bytes)], { type })
      const jpg = (bytes: number) => imagen(bytes)

      // Tabla.
      const { data: creado, error: errCrea } = await musico
        .from('feedback')
        .insert({ texto: 'rls-prueba 1', tipo: 'falla', ruta: '/cantos' })
        .select('id, autor_id, estado, revisado_en')
        .single()
      comprobar(
        'musico@ inserta un comentario (autor = él, estado nuevo)',
        !errCrea && creado?.autor_id === idMusico && creado?.estado === 'nuevo' && creado?.revisado_en === null,
        errCrea?.message ?? 'insertado'
      )
      const idFb = creado?.id as string

      const { data: leeMusicoFb } = await musico.from('feedback').select('id')
      comprobar('musico@ lee su comentario', leeMusicoFb?.some((f) => f.id === idFb) === true, `${leeMusicoFb?.length ?? 0} filas`)

      const { data: leeDirectorFb } = await director.from('feedback').select('id').eq('autor_id', idMusico)
      comprobar('director@ NO ve el comentario del músico', (leeDirectorFb?.length ?? 0) === 0, `${leeDirectorFb?.length ?? 0} filas`)

      const { data: leeAdminFb } = await admin.from('feedback').select('id').eq('id', idFb)
      comprobar('admin@ ve el comentario del músico', (leeAdminFb?.length ?? 0) === 1, `${leeAdminFb?.length ?? 0} filas`)

      const { data: revisado, error: errRev } = await admin
        .from('feedback')
        .update({ estado: 'revisado', revisado_en: new Date().toISOString() })
        .eq('id', idFb)
        .select('estado, revisado_en')
      comprobar(
        'admin@ lo marca revisado',
        !errRev && revisado?.length === 1 && revisado[0].estado === 'revisado' && !!revisado[0].revisado_en,
        errRev?.message ?? `${revisado?.length ?? 0} filas`
      )

      // El músico no puede tocar nada: ni su propio comentario.
      const { data: actMusico } = await musico.from('feedback').update({ estado: 'revisado' }).eq('id', idFb).select('id')
      comprobar('musico@ NO puede update (0 filas)', (actMusico?.length ?? 0) === 0, `${actMusico?.length ?? 0} filas`)
      const { data: delMusico } = await musico.from('feedback').delete().eq('id', idFb).select('id')
      const { data: sigue } = await servicio.from('feedback').select('id').eq('id', idFb)
      comprobar(
        'musico@ NO puede delete (la fila sigue)',
        (delMusico?.length ?? 0) === 0 && sigue?.length === 1,
        `${delMusico?.length ?? 0} borradas, ${sigue?.length ?? 0} en la base`
      )
      const { data: delAdmin } = await admin.from('feedback').delete().eq('id', idFb).select('id')
      comprobar('admin@ tampoco puede delete', (delAdmin?.length ?? 0) === 0, `${delAdmin?.length ?? 0} filas`)

      // Lo que se inserta tiene que nacer «nuevo» y del propio autor.
      const { error: errAjeno } = await musico
        .from('feedback')
        .insert({ texto: 'rls-prueba a nombre de otro', autor_id: idDirector })
      comprobar('musico@ NO inserta a nombre de otro', !!errAjeno, errAjeno ? 'la RLS lo rechazó' : 'SE ESCRIBIÓ')
      const { error: errNacRev } = await musico
        .from('feedback')
        .insert({ texto: 'rls-prueba nacido revisado', estado: 'revisado' })
      comprobar('musico@ NO inserta uno ya «revisado»', !!errNacRev, errNacRev ? 'la RLS lo rechazó' : 'SE ESCRIBIÓ')
      const { error: errRutaMala } = await musico
        .from('feedback')
        .insert({ texto: 'rls-prueba imagen con ..', imagen: `${idMusico}/../x` })
      comprobar('musico@ NO inserta imagen con «..» en la ruta', !!errRutaMala, errRutaMala ? 'la RLS lo rechazó' : 'SE ESCRIBIÓ')
      const { error: errImagenUpd } = await admin.from('feedback').update({ imagen: `${idMusico}/1700000000000.jpg` }).eq('id', idFb)
      comprobar(
        'admin@ NO puede update de imagen (fuera del grant)',
        !!errImagenUpd,
        errImagenUpd ? errImagenUpd.message : 'SE ESCRIBIÓ'
      )
      const { error: errTexto } = await musico.from('feedback').insert({ texto: '   ' })
      comprobar('texto en blanco rechazado', !!errTexto, errTexto ? 'el check lo rechazó' : 'SE ESCRIBIÓ')
      const { error: errLargo } = await musico.from('feedback').insert({ texto: 'x'.repeat(2001) })
      comprobar('texto de 2001 caracteres rechazado', !!errLargo, errLargo ? 'el check lo rechazó' : 'SE ESCRIBIÓ')

      const { error: errPend } = await pendiente.from('feedback').insert({ texto: 'rls-prueba pendiente' })
      comprobar('pendiente@ (no aprobado) NO inserta', !!errPend, errPend ? 'la RLS lo rechazó' : 'SE ESCRIBIÓ')

      // `created_at` lo fija el servidor: ni con fecha pasada se salta el tope.
      const hace3Dias = new Date(Date.now() - 3 * 86400_000).toISOString()
      const { error: errFecha } = await musico
        .from('feedback')
        .insert({ texto: 'rls-prueba fecha pasada', created_at: hace3Dias })
      comprobar(
        'musico@ NO puede fijar created_at (el grant de insert no lo incluye)',
        !!errFecha,
        errFecha ? errFecha.message : 'SE ESCRIBIÓ con fecha elegida'
      )
      // Defensa en profundidad: aun con un grant más amplio (la clave de
      // servicio sí puede escribir la columna), el trigger la pisa con now().
      const { data: conFecha, error: errConFecha } = await servicio
        .from('feedback')
        .insert({ autor_id: idDirector, texto: 'rls-prueba trigger fecha', created_at: hace3Dias })
        .select('created_at')
        .single()
      const desfase = conFecha ? Math.abs(Date.now() - new Date(conFecha.created_at).getTime()) : Infinity
      comprobar(
        'el trigger pisa created_at con now() aunque se pida otra fecha',
        !errConFecha && desfase < 60_000,
        errConFecha?.message ?? `desfase ${Math.round(desfase / 1000)} s`
      )
      await servicio.from('feedback').delete().eq('autor_id', idDirector)

      const { error: errCtx } = await musico
        .from('feedback')
        .insert({ texto: 'rls-prueba contexto grande', contexto: { basura: 'x'.repeat(4001) } })
      comprobar('contexto de más de 4000 bytes rechazado', !!errCtx, errCtx ? 'el check lo rechazó' : 'SE ESCRIBIÓ')

      // Tope: 5 por autor por día. Ya hay 1; entran 3 más (4 en total)...
      let entraron = 1
      for (let i = 2; i <= 4; i++) {
        const { error } = await musico.from('feedback').insert({ texto: `rls-prueba ${i}` })
        if (!error) entraron++
      }
      // ...y con 4 hechos, dos inserciones EN PARALELO: solo una puede entrar
      // (el advisory lock serializa; sin él las dos verían 4 y pasarían).
      const paralelo = await Promise.all([
        musico.from('feedback').insert({ texto: 'rls-prueba paralelo A' }),
        musico.from('feedback').insert({ texto: 'rls-prueba paralelo B' }),
      ])
      const exitos = paralelo.filter((r) => !r.error).length
      const fallos = paralelo.filter((r) => r.error)
      const { count: tras } = await servicio
        .from('feedback')
        .select('id', { count: 'exact', head: true })
        .eq('autor_id', idMusico)
      comprobar(
        'dos inserciones en paralelo con 4 hechas: entra 1, la otra falla con P0001, quedan 5',
        entraron === 4 && exitos === 1 && fallos.length === 1 && fallos[0].error?.code === 'P0001' && tras === 5,
        `previas ${entraron}; éxitos ${exitos}; código ${fallos[0]?.error?.code ?? '—'}; filas ${tras ?? 0}`
      )
      const { error: errSexta } = await musico.from('feedback').insert({ texto: 'rls-prueba 6' })
      comprobar(
        'musico@: el 6.º del día falla con P0001 y «Llegaste a 5 comentarios hoy.»',
        errSexta?.code === 'P0001' && errSexta.message === 'Llegaste a 5 comentarios hoy.',
        `${errSexta?.code ?? '—'}: ${errSexta?.message ?? 'SE ESCRIBIÓ'}`
      )
      const { count: total } = await servicio
        .from('feedback')
        .select('id', { count: 'exact', head: true })
        .eq('autor_id', idMusico)
      comprobar('el 6.º no quedó escrito (5 filas del músico)', total === 5, `${total ?? 0} filas`)
      // El tope es por autor: el director no queda bloqueado por el músico.
      const { error: errDir } = await director.from('feedback').insert({ texto: 'rls-prueba director' })
      comprobar('el tope es por autor (director@ sí inserta)', !errDir, errDir?.message ?? 'insertado')

      // Storage: bucket privado, una carpeta por autor.
      const { error: errSube } = await bucketFb(musico).upload(rutaMusico, jpg(2048), { contentType: 'image/jpeg' })
      comprobar('musico@ sube a su carpeta', !errSube, errSube?.message ?? 'subido')
      const { error: errSubeAjena } = await bucketFb(musico).upload(rutaDirector, jpg(2048), { contentType: 'image/jpeg' })
      comprobar('musico@ NO sube a la carpeta de otro', !!errSubeAjena, errSubeAjena ? 'la RLS lo rechazó' : 'SE SUBIÓ')
      const { error: errNombre } = await bucketFb(musico).upload(`${idMusico}/rls-prueba.jpg`, jpg(2048), { contentType: 'image/jpeg' })
      comprobar('musico@ NO sube con un nombre fuera de <uid>/<13 dígitos>.jpg', !!errNombre, errNombre ? 'la RLS lo rechazó' : 'SE SUBIÓ')
      const { error: errPng } = await bucketFb(musico).upload(objeto(idMusico, 9), imagen(2048, 'image/png'), { contentType: 'image/png' })
      comprobar('el bucket solo acepta image/jpeg', !!errPng, errPng ? 'el bucket lo rechazó' : 'SE SUBIÓ')
      const { error: errGrande } = await bucketFb(musico).upload(objeto(idMusico, 9), jpg(1048576 + 1024), { contentType: 'image/jpeg' })
      comprobar('el bucket rechaza más de 1 MB', !!errGrande, errGrande ? 'el bucket lo rechazó' : 'SE SUBIÓ')
      const { error: errPend2 } = await bucketFb(pendiente).upload(objeto((await pendiente.auth.getUser()).data.user!.id, 1), jpg(2048), { contentType: 'image/jpeg' })
      comprobar('pendiente@ NO sube capturas', !!errPend2, errPend2 ? 'la RLS lo rechazó' : 'SE SUBIÓ')

      const { data: firmaMusico } = await bucketFb(musico).createSignedUrl(rutaMusico, 60)
      comprobar('musico@ firma su propia captura', !!firmaMusico?.signedUrl, firmaMusico ? 'firmada' : 'sin firma')
      const { data: firmaAdmin } = await bucketFb(admin).createSignedUrl(rutaMusico, 60)
      comprobar('admin@ firma la captura del músico', !!firmaAdmin?.signedUrl, firmaAdmin ? 'firmada' : 'sin firma')
      const { data: firmaDir } = await bucketFb(director).createSignedUrl(rutaMusico, 60)
      comprobar('director@ NO firma la captura del músico', !firmaDir?.signedUrl, firmaDir?.signedUrl ? 'FIRMÓ: la política está mal' : 'sin acceso')
      const { error: errBorraObj } = await bucketFb(musico).remove([rutaMusico])
      const { data: sigueObj } = await servicio.storage.from('feedback').list(idMusico)
      comprobar(
        'musico@ NO borra su captura (el objeto sigue)',
        (sigueObj ?? []).some((o) => o.name === rutaMusico.split('/')[1]),
        errBorraObj?.message ?? 'remove sin error, sin efecto'
      )

      // Tope de objetos: 5 por autor por día. Ya hay 1; entran 4 más y el 6.º falla.
      let subidos = 1
      for (let n = 2; n <= 5; n++) {
        const { error } = await bucketFb(musico).upload(objeto(idMusico, n), jpg(2048), { contentType: 'image/jpeg' })
        if (!error) subidos++
      }
      const { error: errSextaObj } = await bucketFb(musico).upload(objeto(idMusico, 6), jpg(2048), { contentType: 'image/jpeg' })
      comprobar(
        'musico@: 5 capturas del día entran y la 6.ª es rechazada',
        subidos === 5 && !!errSextaObj,
        `subió ${subidos}; 6.ª: ${errSextaObj?.message ?? 'SE SUBIÓ'}`
      )
      // Por autor: el director no queda bloqueado por el cupo del músico.
      const { error: errCupoDir } = await bucketFb(director).upload(rutaDirector, jpg(2048), { contentType: 'image/jpeg' })
      comprobar('el cupo de capturas es por autor (director@ sí sube)', !errCupoDir, errCupoDir?.message ?? 'subido')

      // 2026-12-25 · El admin no tiene tope: ni de comentarios ni de capturas.
      let comentariosAdmin = 0
      for (let n = 1; n <= 6; n++) {
        const { error } = await admin.from('feedback').insert({ texto: `rls-prueba admin ${n}` })
        if (!error) comentariosAdmin++
      }
      comprobar('admin@ escribe 6 comentarios en el día (sin tope)', comentariosAdmin === 6, `${comentariosAdmin} de 6`)
      let capturasAdmin = 0
      for (let n = 1; n <= 6; n++) {
        const { error } = await bucketFb(admin).upload(objeto(idAdmin, n), jpg(2048), { contentType: 'image/jpeg' })
        if (!error) capturasAdmin++
      }
      comprobar('admin@ sube 6 capturas en el día (sin tope)', capturasAdmin === 6, `${capturasAdmin} de 6`)

      await limpiar()
    }
  }

  // --- 2026-12-24 · Widgets de Hoy --------------------------------------------
  {
    const { data: accesoW } = await musico.from('coro_acceso').select('coro_id').limit(1).single()
    const coroW = accesoW!.coro_id as string
    const receta = { nombre: 'Prueba', fuente: 'favoritas', filtro: {}, forma: 'lista' }

    const { data: wMus, error: errWMus } = await musico
      .from('widgets').insert({ coro_id: coroW, receta }).select('id').single()
    comprobar('musico@ guarda un widget propio', !errWMus && !!wMus, errWMus?.message ?? 'guardado')

    const { data: verDir } = await director.from('widgets').select('id').eq('id', wMus?.id ?? '')
    comprobar('director@ no ve el widget privado de musico@', (verDir?.length ?? 0) === 0, `${verDir?.length ?? 0} filas`)

    const { error: errCompMus } = await musico
      .from('widgets').insert({ coro_id: coroW, receta, compartido: true }).select('id')
    comprobar('musico@ no puede compartir un widget con el coro', !!errCompMus, errCompMus ? 'rechazado' : 'SE ESCRIBIÓ')

    const { data: wDir, error: errWDir } = await director
      .from('widgets').insert({ coro_id: coroW, receta, compartido: true }).select('id').single()
    comprobar('director@ comparte un widget con su coro', !errWDir && !!wDir, errWDir?.message ?? 'guardado')

    const { data: verMus } = await musico.from('widgets').select('id').eq('id', wDir?.id ?? '')
    comprobar('musico@ ve el widget compartido del director', (verMus?.length ?? 0) === 1, `${verMus?.length ?? 0} filas`)

    const { data: verAjeno } = await ajeno.from('widgets').select('id').in('id', [wDir?.id ?? '', wMus?.id ?? ''])
    comprobar('ajeno@ no ve widgets de otro coro', (verAjeno?.length ?? 0) === 0, `${verAjeno?.length ?? 0} filas`)

    const { data: borradoAjeno } = await musico.from('widgets').delete().eq('id', wDir?.id ?? '').select('id')
    comprobar('musico@ no borra el widget del director', (borradoAjeno?.length ?? 0) === 0, `${borradoAjeno?.length ?? 0} filas`)

    // Tope diario de pedidos a la IA: 10 entran, el 11.º no.
    // Los pedidos no tienen política de delete: el cupo de musico@ se vacía con
    // la clave de servicio, antes y después, para que el caso se repita.
    const idMusicoW = (await musico.auth.getUser()).data.user!.id
    const servicioW = process.env.SUPABASE_SECRET_KEY
      ? createClient(URL, process.env.SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } })
      : null
    await servicioW?.from('widget_pedidos').delete().eq('autor_id', idMusicoW)
    let pedidos = 0
    for (let n = 0; n < 10; n++) {
      const { error } = await musico.from('widget_pedidos').insert({})
      if (!error) pedidos++
    }
    const { error: errOnce } = await musico.from('widget_pedidos').insert({})
    comprobar('musico@: 10 pedidos a la IA por día y el 11.º se rechaza', pedidos === 10 && !!errOnce, `entraron ${pedidos}; 11.º: ${errOnce?.message ?? 'ENTRÓ'}`)

    await servicioW?.from('widget_pedidos').delete().eq('autor_id', idMusicoW)
    // Cada autor borra lo suyo (la RLS no deja borrar lo ajeno, ni al admin).
    await musico.from('widgets').delete().eq('id', wMus?.id ?? '')
    await director.from('widgets').delete().eq('id', wDir?.id ?? '')
  }

  // --- 2026-12-25 · Gasto de IA: ajustes, consumo y topes ------------------------
  // Diseño: docs/superpowers/specs/2026-12-25-gasto-ia-design.md
  {
    const secretaG = process.env.SUPABASE_SECRET_KEY
    if (!secretaG) {
      comprobar('gasto IA: hay clave de servicio para limpiar', false, 'falta SUPABASE_SECRET_KEY')
    } else {
      const servicio = createClient(URL, secretaG, { auth: { autoRefreshToken: false, persistSession: false } })
      const idMus = (await musico.auth.getUser()).data.user!.id
      const idAdm = (await admin.auth.getUser()).data.user!.id
      const { data: ajOriginal } = await servicio.from('ia_ajustes').select('*').single()
      const restaurarAjustes = () =>
        servicio
          .from('ia_ajustes')
          .update({
            ia_activa: ajOriginal?.ia_activa ?? true,
            tope_semanal_usd: ajOriginal?.tope_semanal_usd ?? 1,
            tope_mensual_usd: ajOriginal?.tope_mensual_usd ?? null,
            tope_diario_usd: ajOriginal?.tope_diario_usd ?? null,
            consultas_por_persona_dia: ajOriginal?.consultas_por_persona_dia ?? 10,
            aviso_porcentaje: ajOriginal?.aviso_porcentaje ?? 80,
          })
          .eq('id', true)
      const limpiarPedidos = () => servicio.from('widget_pedidos').delete().in('autor_id', [idMus, idAdm])
      await limpiarPedidos()

      // Ajustes: solo el admin lee y cambia.
      const { data: ajMus } = await musico.from('ia_ajustes').select('id')
      const { data: ajDir } = await director.from('ia_ajustes').select('id')
      const { data: ajAdm } = await admin.from('ia_ajustes').select('consultas_por_persona_dia')
      comprobar(
        'ia_ajustes: solo admin@ los lee (musico@ y director@ no)',
        (ajMus?.length ?? 0) === 0 && (ajDir?.length ?? 0) === 0 && (ajAdm?.length ?? 0) === 1,
        `musico ${ajMus?.length ?? 0}, director ${ajDir?.length ?? 0}, admin ${ajAdm?.length ?? 0}`
      )
      const { data: updDir } = await director.from('ia_ajustes').update({ ia_activa: false }).eq('id', true).select('id')
      comprobar('director@ no cambia los ajustes de la IA', (updDir?.length ?? 0) === 0, `${updDir?.length ?? 0} filas`)
      const { error: errInsAj } = await admin.from('ia_ajustes').insert({ id: true })
      comprobar('nadie agrega otra fila de ajustes (ni el admin)', !!errInsAj, errInsAj ? 'rechazado' : 'SE ESCRIBIÓ')

      // Cupo diario por persona: lo fija el ajuste; el admin no tiene cupo.
      const { data: updAdm, error: errUpdAdm } = await admin
        .from('ia_ajustes').update({ consultas_por_persona_dia: 3 }).eq('id', true).select('consultas_por_persona_dia, updated_by')
      comprobar(
        'admin@ cambia el cupo por persona y la base sella quién lo cambió',
        !errUpdAdm && updAdm?.[0]?.consultas_por_persona_dia === 3 && updAdm?.[0]?.updated_by === idAdm,
        errUpdAdm?.message ?? JSON.stringify(updAdm)
      )
      let entraron = 0
      for (let n = 0; n < 3; n++) {
        const { error } = await musico.from('widget_pedidos').insert({})
        if (!error) entraron++
      }
      const { error: errCuarto } = await musico.from('widget_pedidos').insert({})
      comprobar(
        'con el cupo en 3, musico@ pide 3 y el 4.º se rechaza con el número',
        entraron === 3 && !!errCuarto?.message.includes('tope_diario_widgets:3'),
        `entraron ${entraron}; 4.º: ${errCuarto?.message ?? 'ENTRÓ'}`
      )
      let delAdmin = 0
      for (let n = 0; n < 5; n++) {
        const { error } = await admin.from('widget_pedidos').insert({})
        if (!error) delAdmin++
      }
      comprobar('admin@ no tiene cupo diario (5 pedidos con el cupo en 3)', delAdmin === 5, `${delAdmin} de 5`)

      // Consumo: nadie escribe directo; la función solo amarra pedidos propios.
      const { error: errInsDirecto } = await musico.from('ia_consumo').insert({ origen: 'widget', modelo: 'x', costo_usd: 0 })
      comprobar('musico@ no inserta directo en ia_consumo', !!errInsDirecto, errInsDirecto ? 'rechazado' : 'SE ESCRIBIÓ')

      const { data: pedMus } = await musico.from('widget_pedidos').select('id').order('id', { ascending: false }).limit(1).single()
      const { data: pedAdm } = await admin.from('widget_pedidos').select('id').order('id', { ascending: false }).limit(1).single()
      const consumo = (pedido: number, costo = 0.0001) => ({
        p_pedido: pedido,
        p_coro: null,
        p_modelo: 'deepseek-chat',
        p_cache: 1000,
        p_sin_cache: 500,
        p_salida: 50,
        p_costo: costo,
      })
      const { error: errAjeno } = await musico.rpc('registrar_consumo_ia', consumo(pedAdm!.id as number))
      comprobar('musico@ no registra consumo sobre un pedido del admin', !!errAjeno, errAjeno ? 'rechazado' : 'SE ESCRIBIÓ')
      const { error: errInflado } = await musico.rpc('registrar_consumo_ia', consumo(pedMus!.id as number, 5))
      comprobar('musico@ no registra un costo mayor que la tarifa más cara', !!errInflado, errInflado ? 'rechazado' : 'SE ESCRIBIÓ')
      const { error: errOk } = await musico.rpc('registrar_consumo_ia', consumo(pedMus!.id as number))
      comprobar('musico@ registra el consumo de su pedido', !errOk, errOk?.message ?? 'registrado')
      const { error: errDoble } = await musico.rpc('registrar_consumo_ia', consumo(pedMus!.id as number))
      comprobar('un pedido registra consumo una sola vez', !!errDoble, errDoble ? 'rechazado' : 'SE ESCRIBIÓ DOS VECES')
      const anonG = createClient(URL, PUBLISHABLE, { auth: { autoRefreshToken: false, persistSession: false } })
      const { error: errAnonG } = await anonG.rpc('registrar_consumo_ia', consumo(pedMus!.id as number))
      comprobar('sin sesión no se registra consumo', !!errAnonG, errAnonG ? 'rechazado' : 'SE ESCRIBIÓ')

      const { data: consMus } = await musico.from('ia_consumo').select('id')
      const { data: consDir } = await director.from('ia_consumo').select('id')
      const { data: consAdm } = await admin.from('ia_consumo').select('id, perfil_id').eq('pedido_id', pedMus!.id as number)
      comprobar(
        'ia_consumo: solo admin@ lo lee, y la fila queda a nombre de quien pidió',
        (consMus?.length ?? 0) === 0 && (consDir?.length ?? 0) === 0 && consAdm?.[0]?.perfil_id === idMus,
        `musico ${consMus?.length ?? 0}, director ${consDir?.length ?? 0}, admin ${consAdm?.length ?? 0}`
      )
      const { data: borraAdm } = await admin.from('ia_consumo').delete().eq('pedido_id', pedMus!.id as number).select('id')
      comprobar('nadie borra consumo (ni el admin)', (borraAdm?.length ?? 0) === 0, `${borraAdm?.length ?? 0} filas`)

      // ¿Se puede gastar? Topes y el interruptor.
      const motivo = async (c: typeof musico) => (await c.rpc('ia_puede_gastar')).data as string | null
      await restaurarAjustes()
      await admin.from('ia_ajustes').update({ tope_semanal_usd: 1000, tope_mensual_usd: null, tope_diario_usd: null }).eq('id', true)
      const libre = await motivo(musico)
      await admin.from('ia_ajustes').update({ tope_semanal_usd: 0 }).eq('id', true)
      const semMus = await motivo(musico)
      const semAdm = await motivo(admin)
      comprobar(
        'tope semanal alcanzado: frena a musico@, no al admin',
        libre === null && semMus === 'tope_semanal' && semAdm === null,
        `antes ${libre}, musico ${semMus}, admin ${semAdm}`
      )
      await admin.from('ia_ajustes').update({ tope_semanal_usd: 1000, tope_mensual_usd: 0 }).eq('id', true)
      const mesMus = await motivo(musico)
      comprobar('tope mensual (opcional) alcanzado: frena a musico@', mesMus === 'tope_mensual', `${mesMus}`)
      await admin.from('ia_ajustes').update({ tope_mensual_usd: null, tope_diario_usd: 0 }).eq('id', true)
      const diaMus = await motivo(musico)
      comprobar('tope diario (opcional) alcanzado: frena a musico@', diaMus === 'tope_diario', `${diaMus}`)
      await admin.from('ia_ajustes').update({ ia_activa: false }).eq('id', true)
      const apagMus = await motivo(musico)
      const apagAdm = await motivo(admin)
      comprobar(
        'IA apagada: no la usa nadie, tampoco el admin',
        apagMus === 'ia_apagada' && apagAdm === 'ia_apagada',
        `musico ${apagMus}, admin ${apagAdm}`
      )
      const { data: motivoAnon, error: errMotivoAnon } = await anonG.rpc('ia_puede_gastar')
      comprobar(
        'sin sesión, ia_puede_gastar no deja gastar',
        !!errMotivoAnon || motivoAnon !== null,
        errMotivoAnon ? 'rechazado' : `${motivoAnon}`
      )

      await restaurarAjustes()
      await servicio.from('ia_consumo').delete().eq('pedido_id', pedMus!.id as number)
      await limpiarPedidos()
    }
  }

  // --- 2026-12-24 · Invitación personal por QR ---------------------------------
  {
    const { data: accesoQ } = await director.from('coro_acceso').select('coro_id').eq('rol_local', 'director').limit(1).single()
    const coroQ = accesoQ!.coro_id as string
    const idDirQ = (await director.auth.getUser()).data.user!.id
    const tokenQ = tokenNuevo()
    const hashQ = hashDeToken(tokenQ)
    const vence = new Date(Date.now() + 7 * 86_400_000).toISOString()

    const { data: qr, error: errQr } = await director
      .from('invitacion_qr')
      .insert({ coro_id: coroQ, nombre: 'Prueba QR', token_hash: hashQ, creada_por: idDirQ, expira_en: vence })
      .select('id')
      .single()
    comprobar('director@ crea un QR de invitación para su coro', !errQr && !!qr, errQr?.message ?? 'creado')

    const { error: errQrMus } = await musico
      .from('invitacion_qr')
      .insert({ coro_id: coroQ, nombre: 'X', token_hash: hashDeToken(tokenNuevo()), creada_por: idDirQ, expira_en: vence })
    comprobar('musico@ no puede crear QR de invitación', !!errQrMus, errQrMus ? 'rechazado' : 'SE ESCRIBIÓ')

    const { data: verQrMus } = await musico.from('invitacion_qr').select('id')
    const { data: verQrAjeno } = await ajeno.from('invitacion_qr').select('id')
    comprobar('musico@ y ajeno@ no ven los QR del coro', (verQrMus?.length ?? 0) === 0 && (verQrAjeno?.length ?? 0) === 0, `${verQrMus?.length ?? 0} / ${verQrAjeno?.length ?? 0} filas`)

    const { error: errUsar } = await director.from('invitacion_qr').update({ usada_en: new Date().toISOString() }).eq('id', qr?.id ?? '')
    comprobar('nadie marca un QR como usado a mano (solo la función)', !!errUsar, errUsar ? 'rechazado' : 'SE ESCRIBIÓ')

    const anonQ = createClient(URL, PUBLISHABLE, { auth: { autoRefreshToken: false, persistSession: false } })
    const { data: pub } = await anonQ.rpc('invitacion_qr_publica', { p_hash: hashQ })
    const { data: pubMal } = await anonQ.rpc('invitacion_qr_publica', { p_hash: hashDeToken(tokenNuevo()) })
    comprobar(
      'sin sesión, un QR válido muestra solo coro y nombre; uno inventado, nada',
      (pub as { nombre: string }[] | null)?.[0]?.nombre === 'Prueba QR' && ((pubMal as unknown[] | null)?.length ?? 0) === 0,
      `${JSON.stringify(pub)} / ${(pubMal as unknown[] | null)?.length ?? 0}`
    )
    const { error: errAnonAcepta } = await anonQ.rpc('aceptar_invitacion_qr', { p_hash: hashQ })
    comprobar('sin sesión no se acepta un QR', !!errAnonAcepta, errAnonAcepta ? 'rechazado' : 'SE ACEPTÓ')

    const { error: errAcepta } = await ajeno.rpc('aceptar_invitacion_qr', { p_hash: hashQ })
    const { data: ahoraVe } = await ajeno.from('coro_acceso').select('rol_local').eq('coro_id', coroQ)
    comprobar('ajeno@ acepta el QR y queda como miembro', !errAcepta && ahoraVe?.[0]?.rol_local === 'miembro', errAcepta?.message ?? `rol ${ahoraVe?.[0]?.rol_local}`)

    const { error: errDosVeces } = await musico.rpc('aceptar_invitacion_qr', { p_hash: hashQ })
    comprobar('el QR sirve una sola vez', !!errDosVeces, errDosVeces ? 'rechazado' : 'SE ACEPTÓ DOS VECES')

    // Limpieza: ajeno@ vuelve a ser ajeno, y el QR de prueba se borra.
    const secretaQ = process.env.SUPABASE_SECRET_KEY
    if (secretaQ) {
      const servicioQ = createClient(URL, secretaQ, { auth: { autoRefreshToken: false, persistSession: false } })
      const idAjenoQ = (await ajeno.auth.getUser()).data.user!.id
      await servicioQ.from('coro_acceso').delete().eq('perfil_id', idAjenoQ).eq('coro_id', coroQ)
      await servicioQ.from('invitacion_qr').delete().eq('coro_id', coroQ).eq('nombre', 'Prueba QR')
    } else {
      console.log('  ! sin SUPABASE_SECRET_KEY: ajeno@ quedó en el coro de prueba')
    }
  }

  // --- 2026-12-24 · Celebraciones (Matrimonio, Bautizo) -------------------------
  {
    const { data: celebs } = await musico.from('celebraciones').select('codigo')
    comprobar('musico@ lee el catálogo de celebraciones', (celebs?.length ?? 0) >= 2, `${celebs?.length ?? 0} celebraciones`)
    const { error: errCatalogo } = await director.from('celebraciones').insert({ codigo: 'funeral', nombre: 'Funeral', orden: 99 })
    comprobar('director@ no edita el catálogo de celebraciones', !!errCatalogo, errCatalogo ? 'rechazado' : 'SE ESCRIBIÓ')

    const { data: cantoC } = await musico.from('cantos').select('id, coro_id').neq('estado', 'archivado').limit(1).single()
    const cantoId = cantoC!.id as string
    const coroC = cantoC!.coro_id as string

    const { error: errMarcaMus } = await musico.from('canto_celebracion').insert({ canto_id: cantoId, celebracion: 'matrimonio', coro_id: coroC })
    comprobar('musico@ no marca un canto directo (solo sugiere)', !!errMarcaMus, errMarcaMus ? 'rechazado' : 'SE ESCRIBIÓ')

    const { error: errSug } = await musico.from('sugerencia_celebracion').insert({ canto_id: cantoId, celebracion: 'matrimonio', coro_id: coroC })
    comprobar('musico@ sugiere un canto para matrimonio', !errSug, errSug?.message ?? 'sugerido')

    // 2026-12-25 · El ensayo es libre: no se marca ni se sugiere.
    const { error: errMarcaEnsayo } = await director.from('canto_celebracion').insert({ canto_id: cantoId, celebracion: 'ensayo', coro_id: coroC })
    comprobar('director@ no marca un canto «para ensayo»', !!errMarcaEnsayo, errMarcaEnsayo ? 'rechazado' : 'SE ESCRIBIÓ')
    const { error: errSugEnsayo } = await musico.from('sugerencia_celebracion').insert({ canto_id: cantoId, celebracion: 'ensayo', coro_id: coroC })
    comprobar('musico@ no sugiere un canto «para ensayo»', !!errSugEnsayo, errSugEnsayo ? 'rechazado' : 'SE ESCRIBIÓ')

    const idMusicoC = (await musico.auth.getUser()).data.user!.id
    const { error: errSugAjena } = await musico
      .from('sugerencia_celebracion')
      .insert({ canto_id: cantoId, celebracion: 'bautizo', coro_id: coroC, perfil_id: (await director.auth.getUser()).data.user!.id })
    comprobar('musico@ no sugiere a nombre de otro', !!errSugAjena, errSugAjena ? 'rechazado' : 'SE ESCRIBIÓ')

    const { data: sugAjeno } = await ajeno.from('sugerencia_celebracion').select('id')
    const { data: sugDir } = await director.from('sugerencia_celebracion').select('id').eq('perfil_id', idMusicoC)
    comprobar(
      'el director ve la sugerencia de su coro; ajeno@ no',
      (sugDir?.length ?? 0) === 1 && (sugAjeno?.length ?? 0) === 0,
      `director ${sugDir?.length ?? 0}, ajeno ${sugAjeno?.length ?? 0}`
    )

    const { error: errAprobarMus } = await musico.rpc('aprobar_celebracion', { p_canto: cantoId, p_celebracion: 'matrimonio' })
    comprobar('musico@ no aprueba', !!errAprobarMus, errAprobarMus ? 'rechazado' : 'APROBÓ')

    const { error: errAprobar } = await director.rpc('aprobar_celebracion', { p_canto: cantoId, p_celebracion: 'matrimonio' })
    const { data: marca } = await musico.from('canto_celebracion').select('canto_id').eq('canto_id', cantoId).eq('celebracion', 'matrimonio')
    const { data: quedan } = await director.from('sugerencia_celebracion').select('id').eq('canto_id', cantoId).eq('celebracion', 'matrimonio')
    comprobar(
      'director@ aprueba: el canto queda marcado y la sugerencia se limpia',
      !errAprobar && (marca?.length ?? 0) === 1 && (quedan?.length ?? 0) === 0,
      errAprobar?.message ?? `marca ${marca?.length ?? 0}, sugerencias ${quedan?.length ?? 0}`
    )

    const { data: marcaAjeno } = await ajeno.from('canto_celebracion').select('canto_id').eq('canto_id', cantoId)
    comprobar('ajeno@ no ve las marcas de otro coro', (marcaAjeno?.length ?? 0) === 0, `${marcaAjeno?.length ?? 0} filas`)

    const { data: quitada } = await director.from('canto_celebracion').delete().eq('canto_id', cantoId).eq('celebracion', 'matrimonio').select('canto_id')
    comprobar('director@ quita la marca', (quitada?.length ?? 0) === 1, `${quitada?.length ?? 0} filas`)
  }

  // --- Acto: cancioneros personales (2026-12-25) ---------------------------------
  // Cada uno arma los suyos; se comparten con el coro, con personas puntuales o
  // por enlace (programa + letras marcadas «letra pública»). Toda lectura exige
  // además que quien lee siga en el coro.
  {
    const TITULO = 'rls-prueba Misa de mi abuelita'
    const idMusicoK = (await musico.auth.getUser()).data.user!.id
    const idDirectorK = (await director.auth.getUser()).data.user!.id
    const idAjenoK = (await ajeno.auth.getUser()).data.user!.id
    const anonK = createClient(URL, PUBLISHABLE, { auth: { autoRefreshToken: false, persistSession: false } })

    const { data: cantosK } = await musico
      .from('cantos').select('id, coro_id').neq('estado', 'archivado').order('titulo').limit(2)
    const cantoPublico = cantosK?.[0]?.id ?? ''
    const cantoPrivado = cantosK?.[1]?.id ?? ''
    const coroK = (cantosK?.[0]?.coro_id as string | undefined) ?? ''
    const { data: cantoOtroCoro } = await ajeno.from('cantos').select('id, coro_id').limit(1).single()

    // Restos de una corrida que se cortó a la mitad.
    await musico.from('cancioneros').delete().eq('titulo', TITULO)

    const { data: cancionero, error: errCrear } = await musico
      .from('cancioneros').insert({ coro_id: coroK, titulo: TITULO }).select('id').single()
    const idK = (cancionero?.id as string | undefined) ?? ''
    comprobar('musico@ crea un cancionero en su coro', !errCrear && !!idK, errCrear?.message ?? 'creado')

    try {
      const { error: errCoroAjeno } = await musico
        .from('cancioneros').insert({ coro_id: cantoOtroCoro?.coro_id ?? '', titulo: TITULO })
      comprobar('musico@ no crea un cancionero en un coro ajeno', !!errCoroAjeno, errCoroAjeno ? 'rechazado' : 'SE ESCRIBIÓ')

      const { error: errCanto } = await musico
        .from('cancionero_cantos').insert({ cancionero_id: idK, coro_id: coroK, canto_id: cantoPublico, orden: 1 })
      comprobar('musico@ agrega un canto de su coro a su cancionero', !errCanto, errCanto?.message ?? 'agregado')

      const { error: errOtroA } = await musico
        .from('cancionero_cantos').insert({ cancionero_id: idK, coro_id: coroK, canto_id: cantoOtroCoro?.id ?? '', orden: 9 })
      const { error: errOtroB } = await musico
        .from('cancionero_cantos').insert({ cancionero_id: idK, coro_id: cantoOtroCoro?.coro_id ?? '', canto_id: cantoOtroCoro?.id ?? '', orden: 9 })
      comprobar(
        'musico@ no agrega un canto de otro coro (con ninguno de los dos coro_id)',
        !!errOtroA && !!errOtroB,
        `${errOtroA ? 'rechazado' : 'SE ESCRIBIÓ'} / ${errOtroB ? 'rechazado' : 'SE ESCRIBIÓ'}`
      )

      const { data: verAjeno } = await ajeno.from('cancioneros').select('id').eq('id', idK)
      const { data: verAjenoCantos } = await ajeno.from('cancionero_cantos').select('id').eq('cancionero_id', idK)
      comprobar(
        'ajeno@ no ve el cancionero ni sus cantos',
        (verAjeno?.length ?? 0) === 0 && (verAjenoCantos?.length ?? 0) === 0,
        `${verAjeno?.length ?? 0} / ${verAjenoCantos?.length ?? 0} filas`
      )

      const { data: verDirPrivado } = await director.from('cancioneros').select('id').eq('id', idK)
      comprobar('director@ no ve el cancionero privado de musico@', (verDirPrivado?.length ?? 0) === 0, `${verDirPrivado?.length ?? 0} filas`)

      await musico.from('cancioneros').update({ compartido_coro: true }).eq('id', idK)
      const { data: verDirCoro } = await director.from('cancioneros').select('id').eq('id', idK)
      const { data: verDirCantos } = await director.from('cancionero_cantos').select('id').eq('cancionero_id', idK)
      comprobar(
        'director@ lo ve (y sus cantos) cuando musico@ lo comparte con el coro',
        (verDirCoro?.length ?? 0) === 1 && (verDirCantos?.length ?? 0) === 1,
        `${verDirCoro?.length ?? 0} / ${verDirCantos?.length ?? 0} filas`
      )

      const { data: tituloDir } = await director.from('cancioneros').update({ titulo: 'del director' }).eq('id', idK).select('id')
      comprobar('director@ no edita el título de un cancionero ajeno', (tituloDir?.length ?? 0) === 0, `${tituloDir?.length ?? 0} filas`)

      const { error: errModMus } = await musico.rpc('dejar_de_compartir_cancionero', { p: idK })
      comprobar('musico@ no usa la moderación del director', !!errModMus, errModMus ? 'rechazado' : 'SE EJECUTÓ')

      const { error: errMod } = await director.rpc('dejar_de_compartir_cancionero', { p: idK })
      const { data: trasMod } = await musico.from('cancioneros').select('compartido_coro, titulo').eq('id', idK).single()
      comprobar(
        'director@ deja de compartir con el coro (sin tocar el título)',
        !errMod && trasMod?.compartido_coro === false && trasMod?.titulo === TITULO,
        errMod?.message ?? `compartido_coro ${trasMod?.compartido_coro}, título «${trasMod?.titulo}»`
      )

      const { error: errCompDir } = await musico.from('cancionero_compartido').insert({ cancionero_id: idK, perfil_id: idDirectorK })
      const { data: verDirNombre } = await director.from('cancioneros').select('id').eq('id', idK)
      comprobar(
        'musico@ lo comparte por nombre con director@ y este lo ve',
        !errCompDir && (verDirNombre?.length ?? 0) === 1,
        errCompDir?.message ?? `${verDirNombre?.length ?? 0} filas`
      )

      const { error: errCompAjeno } = await musico.from('cancionero_compartido').insert({ cancionero_id: idK, perfil_id: idAjenoK })
      comprobar('musico@ no lo comparte con alguien de otro coro', !!errCompAjeno, errCompAjeno ? 'rechazado' : 'SE ESCRIBIÓ')

      // Con quién se puede compartir: los del coro del cancionero, solo para su dueño.
      const { data: candidatos, error: errCand } = await musico.rpc('miembros_para_compartir', { p_cancionero: idK })
      const idsCand = ((candidatos ?? []) as { perfil_id: string }[]).map((c) => c.perfil_id)
      comprobar(
        'musico@ ve a director@ entre los candidatos, sin sí mismo ni ajeno@',
        !errCand && idsCand.includes(idDirectorK) && !idsCand.includes(idMusicoK) && !idsCand.includes(idAjenoK),
        errCand?.message ?? `${idsCand.length} candidatos`
      )
      const { data: candDir } = await director.rpc('miembros_para_compartir', { p_cancionero: idK })
      const { data: candAnon, error: errCandAnon } = await anonK.rpc('miembros_para_compartir', { p_cancionero: idK })
      comprobar(
        'quien no es dueño (director@, anónimo) no lista candidatos',
        ((candDir ?? []) as unknown[]).length === 0 && (!!errCandAnon || ((candAnon ?? []) as unknown[]).length === 0),
        `${((candDir ?? []) as unknown[]).length} / ${errCandAnon ? 'rechazado' : ((candAnon ?? []) as unknown[]).length}`
      )

      const { data: compDir } = await director.from('cancionero_compartido').insert({ cancionero_id: idK, perfil_id: idDirectorK }).select('perfil_id')
      const { data: borraCompDir } = await director.from('cancionero_compartido').delete().eq('cancionero_id', idK).select('perfil_id')
      comprobar(
        'director@ (destinatario) no escribe ni borra los compartidos',
        (compDir?.length ?? 0) === 0 && (borraCompDir?.length ?? 0) === 0,
        `${compDir?.length ?? 0} / ${borraCompDir?.length ?? 0} filas`
      )

      // La marca «letra pública» es del director.
      const { data: marcaMus } = await musico.from('cantos').update({ letra_publica: true }).eq('id', cantoPrivado).select('id')
      comprobar('musico@ no marca «letra pública» en un canto', (marcaMus?.length ?? 0) === 0, `${marcaMus?.length ?? 0} filas`)
      const { data: marcaDir } = await director.from('cantos').update({ letra_publica: true }).eq('id', cantoPublico).select('id')
      comprobar('director@ marca «letra pública» en un canto', (marcaDir?.length ?? 0) === 1, `${marcaDir?.length ?? 0} filas`)

      // Enlace público.
      await musico.from('cancionero_cantos').insert({ cancionero_id: idK, coro_id: coroK, canto_id: cantoPrivado, orden: 2, rotulo: 'Despedida' })
      const token = randomBytes(16).toString('base64url')
      const { error: errToken } = await musico.from('cancioneros').update({ token_publico: token }).eq('id', idK)
      type Publico = { titulo: string; cantos: { titulo: string; rotulo: string | null; letra_publica: boolean; archivado: boolean; letra: string | null }[] } | null
      const { data: pub, error: errPub } = await anonK.rpc('cancionero_publico', { p_token: token })
      const programa = pub as Publico
      const textoPub = JSON.stringify(pub)
      comprobar(
        'sin sesión, el enlace muestra título y cantos; letra solo la marcada pública',
        !errToken && !errPub &&
          programa?.titulo === TITULO &&
          programa.cantos.length === 2 &&
          typeof programa.cantos[0].letra === 'string' &&
          programa.cantos[1].letra === null &&
          programa.cantos[1].rotulo === 'Despedida',
        errToken?.message ?? errPub?.message ?? textoPub?.slice(0, 160) ?? 'null'
      )
      // La letra va SIN acordes ni directivas: se quitan en la base, no en la página.
      const { data: cifradoPub } = await musico.from('cantos').select('cifrado').eq('id', cantoPublico).single()
      const palabras = ((cifradoPub?.cifrado as string | undefined) ?? '')
        .split('\n').filter((l) => !/^\s*\{.*\}\s*$/.test(l))
        .join(' ').replace(/\[[^\]]*\]/g, '').split(/\s+/).filter((w) => w.length >= 4).slice(0, 5)
      const letraPub = programa?.cantos?.[0]?.letra ?? ''
      comprobar(
        'el enlace trae la letra sin acordes ni directivas, con sus palabras',
        !!pub &&
          !(programa?.cantos ?? []).some((c) => /\[[^\]]*\]|\{[^}]*\}/.test(c.letra ?? '')) &&
          palabras.length > 0 && palabras.every((w) => letraPub.includes(w)),
        `palabras ${palabras.join(' ')} · ${letraPub.slice(0, 60).replace(/\n/g, ' / ')}`
      )
      comprobar(
        'el enlace no trae ids de nada',
        !!pub && ![idK, idMusicoK, coroK, cantoPublico, cantoPrivado].some((id) => textoPub.includes(id)) && !/"id"/.test(textoPub),
        pub ? 'sin ids' : 'sin respuesta'
      )

      const { data: pubMal } = await anonK.rpc('cancionero_publico', { p_token: randomBytes(16).toString('base64url') })
      comprobar('un token inventado devuelve null', pubMal === null, JSON.stringify(pubMal))

      const { data: anonDirecto } = await anonK.from('cancioneros').select('id')
      comprobar('sin sesión, leer la tabla cancioneros da 0 filas', (anonDirecto?.length ?? 0) === 0, `${anonDirecto?.length ?? 0} filas`)

      // musico@ deja el coro: no ve ni lo suyo, y su enlace se apaga. Nada se borra.
      // El vínculo se quita y se devuelve con la clave de servicio (el director
      // puede quitar pero no dar de alta: eso va por invitación).
      const secretaK = process.env.SUPABASE_SECRET_KEY
      if (!secretaK) {
        console.log('  ! sin SUPABASE_SECRET_KEY: se omite el caso «musico@ deja el coro»')
      } else {
        const servicioK = createClient(URL, secretaK, { auth: { autoRefreshToken: false, persistSession: false } })
        const { data: accesoMus } = await servicioK
          .from('coro_acceso').select('id, perfil_id, coro_id, rol_local, created_at')
          .eq('perfil_id', idMusicoK).eq('coro_id', coroK).single()
        await servicioK.from('coro_acceso').delete().eq('id', accesoMus?.id ?? '')
        try {
          const { data: verPropio } = await musico.from('cancioneros').select('id').eq('id', idK)
          comprobar('musico@ fuera del coro no ve su propio cancionero', (verPropio?.length ?? 0) === 0, `${verPropio?.length ?? 0} filas`)
          const { data: pubFuera } = await anonK.rpc('cancionero_publico', { p_token: token })
          comprobar('el enlace de quien dejó el coro devuelve null', pubFuera === null, JSON.stringify(pubFuera)?.slice(0, 80) ?? 'null')
        } finally {
          if (accesoMus) {
            const { error: errRestaurar } = await servicioK.from('coro_acceso').insert(accesoMus)
            if (errRestaurar) console.log(`  ! NO SE PUDO DEVOLVER el acceso de musico@: ${errRestaurar.message}`)
          }
        }
      }
    } finally {
      await director.from('cantos').update({ letra_publica: false }).eq('id', cantoPublico)
      await musico.from('cancioneros').delete().eq('id', idK)
    }
  }

  // --- Acto: enlaces públicos de canto y misa (2026-12-27) --------------------
  // Letra y acordes para quien tenga el enlace, sin cuenta. Solo el director
  // los crea, los ve y los borra; el token no lo lee ningún miembro.
  {
    const anonE = createClient(URL, PUBLISHABLE, { auth: { autoRefreshToken: false, persistSession: false } })
    const { data: cantoE } = await musico
      .from('cantos').select('id, coro_id, titulo').neq('estado', 'archivado').order('titulo').limit(1).single()
    const idCantoE = (cantoE?.id as string | undefined) ?? ''
    const coroE = (cantoE?.coro_id as string | undefined) ?? ''
    const { data: cantoAjenoE } = await ajeno.from('cantos').select('id').limit(1).single()
    const { data: misaE } = await director
      .from('misas').select('id, nombre').eq('coro_id', coroE).eq('archivada', false).limit(1).single()

    // Restos de una corrida que se cortó a la mitad.
    await director.from('enlaces_publicos').delete().eq('canto_id', idCantoE)
    if (misaE) await director.from('enlaces_publicos').delete().eq('misa_id', misaE.id)

    const tokenE = randomBytes(16).toString('base64url')
    const tokenM = randomBytes(16).toString('base64url')
    try {
      const { error: errMus } = await musico
        .from('enlaces_publicos').insert({ coro_id: coroE, canto_id: idCantoE, token: randomBytes(16).toString('base64url') })
      comprobar('musico@ no crea el enlace público de un canto', !!errMus, errMus ? 'rechazado' : 'SE ESCRIBIÓ')

      const { error: errAjeno } = await director
        .from('enlaces_publicos').insert({ coro_id: coroE, canto_id: cantoAjenoE?.id ?? '', token: randomBytes(16).toString('base64url') })
      comprobar('director@ no abre un canto de otro coro poniendo su coro', !!errAjeno, errAjeno ? 'rechazado' : 'SE ESCRIBIÓ')

      const { error: errDir } = await director
        .from('enlaces_publicos').insert({ coro_id: coroE, canto_id: idCantoE, token: tokenE })
      comprobar('director@ crea el enlace público de un canto de su coro', !errDir, errDir?.message ?? 'creado')

      const { data: verMus } = await musico.from('enlaces_publicos').select('token')
      comprobar('musico@ no ve ningún token', (verMus?.length ?? 0) === 0, `${verMus?.length ?? 0} filas`)
      const { data: verAnon } = await anonE.from('enlaces_publicos').select('token')
      comprobar('sin sesión, leer enlaces_publicos da 0 filas', (verAnon?.length ?? 0) === 0, `${verAnon?.length ?? 0} filas`)

      type CantoPub = { titulo: string; cifrado: string; tonalidad: string | null } | null
      const { data: pubE, error: errPubE } = await anonE.rpc('canto_publico', { p_token: tokenE })
      const cantoPub = pubE as CantoPub
      const textoE = JSON.stringify(pubE)
      comprobar(
        'sin sesión, el enlace trae el canto con letra y acordes',
        !errPubE && cantoPub?.titulo === cantoE?.titulo && /\[[^\]]+\]/.test(cantoPub?.cifrado ?? ''),
        errPubE?.message ?? textoE?.slice(0, 120) ?? 'null'
      )
      comprobar(
        'el enlace del canto no trae ids',
        !!pubE && ![idCantoE, coroE].some((id) => textoE.includes(id)) && !/"id"/.test(textoE),
        pubE ? 'sin ids' : 'sin respuesta'
      )
      const { data: pubMalE } = await anonE.rpc('canto_publico', { p_token: randomBytes(16).toString('base64url') })
      comprobar('un token de canto inventado devuelve null', pubMalE === null, JSON.stringify(pubMalE))

      const { data: borraMus } = await musico.from('enlaces_publicos').delete().eq('token', tokenE).select('id')
      comprobar('musico@ no apaga el enlace', (borraMus?.length ?? 0) === 0, `${borraMus?.length ?? 0} filas`)
      const { data: borraDir } = await director.from('enlaces_publicos').delete().eq('token', tokenE).select('id')
      const { data: pubApagado } = await anonE.rpc('canto_publico', { p_token: tokenE })
      comprobar(
        'director@ apaga el enlace y deja de servir',
        (borraDir?.length ?? 0) === 1 && pubApagado === null,
        `${borraDir?.length ?? 0} filas · ${JSON.stringify(pubApagado)?.slice(0, 40)}`
      )

      if (!misaE) {
        console.log('  ! sin una misa del coro: se omiten los casos del enlace de misa')
      } else {
        const { error: errMisa } = await director
          .from('enlaces_publicos').insert({ coro_id: coroE, misa_id: misaE.id, token: tokenM })
        type MisaPub = { nombre: string; cantos: { titulo: string; cifrado: string | null }[] } | null
        const { data: pubM } = await anonE.rpc('misa_publica', { p_token: tokenM })
        const misaPub = pubM as MisaPub
        const textoM = JSON.stringify(pubM)
        comprobar(
          'sin sesión, el enlace de la misa trae su nombre y sus cantos',
          !errMisa && misaPub?.nombre === misaE.nombre && Array.isArray(misaPub?.cantos),
          errMisa?.message ?? textoM?.slice(0, 120) ?? 'null'
        )
        comprobar(
          'el enlace de la misa no trae ids',
          !!pubM && ![misaE.id, coroE].some((id) => textoM.includes(id)) && !/"id"/.test(textoM),
          pubM ? 'sin ids' : 'sin respuesta'
        )
      }
    } finally {
      await director.from('enlaces_publicos').delete().eq('token', tokenE)
      await director.from('enlaces_publicos').delete().eq('token', tokenM)
    }
  }

  const fallidos = resultados.filter((r) => !r.ok)
  console.log(`\n${resultados.length - fallidos.length}/${resultados.length} comprobaciones en verde`)
  if (fallidos.length > 0) process.exit(1)
}

main().catch((e) => {
  console.error('✗ La verificación falló:', e.message ?? e)
  process.exit(1)
})
