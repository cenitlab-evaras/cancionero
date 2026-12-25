import type { ReactNode } from 'react'
import { ProveedorEdicion } from './edicion'

/**
 * El layout de la ficha solo sostiene el estado del modo «Editar acordes»
 * (`edicion.tsx`): un layout no se desmonta al cambiar `?editar=1`, así que
 * «atrás» sale del modo sin perder los cambios sin guardar. No emite DOM: el
 * `<main>` de la página sigue siendo hijo directo del `<body>`.
 */
export default function LayoutCanto({ children }: { children: ReactNode }) {
  return <ProveedorEdicion>{children}</ProveedorEdicion>
}
