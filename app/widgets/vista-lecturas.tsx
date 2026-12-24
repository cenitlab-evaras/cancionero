/**
 * Las lecturas de hoy en un widget: cada parte con su cita, y el texto se
 * abre al tocarla. Sin estado: `<details>` hace el trabajo, también sin JS.
 */
export default function VistaLecturas({
  partes,
  fuente,
}: {
  partes: { nombre: string; referencia: string; texto: string }[]
  fuente: string | null
}) {
  if (partes.length === 0) {
    return (
      <p className="mt-2 text-[14px] text-texto-tenue">
        No se pudieron traer las lecturas de hoy. Vuelve a intentar más tarde.
      </p>
    )
  }
  return (
    <div className="mt-2">
      {partes.map((p) => (
        <details key={p.nombre} className="group border-b border-borde last:border-b-0">
          <summary className="tactil flex cursor-pointer list-none items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-texto">{p.nombre}</span>
              {p.referencia && <span className="block text-[13px] text-texto-tenue">{p.referencia}</span>}
            </span>
            <span aria-hidden className="text-texto-tenue transition-transform group-open:rotate-180">▾</span>
          </summary>
          <p className="pb-3 text-[15px] leading-relaxed whitespace-pre-line text-texto">{p.texto}</p>
        </details>
      ))}
      {fuente && (
        <a href={fuente} target="_blank" rel="noreferrer" className="mt-2 block text-[12px] text-texto-tenue underline">
          Fuente: Eucaristía Diaria
        </a>
      )}
    </div>
  )
}
