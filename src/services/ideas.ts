import { backend } from '../data/backend'
import { COLECCION, deIdea } from '../data/mappers'
import { bancoDeIdeas, VERSION_BANCO_IDEAS } from '../domain/bancoIdeas'
import { ErrorDeValidacion, type EstadoIdea, type Idea, type Rubro, type VideoPlan } from '../domain/types'
import { nuevoId } from '../lib/ids'
import { analizarUrlVideo } from '../lib/videos'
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

  // Las del banco que se borraron a propósito no vuelven.
  const borradas = Array.isArray(marca?.data.bancoBorradas) ? (marca.data.bancoBorradas as string[]) : []
  let agregadas = 0
  for (const { id, ...idea } of bancoDeIdeas) {
    if (borradas.includes(id)) continue
    const datos: Omit<Idea, 'id'> = { ...idea, ejemploUrl: '', ejemploNota: '', abonoId: null, origen: 'banco', estado: 'nueva', creadaEn: ahora }
    if (await b.createIfMissing(COLECCION.ideas, id, deIdea(datos))) agregadas++
  }
  await b.set(COLECCION.config, 'ideas', { bancoVersion: VERSION_BANCO_IDEAS, bancoBorradas: borradas })
  return agregadas
}

/**
 * Borra ideas para siempre. Las del banco se anotan como borradas para que no
 * vuelvan a aparecer cuando se agreguen ideas nuevas al banco.
 */
export async function eliminarIdeas(ideas: Idea[]): Promise<void> {
  const b = backend()
  await b.removeMany(
    COLECCION.ideas,
    ideas.map((i) => i.id),
  )
  const delBanco = ideas.filter((i) => i.origen === 'banco')
  if (delBanco.length === 0) return
  await b.createIfMissing(COLECCION.config, 'ideas', { bancoVersion: VERSION_BANCO_IDEAS, bancoBorradas: [] })
  for (const i of delBanco) await b.arrayAdd(COLECCION.config, 'ideas', 'bancoBorradas', i.id)
}

export async function cambiarEstadoIdea(id: string, estado: EstadoIdea): Promise<void> {
  await backend().update(COLECCION.ideas, id, { estado })
}

/**
 * Pone (o saca, con '') el video de ejemplo de una idea. Solo acepta links de
 * videos de Instagram o TikTok; los guarda limpios. Devuelve si lo aceptó.
 */
export async function cambiarEjemploIdea(id: string, url: string, nota = ''): Promise<boolean> {
  if (url.trim() === '') {
    await backend().update(COLECCION.ideas, id, { ejemploUrl: '', ejemploNota: '' })
    return true
  }
  const video = analizarUrlVideo(url)
  if (!video) return false
  await backend().update(COLECCION.ideas, id, { ejemploUrl: video.url, ejemploNota: nota.trim() })
  return true
}

export interface DatosIdeaPropia {
  titulo: string
  /** Para qué cliente es (de ahí sale el rubro), o null si es para el rubro en general. */
  abonoId: string | null
  rubro: Rubro
  ejemploUrl: string
  ejemploNota: string
}

/**
 * Guarda como idea un video que mandaron desde Instagram o TikTok (o que pegaron
 * a mano). Queda guardada (con estrella), con el video como ejemplo.
 */
export async function agregarIdeaPropia(datos: DatosIdeaPropia, ahora: Date = new Date()): Promise<Idea> {
  const video = analizarUrlVideo(datos.ejemploUrl)
  if (!video) throw new ErrorDeValidacion('El link tiene que ser de un video de Instagram o de TikTok.')
  const titulo = datos.titulo.trim()
  if (!titulo) throw new ErrorDeValidacion('Poné un título corto para reconocer la idea.')
  const idea: Omit<Idea, 'id'> = {
    titulo,
    rubro: datos.rubro,
    tipo: 'tendencia',
    formato: '',
    gancho: '',
    pasos: [],
    audio: '',
    ejemploUrl: video.url,
    ejemploNota: datos.ejemploNota.trim(),
    abonoId: datos.abonoId,
    origen: 'propia',
    estado: 'guardada',
    creadaEn: ahora,
  }
  const id = nuevoId()
  await backend().set(COLECCION.ideas, id, deIdea(idea))
  return { id, ...idea }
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
    idea.ejemploUrl && `Video de ejemplo: ${idea.ejemploUrl}`,
  ]
    .filter(Boolean)
    .join('\n\n')

  const video = await guardarVideo({ titulo: idea.titulo, abonoId, cliente: '', etapa: 'guion', fechaPublicacion, notas, ideaId: idea.id }, undefined, ahora)
  await cambiarEstadoIdea(idea.id, 'en_plan')
  return video
}
