/**
 * Las misas guardadas en ESTE teléfono para leerlas sin señal (piloto, P17).
 *
 * Solo navegador: `localStorage` y el service worker. Las reglas (cuáles se
 * guardan, cuántas, cómo se validan) son del motor puro `sin-conexion`; esto es
 * el pegamento. Todo falla en silencio: sin almacenamiento (modo privado,
 * lleno) la app sigue funcionando con señal, que es lo de siempre.
 */
import {
  CLAVE_SIN_CONEXION,
  guardadasVigentes,
  leerGuardadas,
  type MisaSinConexion,
} from './motores/sin-conexion'
import { fechaEnZona } from './motores/fecha'
import {
  CLAVE_CANCIONEROS_SIN_CONEXION,
  cancionerosVigentes,
  leerCancionerosGuardados,
  type CancioneroSinConexion,
} from './motores/cancionero'

const hoy = () => fechaEnZona(new Date())

function leerCrudo(): string | null {
  try {
    return localStorage.getItem(CLAVE_SIN_CONEXION)
  } catch {
    return null
  }
}

export function misasGuardadas(crudo: string | null = leerCrudo()): MisaSinConexion[] {
  return guardadasVigentes(leerGuardadas(crudo), hoy())
}

/** Guarda (o reemplaza) una misa. Devuelve si quedó guardada. */
export function guardarMisa(misa: MisaSinConexion): boolean {
  try {
    const lista = guardadasVigentes([...leerGuardadas(leerCrudo()), misa], hoy())
    localStorage.setItem(CLAVE_SIN_CONEXION, JSON.stringify(lista))
    return lista.some((m) => m.misaId === misa.misaId && m.guardadaEn === misa.guardadaEn)
  } catch {
    return false
  }
}

// --- Cancioneros personales (2026-12-25) -------------------------------------

function leerCrudoCancioneros(): string | null {
  try {
    return localStorage.getItem(CLAVE_CANCIONEROS_SIN_CONEXION)
  } catch {
    return null
  }
}

export function cancionerosGuardados(crudo: string | null = leerCrudoCancioneros()): CancioneroSinConexion[] {
  return cancionerosVigentes(leerCancionerosGuardados(crudo))
}

/** Guarda (o reemplaza) un cancionero. Devuelve si quedó guardado. */
export function guardarCancionero(c: CancioneroSinConexion): boolean {
  try {
    const lista = cancionerosVigentes([...leerCancionerosGuardados(leerCrudoCancioneros()), c])
    localStorage.setItem(CLAVE_CANCIONEROS_SIN_CONEXION, JSON.stringify(lista))
    return lista.some((x) => x.cancioneroId === c.cancioneroId && x.guardadoEn === c.guardadoEn)
  } catch {
    return false
  }
}

/** Al salir de la cuenta: el teléfono no se queda con las misas ni los cancioneros. */
export function olvidarMisas() {
  try {
    localStorage.removeItem(CLAVE_SIN_CONEXION)
    localStorage.removeItem(CLAVE_CANCIONEROS_SIN_CONEXION)
  } catch {
    // Sin almacenamiento no había nada guardado.
  }
}

/**
 * Registra el service worker que muestra `/sin-conexion` cuando una página no
 * carga, y le pide refrescar su copia (la página y sus archivos) mientras hay
 * señal. Solo en producción: en desarrollo los archivos cambian a cada rato.
 */
export function registrarTrabajador() {
  if (process.env.NODE_ENV !== 'production') return
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then(async (registro) => {
      await navigator.serviceWorker.ready
      registro.active?.postMessage('refrescar')
    })
    .catch(() => {
      // Sin service worker se pierde solo el respaldo sin señal.
    })
}
