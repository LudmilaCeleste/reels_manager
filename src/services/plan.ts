import { backend } from '../data/backend'
import { COLECCION, deVideo } from '../data/mappers'
import { ErrorDeValidacion, type EtapaVideo, type VideoPlan } from '../domain/types'
import { nuevoId } from '../lib/ids'

export interface DatosVideo {
  titulo: string
  abonoId: string | null
  cliente: string
  etapa: EtapaVideo
  fechaPublicacion: Date | null
  notas: string
  ideaId?: string | null
}

const soloFecha = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate())

/** Crea un video en el plan o edita uno existente. Devuelve el video guardado. */
export async function guardarVideo(datos: DatosVideo, existente?: VideoPlan, ahora: Date = new Date()): Promise<VideoPlan> {
  if (datos.titulo.trim() === '') throw new ErrorDeValidacion('Poné de qué es el video')
  const video: VideoPlan = {
    id: existente?.id ?? nuevoId(),
    titulo: datos.titulo.trim(),
    abonoId: datos.abonoId,
    cliente: datos.abonoId ? '' : datos.cliente.trim(),
    etapa: datos.etapa,
    fechaPublicacion: datos.fechaPublicacion ? soloFecha(datos.fechaPublicacion) : null,
    notas: datos.notas.trim(),
    ideaId: datos.ideaId !== undefined ? datos.ideaId : (existente?.ideaId ?? null),
    creadoEn: existente?.creadoEn ?? ahora,
    actualizadoEn: ahora,
  }
  const { id, ...resto } = video
  await backend().set(COLECCION.videosPlan, id, deVideo(resto))
  return video
}

/** Pasa un video a otra etapa (por ejemplo de "Grabar" a "Editar"). */
export async function moverVideo(id: string, etapa: EtapaVideo, ahora: Date = new Date()): Promise<void> {
  await backend().update(COLECCION.videosPlan, id, { etapa, actualizadoEn: ahora })
}

export async function eliminarVideo(id: string): Promise<void> {
  await backend().remove(COLECCION.videosPlan, id)
}

/** Borra de una vez los videos ya publicados, para despejar la lista. */
export async function eliminarPublicados(videos: VideoPlan[]): Promise<void> {
  const publicados = videos.filter((v) => v.etapa === 'publicado')
  if (publicados.length > 0) await backend().removeMany(COLECCION.videosPlan, publicados.map((v) => v.id))
}
