import { diasHasta } from '../lib/dates'
import type { EtapaVideo, EventoCalendario, VideoPlan } from './types'

/** Las etapas en orden. `publicado` es el final: ahí el video ya no pide nada. */
export const etapas: readonly EtapaVideo[] = ['idea', 'guion', 'grabar', 'editar', 'publicar', 'publicado']

export const etiquetaEtapa: Record<EtapaVideo, string> = {
  idea: 'Idea',
  guion: 'Guion',
  grabar: 'Grabar',
  editar: 'Editar',
  publicar: 'Publicar',
  publicado: 'Publicado',
}

/** Qué hay que hacer con un video que está en esa etapa (en infinitivo, para botones y avisos). */
export const accionDeEtapa: Record<EtapaVideo, string> = {
  idea: 'Pensar el guion',
  guion: 'Escribir el guion',
  grabar: 'Grabarlo',
  editar: 'Editarlo',
  publicar: 'Publicarlo',
  publicado: 'Listo',
}

export function siguienteEtapa(etapa: EtapaVideo): EtapaVideo | null {
  const i = etapas.indexOf(etapa)
  return i < etapas.length - 1 ? etapas[i + 1] : null
}

export function etapaAnterior(etapa: EtapaVideo): EtapaVideo | null {
  const i = etapas.indexOf(etapa)
  return i > 0 ? etapas[i - 1] : null
}

export interface ProximoPaso {
  video: VideoPlan
  /** "Atrasado 2 días", "Para hoy", "Para mañana", "Para el 12/12" o "Sin fecha". */
  cuando: string
  urgente: boolean
}

/**
 * Lo que conviene encarar primero entre los videos que faltan: primero los
 * atrasados y los de hoy, después los que vencen antes, y entre los de la misma
 * fecha, los que están más cerca de terminarse (sacarlos de encima libera la
 * cabeza). Los que no tienen fecha van al final.
 */
export function queHagoAhora(videos: VideoPlan[], hoy: Date, cuantos = 3): ProximoPaso[] {
  const pendientes = videos.filter((v) => v.etapa !== 'publicado')
  const dias = (v: VideoPlan) => (v.fechaPublicacion ? diasHasta(v.fechaPublicacion, hoy) : Number.POSITIVE_INFINITY)

  return [...pendientes]
    .sort((a, b) => dias(a) - dias(b) || etapas.indexOf(b.etapa) - etapas.indexOf(a.etapa) || a.creadoEn.getTime() - b.creadoEn.getTime())
    .slice(0, cuantos)
    .map((video) => {
      const d = dias(video)
      if (!Number.isFinite(d)) return { video, cuando: 'Sin fecha', urgente: false }
      if (d < 0) return { video, cuando: d === -1 ? 'Atrasado 1 día' : `Atrasado ${-d} días`, urgente: true }
      if (d === 0) return { video, cuando: 'Para hoy', urgente: true }
      if (d === 1) return { video, cuando: 'Para mañana', urgente: false }
      const f = video.fechaPublicacion!
      return { video, cuando: `Para el ${f.getDate()}/${f.getMonth() + 1}`, urgente: false }
    })
}

/** Cuántos videos de un cliente hay en cada etapa (sin contar los publicados). */
export function cuentaPorEtapa(videos: VideoPlan[]): Record<EtapaVideo, number> {
  const cuenta = Object.fromEntries(etapas.map((e) => [e, 0])) as Record<EtapaVideo, number>
  for (const v of videos) cuenta[v.etapa]++
  return cuenta
}

/** Los eventos del calendario de los videos del plan tienen este prefijo en el id. */
export const prefijoIdVideoPlan = 'video-plan-'
export const esVideoDelPlan = (e: { id: string }): boolean => e.id.startsWith(prefijoIdVideoPlan)

/**
 * Los videos del plan que tienen fecha de publicación, como eventos del calendario,
 * para los días entre `desde` y `hasta` (inclusive). Aparecen solos; los ya
 * publicados llevan "✓" adelante (y por eso no avisan).
 */
export function videosComoEventos(videos: VideoPlan[], desde: Date, hasta: Date, nombreCliente: (v: VideoPlan) => string = (v) => v.cliente): EventoCalendario[] {
  const inicio = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate()).getTime()
  const fin = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate()).getTime()
  return videos
    .filter((v) => v.fechaPublicacion !== null && v.fechaPublicacion.getTime() >= inicio && v.fechaPublicacion.getTime() <= fin + 86_399_999)
    .map((v) => {
      const cliente = nombreCliente(v)
      return {
        id: `${prefijoIdVideoPlan}${v.id}`,
        titulo: `${v.etapa === 'publicado' ? '✓ ' : ''}Video: ${v.titulo}`,
        fecha: v.fechaPublicacion!,
        descripcion: [etiquetaEtapa[v.etapa], cliente].filter(Boolean).join(' · '),
        colaboracionId: null,
        tipo: 'video' as const,
        abonoId: v.abonoId,
      }
    })
}

