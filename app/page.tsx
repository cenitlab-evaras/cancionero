import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/sesion";
import { puede, rutaInicial } from "@/lib/permisos";
import { misasDelCoro, obtenerMisa } from "@/lib/datos/misas";
import { lecturasDeMisa } from "@/lib/datos/lecturas";
import { sugerenciasDeMisa } from "@/lib/datos/sugerencias";
import { hoyISO } from "@/lib/datos/historial";
import { agruparMisas, misaDeInicio } from "@/lib/motores/agenda";
import { misasPorDelante } from "@/lib/motores/inicio";
import { cuantoFalta, partesDeFecha } from "@/lib/motores/fecha";
import Cabecera from "@/app/componentes/cabecera";
import MiMisa from "./mi-misa";
import Ayuda from "@/app/componentes/ayuda";
import {
  IconoAgregar,
  IconoAlerta,
  IconoEditar,
  IconoLista,
  IconoReproducir,
  IconoSeguir,
} from "@/app/componentes/iconos";
import { tituloDe } from "@/lib/marca";
import TableroWidgets from "@/app/widgets/tablero";
import BuscadorHoy from "./buscador-hoy";
import { avisoDeGasto } from "@/lib/datos/gasto-ia";

export async function generateMetadata(): Promise<Metadata> {
  const sesion = await obtenerSesion();
  // La misma ruta es la portada de dos personas: el miembro ve «Mi misa» y el
  // director, la bandeja de «Hoy». El título lo dice (2026-12-05).
  return {
    title:
      sesion?.sujeto.rolLocal === "miembro"
        ? tituloDe("Mi celebración")
        : tituloDe("Hoy"),
  };
}

/**
 * Hoy: la bandeja de entrada del director (dirección Escenario, 2026-12-18).
 *
 * La próxima misa en caja suave con sus acciones («Empezar», «La misa»,
 * «Armar»), lo que pide atención (inscripciones, lecturas, sugerencias) y una
 * línea a las ya celebradas del año. La raíz sigue repartiendo con
 * `rutaInicial()` (PRD §8.3).
 */
