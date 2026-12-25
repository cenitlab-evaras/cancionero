import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'

/**
 * Las apariencias de botón del detalle de una celebración (dirección B,
 * 2026-12-25), sobre el Button de shadcn.
 *
 * Compactos a pedido del dueño («esto está muy grande, desproporcionado»):
 * 36 px a la vista, texto de 14 y el ícono de 16. El objetivo táctil sigue
 * siendo de 44 px (DESIGN.md · control táctil): lo pone un `::after`
 * transparente que sobresale 4 px por lado, no el tamaño visible.
 *
 * El borde es el de control (`border-input` = borde fuerte), no el de
 * separador. Solo «Empezar» va en el acento: es el único primario.
 */
const TACTIL = "relative after:absolute after:-inset-1 after:content-['']"
const BASE = cn(TACTIL, 'h-9 gap-1.5 rounded-[10px] px-3.5 text-sm font-bold')
const CONTORNO =
  'border-input bg-transparent text-texto hover:bg-superficie-alta dark:border-input dark:bg-transparent dark:hover:bg-superficie-alta'

export const BOTON_PRIMARIO = cn(buttonVariants({ size: 'lg' }), BASE, 'hover:bg-primary hover:brightness-110')

export const BOTON_CONTORNO = cn(buttonVariants({ variant: 'outline', size: 'lg' }), BASE, CONTORNO)

export const BOTON_ICONO = cn(buttonVariants({ variant: 'outline', size: 'icon-lg' }), TACTIL, 'size-9 rounded-[10px]', CONTORNO)

export const BOTON_FANTASMA = cn(
  buttonVariants({ variant: 'ghost', size: 'lg' }),
  TACTIL,
  'h-9 gap-1.5 rounded-[10px] px-2.5 text-sm font-semibold text-texto'
)

/**
 * Un enlace de texto subrayado (Cambiar, Ver la lista…), del mismo tamaño y
 * color que lo que lo rodea: se distingue por el subrayado, no por ser más
 * grande. Objetivo táctil de 44 px con el mismo `::after`.
 */
export const ENLACE_TEXTO = cn(
  "relative inline-flex min-h-6 items-center text-sm text-texto-tenue underline underline-offset-[3px] transition-colors hover:text-texto after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-['']"
)
