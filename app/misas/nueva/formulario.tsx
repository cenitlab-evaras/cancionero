'use client'

import { useState, useTransition } from 'react'
import { crearMisa } from '../acciones'
import { clasesBotonIcono } from '@/app/componentes/boton-icono'

const CAMPO =
  'h-11 rounded-lg border border-borde-fuerte bg-superficie px-3 text-texto transition-colors placeholder:text-texto-tenue hover:border-texto-tenue focus:border-acento'

export default function FormularioMisa() {
  const [nombre, setNombre] = useState('')
  const [fecha, setFecha] = useState('')
  const [tipo, setTipo] = useState<'' | 'matrimonio' | 'bautizo' | 'ensayo'>('')
  const [error, setError] = useState<string | null>(null)
  const [pendiente, empezar] = useTransition()

  function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    empezar(async () => {
      // La acción redirige sola cuando sale bien; si vuelve, es que falló.
      const r = await crearMisa({ nombre, fecha, tipo })
      if (r && !r.ok) setError(r.error)
    })
  }

  return (
    <form onSubmit={guardar} className="mt-6 flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-texto-tenue">Nombre</span>
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Misa del domingo"
          required
          className={CAMPO}
        />
      </label>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-sm text-texto-tenue">Tipo</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2 min-[400px]:grid-cols-4">
          {(
            [
              ['', 'Misa'],
              ['matrimonio', 'Matrimonio'],
              ['bautizo', 'Bautizo'],
              ['ensayo', 'Ensayo'],
            ] as const
          ).map(([valor, texto]) => (
            <button
              key={valor || 'misa'}
              type="button"
              aria-pressed={tipo === valor}
              onClick={() => setTipo(valor)}
              className={`tactil min-h-11 rounded-lg border text-[15px] font-bold transition-colors ${
                tipo === valor ? 'border-acento bg-acento/15 text-texto' : 'border-borde-fuerte text-texto-tenue'
              }`}
            >
              {texto}
            </button>
          ))}
        </div>
        {tipo && (
          <span className="text-sm text-texto-tenue">
            {tipo === 'matrimonio'
              ? 'Suma Entrada, Firma y Salida de los novios, y sugiere primero los cantos para matrimonio.'
              : tipo === 'bautizo'
                ? 'Suma el Rito del agua y la Entrega de la luz, y sugiere primero los cantos para bautizo.'
                : 'Sin momentos fijos: una lista libre con los cantos que quieras ensayar.'}
          </span>
        )}
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-texto-tenue">Fecha</span>
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className={CAMPO}
        />
        {/* Sin fecha también vale: un ensayo o una lista de trabajo no la tiene
            (PRD §18-6). Se dice acá para que el campo vacío no parezca un olvido. */}
        <span className="text-sm text-texto-tenue">
          Puedes dejarla vacía si todavía no sabes cuándo es.
        </span>
      </label>

      {error && (
        <p role="status" className="text-sm text-peligro">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pendiente || nombre.trim() === ''}
        className={clasesBotonIcono('lleno', 'mt-2 text-base')}
      >
        {pendiente ? 'Creando…' : 'Crear la celebración'}
      </button>
    </form>
  )
}