export default async function Hoy() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/entrar");

  // A dónde va este usuario al entrar. Una sola fuente para el enrutamiento:
  // la raíz reparte con `rutaInicial()` (PRD §8.3).
  const destino = rutaInicial(sesion.sujeto, !!sesion.coroActivo);
  if (destino !== "/") redirect(destino);
  if (!sesion.coroActivo) redirect("/coros");

  // La misma ruta, dos portadas: el miembro ve su misa y el director, la
  // bandeja de entrada. Manda el rol en el coro, no el nivel (2026-12-05).
  if (sesion.sujeto.rolLocal === "miembro") return <MiMisa sesion={sesion} />;

  const coro = sesion.coroActivo;
  const hoy = hoyISO();
  const puedeEditarMisa = puede(sesion.sujeto, "editar_misa");
  const puedeVerSugerencias = puede(sesion.sujeto, "ver_sugerencias");

  const misas = await misasDelCoro(coro.id);
  const agenda = agruparMisas(misas, hoy);
  // La de hoy si la hay; si no, la próxima. Una lista sin fecha no es la
  // próxima misa (`misaDeInicio` ya lo decide así).
  const resumen = misaDeInicio(misas, hoy);
  const misa = resumen ? await obtenerMisa(resumen.id) : null;

  const porDelante = misasPorDelante(agenda.proximas, resumen, hoy);
  // `agruparMisas` cuenta la de hoy como ocurrida (el criterio del historial);
  // en la bandeja, «Ya celebradas» no la incluye.
  const pasadasEsteAnio = agenda.pasadas.filter(
    (m) =>
      m.fecha !== null && m.fecha < hoy && m.fecha.startsWith(hoy.slice(0, 4)),
  ).length;

  // Lo que pide atención, para la misa que está por delante. Las lecturas y las
  // propuestas son features aditivos: si fallan, la fila se degrada sin tumbar
  // la bandeja.
  // El aviso del tope semanal de la IA (2026-12-25): solo el admin, y solo
  // cuando el gasto pasó el porcentaje de aviso. Si falla, no se muestra.
  const avisoIA = puede(sesion.sujeto, "administrar_ia")
    ? await avisoDeGasto().catch(() => null)
    : null;

  const [lecturas, propuestas] = await Promise.all([
    misa ? lecturasDeMisa(misa.id).catch(() => []) : Promise.resolve([]),
    misa && puedeVerSugerencias
      ? sugerenciasDeMisa(misa.id).catch(() => [])
      : Promise.resolve([]),
  ]);

  return (
    <>
      <Cabecera sesion={sesion} acciones={<Ayuda />} />

      <main className="mx-auto w-full max-w-2xl px-5 pt-3 pb-10">
        <h1 className="titulo-pantalla leading-tight">Hoy</h1>
        {porDelante > 0 && (
          <p className="mt-1 text-sm text-texto-tenue">
            {porDelante === 1
              ? "1 celebración por delante"
              : `${porDelante} celebraciones por delante`}
          </p>
        )}

        {avisoIA && (
          <Link
            href="/admin/ia"
            className="tactil mt-3 flex min-h-12 items-center gap-3 rounded-[14px] border border-peligro/60 bg-superficie px-4 py-2 text-sm hover:bg-superficie-alta"
          >
            <IconoAlerta tamano={20} className="shrink-0 text-peligro" />
            <span className="min-w-0 flex-1">
              {avisoIA.nivel === "alcanzado"
                ? `La IA llegó al tope de esta semana (${avisoIA.porcentaje} %).`
                : `La IA ya gastó el ${avisoIA.porcentaje} % del tope de esta semana.`}{" "}
              <span className="text-acento underline underline-offset-2">
                Ver el gasto
              </span>
            </span>
          </Link>
        )}

        {/* El buscador va arriba de todo (el dueño, 2026-12-25): la gente
            buscaba cantos en «¿Qué quieres ver?» del widget. */}
        <BuscadorHoy />

        {resumen && misa ? (
          <>
            <section className="relative mt-4 rounded-[18px] border border-acento/30 bg-superficie p-4">
              <div className="flex items-start gap-3.5">
                <span className="w-11 shrink-0 text-center">
                  <span className="titulo-libro block text-[26px] leading-none">
                    {resumen.fecha ? partesDeFecha(resumen.fecha).dia : "—"}
                  </span>
                  <span className="block text-[12px] font-bold tracking-[0.1em] text-texto-tenue uppercase">
                    {resumen.fecha ? partesDeFecha(resumen.fecha).mes : "sin"}
                  </span>
                </span>

                <span className="min-w-0 flex-1 sm:pr-28">
                  <span className="flex flex-wrap items-center gap-2">
                    {resumen.fecha && cuantoFalta(resumen.fecha, hoy) && (
                      <span className="text-[12px] font-bold tracking-[0.12em] text-acento uppercase">
                        {cuantoFalta(resumen.fecha, hoy)}
                      </span>
                    )}
                    {resumen.fecha === null ? (
                      <Pill color="suave">Sin fecha</Pill>
                    ) : resumen.cantidadCantos === 0 ? (
                      <Pill color="falta">Sin cantos</Pill>
                    ) : (
                      <Pill color="lista">Lista</Pill>
                    )}
                  </span>
                  <span className="mt-1 block text-[23px] leading-[1.1] font-extrabold tracking-[-0.02em] text-texto">
                    {misa.nombre}
                  </span>
                  <span className="mt-1 block text-[13px] leading-snug text-texto-tenue">
                    {[
                      misa.lugar,
                      misa.cantos.length === 1
                        ? "1 canto"
                        : `${misa.cantos.length} cantos`,
                      misa.cantos.length === 0
                        ? null
                        : resumen.anotados === 1
                          ? "1 anotado"
                          : `${resumen.anotados} anotados`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </div>

              {/* 2026-12-27 · En pantalla ancha, «Empezar» y «La celebración»
                  son solo íconos (el nombre queda para el lector y el tooltip), arriba a la derecha de la tarjeta: a
                  todo el ancho de la tarjeta se veían gigantes. En el teléfono,
                  igual que antes. */}
              <div className="sm:absolute sm:top-4 sm:right-4 sm:flex sm:gap-2">
                {misa.cantos.length > 0 && (
                  <Link
                    href={`/misas/${misa.id}/${misa.cantos[0].id}`}
                    className="tactil mt-4 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-acento px-4 text-[18px] font-extrabold tracking-[-0.01em] text-sobre-acento transition-colors hover:brightness-110 sm:mt-0 sm:min-h-11 sm:w-11 sm:rounded-[10px] sm:px-0"
                    title="Empezar"
                  >
                    <IconoReproducir tamano={18} />
                    <span className="sm:sr-only">Empezar</span>
                  </Link>
                )}

                <div className="mt-2 flex gap-2 sm:mt-0">
                  <Link
                    href={`/misas/${misa.id}`}
                    className="tactil inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[14px] border border-borde-fuerte px-4 text-[14px] font-bold text-texto transition-colors hover:bg-superficie-alta sm:min-h-11 sm:w-11 sm:flex-none sm:rounded-[10px] sm:px-0"
                    title="La celebración"
                  >
                    <IconoLista tamano={18} />
                    <span className="sm:sr-only">La celebración</span>
                  </Link>
                  {puedeEditarMisa && misa.cantos.length === 0 && (
                    <Link
                      href={`/misas/${misa.id}/editar`}
                      className="tactil inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[14px] border border-borde-fuerte px-4 text-[14px] font-bold text-texto transition-colors hover:bg-superficie-alta sm:min-h-11 sm:w-11 sm:flex-none sm:rounded-[10px] sm:px-0"
                      title="Armar"
                    >
                      <IconoEditar tamano={18} />
                      <span className="sm:sr-only">Armar</span>
                    </Link>
                  )}
                </div>
              </div>
            </section>

            <h2 className="mt-7 text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">
              Lo que pide atención
            </h2>
            <div className="mt-1">
              <FilaAtencion
                href={`/misas/${misa.id}`}
                titulo="Inscripciones abiertas"
                meta={
                  resumen.anotados === 0
                    ? "Nadie se anotó todavía"
                    : resumen.anotados === 1
                      ? "1 anotado"
                      : `${resumen.anotados} anotados`
                }
                pildora={
                  <Pill color={resumen.anotados === 0 ? "falta" : "suave"}>
                    {resumen.anotados}
                  </Pill>
                }
              />
              <FilaAtencion
                href={`/misas/${misa.id}`}
                titulo="Lecturas de la celebración"
                meta={
                  lecturas.length === 0
                    ? "Sin lecturas cargadas"
                    : lecturas.length === 1
                      ? "1 lectura"
                      : `${lecturas.length} lecturas`
                }
                pildora={
                  <Pill color="suave">
                    {lecturas.length === 0 ? "Cargar" : "Ver"}
                  </Pill>
                }
              />
              {puedeVerSugerencias && (
                <FilaAtencion
                  href="/sugerencias"
                  titulo="Sugerencias del coro"
                  meta={
                    propuestas.length === 0
                      ? "Nadie propuso nada"
                      : propuestas.length === 1
                        ? "1 propuesta para revisar"
                        : `${propuestas.length} propuestas para revisar`
                  }
                  pildora={<Pill color="suave">Ver</Pill>}
                />
              )}
            </div>

            {pasadasEsteAnio > 0 && (
              <>
                <h2 className="mt-7 text-[12px] font-bold tracking-[0.12em] text-texto-tenue uppercase">
                  Ya celebradas este año
                </h2>
                <Link
                  href="/misas"
                  className="tactil flex w-full items-center gap-3 border-b border-borde py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-tight font-bold text-texto">
                      {pasadasEsteAnio === 1
                        ? "1 celebración"
                        : `${pasadasEsteAnio} celebraciones`}
                    </span>
                    <span className="block text-[13px] text-texto-tenue">
                      Ver en Celebraciones
                    </span>
                  </span>
                  <span className="text-[14px] font-bold text-acento">Ver</span>
                </Link>
              </>
            )}
          </>
        ) : puedeEditarMisa ? (
          // Sin misa por delante, un solo camino y sin texto (el dueño,
          // 2026-12-25: «lo más sencillo posible»): armar la próxima.
          <Link
            href="/misas/nueva"
            className="tactil mt-4 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-acento px-4 text-[18px] font-extrabold tracking-[-0.01em] text-sobre-acento transition-colors hover:brightness-110"
          >
            <IconoAgregar tamano={18} />
            Nueva celebración
          </Link>
        ) : null}

        <TableroWidgets sesion={sesion} />
      </main>
    </>
  );
}

function FilaAtencion({
  href,
  titulo,
  meta,
  pildora,
}: {
  href: string;
  titulo: string;
  meta: string;
  pildora: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="tactil flex w-full items-center gap-3 border-b border-borde py-3 text-left last:border-b-0"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] leading-tight font-bold text-texto">
          {titulo}
        </span>
        <span className="mt-0.5 block text-[13px] text-texto-tenue">
          {meta}
        </span>
      </span>
      {pildora}
      <IconoSeguir tamano={18} className="shrink-0 text-texto-tenue" />
    </Link>
  );
}

function Pill({
  children,
  color = "suave",
}: {
  children: React.ReactNode;
  color?: "lista" | "falta" | "suave" | "acento";
}) {
  const clases = {
    lista: "bg-exito/15 text-exito",
    falta: "bg-peligro/15 text-peligro",
    suave: "bg-superficie-alta text-texto-tenue",
    acento: "bg-acento text-sobre-acento",
  }[color];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12px] font-bold ${clases}`}
    >
      {children}
    </span>
  );
}
