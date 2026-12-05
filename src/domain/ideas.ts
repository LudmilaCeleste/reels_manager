import type { Abono, Idea, TipoIdea } from './types'

export const tiposIdea: readonly TipoIdea[] = ['gracioso', 'marketing', 'tendencia', 'educativo']

export const etiquetaTipoIdea: Record<TipoIdea, string> = {
  gracioso: 'Graciosa',
  marketing: 'Marketing',
  tendencia: 'Tendencia',
  educativo: 'Educativa',
}

/**
 * Las ideas que le sirven a un cliente: las pensadas para él (las de la IA) y
 * las del banco de su rubro. Si el cliente todavía no tiene rubro, solo las suyas.
 */
export function ideasDeCliente(ideas: Idea[], cliente: Pick<Abono, 'id' | 'rubro'>): Idea[] {
  return ideas.filter((i) => i.abonoId === cliente.id || (i.abonoId === null && cliente.rubro !== null && i.rubro === cliente.rubro))
}

/** Las ideas de todos los clientes con los que se trabaja (sin repetir). */
export function ideasDeClientes(ideas: Idea[], clientes: Pick<Abono, 'id' | 'rubro'>[]): Idea[] {
  const ids = new Set(clientes.flatMap((c) => ideasDeCliente(ideas, c).map((i) => i.id)))
  return ideas.filter((i) => ids.has(i.id))
}

/** Para la lista: primero las guardadas, después las de la IA (más nuevas primero) y después el banco. */
export function ordenarIdeas(ideas: Idea[]): Idea[] {
  const peso = (i: Idea) => (i.estado === 'guardada' ? 0 : i.origen !== 'banco' ? 1 : 2)
  return [...ideas].sort((a, b) => peso(a) - peso(b) || b.creadaEn.getTime() - a.creadaEn.getTime() || a.titulo.localeCompare(b.titulo, 'es'))
}
