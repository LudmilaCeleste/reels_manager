import type { Rubro } from './types'

export const rubros: readonly Rubro[] = ['gastronomia', 'tecnologia', 'estetica', 'hoteleria', 'fitness', 'moda', 'otro']

export const etiquetaRubro: Record<Rubro, string> = {
  gastronomia: 'Gastronomía',
  tecnologia: 'Tecnología y móviles',
  estetica: 'Estética y belleza',
  hoteleria: 'Hotelería y turismo',
  fitness: 'Gimnasio y deporte',
  moda: 'Moda y tiendas',
  otro: 'Otro',
}
