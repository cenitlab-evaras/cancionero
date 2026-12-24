"use client";

import { useEffect, useState } from "react";

/**
 * Un widget que se pliega tocando su título (el dueño, 2026-12-24). Lo
 * plegado se recuerda en este teléfono (localStorage), no en la base: es una
 * preferencia de pantalla, no un dato del coro.
 */
export default function WidgetPlegable({
  id,
  titulo,
  detalle,
  esquina,
  children,
}: {
  id: string;
  titulo: string;
  detalle: string | null;
  /** Va junto al título, fuera del botón que pliega (no se anidan botones). */
  esquina?: React.ReactNode;
  children: React.ReactNode;
}) {
  const clave = `widget-plegado:${id}`;
  const [abierto, setAbierto] = useState(true);

  useEffect(() => {
    // Leer lo guardado solo en el cliente, después de hidratar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(clave) === "1") setAbierto(false);
  }, [clave]);

  const alternar = () => {
    const siguiente = !abierto;
    setAbierto(siguiente);
    if (siguiente) localStorage.removeItem(clave);
    else localStorage.setItem(clave, "1");
  };

  return (
    <article className="rounded-[18px] border border-borde bg-superficie px-4 py-3">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={alternar}
          aria-expanded={abierto}
          className="tactil flex min-w-0 flex-1 items-center gap-2 py-1 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] leading-tight font-bold text-texto">
              {titulo}
            </span>
            {detalle && (
              <span className="mt-0.5 block text-[12px] text-texto-tenue">
                {detalle}
              </span>
            )}
          </span>
          <span
            aria-hidden
            className={`shrink-0 text-texto-tenue transition-transform ${abierto ? "rotate-180" : ""}`}
          >
            ▾
          </span>
          <span className="sr-only">{abierto ? "Plegar" : "Desplegar"}</span>
        </button>
        {esquina}
      </div>
      {abierto && <div className="pb-1">{children}</div>}
    </article>
  );
}
