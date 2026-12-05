import {
  AtSign,
  CalendarDays,
  Clapperboard,
  Handshake,
  Inbox,
  Lightbulb,
  ListChecks,
  Megaphone,
  SquareKanban,
  StickyNote,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type ClaveBadge = 'tareas' | 'consultas'

export interface ItemNav {
  ruta: string
  etiqueta: string
  /** Para la barra de abajo del celular, si la etiqueta es larga. */
  etiquetaCorta?: string
  icono: LucideIcon
  badge?: ClaveBadge
}

/** Las secciones de la app. Primero lo del día a día con los videos: el plan y las ideas. */
export const secciones: ItemNav[] = [
  { ruta: '/plan', etiqueta: 'Plan de videos', etiquetaCorta: 'Plan', icono: SquareKanban },
  { ruta: '/ideas', etiqueta: 'Ideas', icono: Lightbulb },
  { ruta: '/reels', etiqueta: 'Reels', icono: Clapperboard },
  { ruta: '/colaboraciones', etiqueta: 'Colaboraciones', etiquetaCorta: 'Colabs', icono: Handshake },
  { ruta: '/ganancias', etiqueta: 'Ganancias', icono: Wallet },
  { ruta: '/tareas', etiqueta: 'Tareas', icono: ListChecks, badge: 'tareas' },
  { ruta: '/calendario', etiqueta: 'Calendario', icono: CalendarDays },
  { ruta: '/cuentas', etiqueta: 'Cuentas IG', icono: AtSign },
  { ruta: '/propuestas', etiqueta: 'Propuestas', icono: Megaphone },
  { ruta: '/consultas', etiqueta: 'Consultas', icono: Inbox, badge: 'consultas' },
  { ruta: '/notas', etiqueta: 'Notas', icono: StickyNote },
  { ruta: '/cuenta', etiqueta: 'Cuenta', icono: UserRound },
]

/** Las que van siempre en la barra de abajo del celular; el resto va en "Más". */
export const rutasPrincipalesMovil = ['/plan', '/tareas', '/ideas', '/calendario']
