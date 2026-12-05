import { backend } from '../data/backend'
import { COLECCION, deIdea } from '../data/mappers'
import { bancoDeIdeas, VERSION_BANCO_IDEAS } from '../domain/bancoIdeas'
import type { EstadoIdea, Idea, VideoPlan } from '../domain/types'
import { guardarVideo } from './plan'

/**
 * Carga en la base las ideas del banco que vienen con la app. Solo hace algo la
 * primera vez (o cuando sube VERSION_BANCO_IDEAS): las que ya existen no se
 * tocan, así no se pierde lo que se marcó. Devuelve cuántas agregó.
 */
export async function sembrarBancoDeIdeas(ahora: Date = new Date()): Promise<number> {
  const b = backend()
  const marca = (await b.getAll(COLECCION.config)).find((d) => d.id === 'ideas')
  if (typeof marca?.data.bancoVersion === 'number' && marca.data.bancoVersion >= VERSION_BANCO_IDEAS) return 0

  let agregadas = 0
  for (const { id, ...idea } of bancoDeIdeas) {
    const datos: Omit<Idea, 'id'> = { ...idea, abonoId: null, origen: 'banco', estado: 'nueva', creadaEn: ahora }
    if (await b.createIfMissing(COLECCION.ideas, id, deIdea(datos))) agregadas++
  }
  await b.set(COLECCION.config, 'ideas', { bancoVersion: VERSION_BANCO_IDEAS })
  return agregadas
}

export async function cambiarEstadoIdea(id: string, estado: EstadoIdea): Promise<void> {
  await backend().update(COLECCION.ideas, id, { estado })
}

/**
 * Pasa una idea al Plan de videos: crea el video en la etapa "Guion" con la idea
 * en las notas, y la marca como "en el plan".
 */
export async function pasarIdeaAlPlan(idea: Idea, abonoId: string | null, fechaPublicacion: Date | null = null, ahora: Date = new Date()): Promise<VideoPlan> {
  const notas = [
    idea.formato && `Formato: ${idea.formato}`,
    idea.gancho && `Gancho: ${idea.gancho}`,
    idea.pasos.length > 0 && `Cómo grabarla:\n${idea.pasos.map((p) => `• ${p}`).join('\n')}`,
    idea.audio && `Audio: ${idea.audio}`,
  ]
    .filter(Boolean)
    .join('\n\n')

  const video = await guardarVideo({ titulo: idea.titulo, abonoId, cliente: '', etapa: 'guion', fechaPublicacion, notas, ideaId: idea.id }, undefined, ahora)
  await cambiarEstadoIdea(idea.id, 'en_plan')
  return video
}
