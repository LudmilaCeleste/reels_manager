export type EstadoColaboracion = 'confirmada' | 'pagada' | 'publicada'

export interface Colaboracion {
  id: string
  nombreCliente: string
  descripcion: string
  estado: EstadoColaboracion
  instagramCliente: string
  notasCliente: string
  reelId: string | null
  precio: number | null
  fecha: Date | null
}

/** `abono` = reel de un cliente fijo (abono mensual). */
export type CategoriaReel = 'ejemplo' | 'colaboracion' | 'abono'

export interface Reel {
  id: string
  urlInstagram: string
  descripcion: string
  categoria: CategoriaReel
  colaboracionId: string | null
  /** El cliente fijo al que pertenece, si la categoría es `abono`. */
  abonoId: string | null
  /** Para ir organizando los de ejemplo: ya se miró (o ya se usó como inspiración). */
  visto: boolean
}

/** Qué clase de cosa es un evento del calendario (define su color). */
/** `video` = un video del Plan con fecha de publicación (aparece solo; no se carga a mano). */
export type TipoEvento = 'evento' | 'colaboracion' | 'abono' | 'tarea' | 'reunion' | 'grabacion' | 'video'

export interface EventoCalendario {
  id: string
  titulo: string
  fecha: Date
  descripcion: string
  colaboracionId: string | null
  /** Los eventos viejos no lo tienen: en ese caso se deduce del id (ver `tipoDeEvento`). */
  tipo: TipoEvento | null
  abonoId: string | null
}

/** El rubro de un cliente, para filtrar ideas de videos. */
export type Rubro = 'gastronomia' | 'tecnologia' | 'estetica' | 'hoteleria' | 'fitness' | 'moda' | 'otro'

/** Colores a elegir para reconocer a cada abono (ver `coloresAbono`). */
export type ColorAbono = 'celeste' | 'azul' | 'indigo' | 'violeta' | 'rosa' | 'rojo' | 'naranja' | 'amarillo' | 'lima' | 'verde' | 'gris'

export interface Abono {
  id: string
  nombreCliente: string
  instagramCliente: string
  descripcion: string
  montoMensual: number
  /** Día del mes en que se espera el pago (1 a 31). */
  diaCobro: number
  /** Primer mes que se cobra (siempre el día 1). */
  desde: Date
  activo: boolean
  /** Meses ya cobrados, con formato "2026-10". */
  mesesPagados: string[]
  /** Color con el que se ve en el calendario; sin elegir, celeste. */
  color: ColorAbono | null
  /** A qué se dedica el cliente: sirve para mostrarle ideas de videos que le van. */
  rubro: Rubro | null
}

export type FrecuenciaTarea = 'semanal' | 'mensual'

export interface Tarea {
  id: string
  titulo: string
  descripcion: string
  cliente: string
  fechaLimite: Date | null
  hecha: boolean
  agregarAlCalendario: boolean
  reglaId: string | null
  creadaEn: Date
}

export interface ReglaTarea {
  id: string
  titulo: string
  cantidad: number
  frecuencia: FrecuenciaTarea
  /** Semanal: 1 (lunes) a 7 (domingo). Mensual: día del mes (1 a 31). */
  diaLimite: number
  cliente: string
  descripcion: string
  agregarAlCalendario: boolean
  activa: boolean
  desde: Date
  generadaHasta: Date | null
  /** Días de la semana (1 = lunes ... 7 = domingo) en que se avisa (ya no se usa en la pantalla; queda por los datos viejos). */
  diasRecordatorio: number[]
  /**
   * Solo semanal: los días de la semana (1 = lunes ... 7 = domingo) en que hay una tarea,
   * una por día ("lunes, miércoles y viernes" → tres tareas, cada una para su día).
   * Vacío = modo viejo: `cantidad` tareas que vencen todas el `diaLimite`.
   */
  diasSemana: number[]
}

export interface CuentaInstagram {
  id: string
  usuario: string
  notas: string
  vista: boolean
  propuestaId: string | null
}

export interface Propuesta {
  id: string
  titulo: string
  mensaje: string
}

export interface Nota {
  id: string
  titulo: string
  contenido: string
  actualizadaEn: Date
}

export type EstadoConsulta = 'nueva' | 'respondida' | 'descartada'

export interface Consulta {
  id: string
  nombre: string
  negocio: string
  sector: string
  intereses: string[]
  contacto: string
  mensaje: string
  idioma: string
  estado: EstadoConsulta
  creadaEn: Date
}

export interface Usuario {
  id: string
  email: string
  nombre: string
  foto: string | null
}

/** Error de validación con un mensaje listo para mostrarle a la persona. */
export class ErrorDeValidacion extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorDeValidacion'
  }
}

/** Por dónde va un video del plan, en orden. */
export type EtapaVideo = 'idea' | 'guion' | 'grabar' | 'editar' | 'publicar' | 'publicado'

/** Un video en el plan de producción: va pasando de etapa hasta publicarse. */
export interface VideoPlan {
  id: string
  titulo: string
  /** El cliente fijo (abono) al que es, si es de uno. */
  abonoId: string | null
  /** Nombre del cliente cuando no es un abono (o vacío). */
  cliente: string
  etapa: EtapaVideo
  /** Para cuándo tiene que estar publicado. */
  fechaPublicacion: Date | null
  notas: string
  /** La idea de la que salió, si salió de Ideas. */
  ideaId: string | null
  creadoEn: Date
  actualizadoEn: Date
}

export type TipoIdea = 'gracioso' | 'marketing' | 'tendencia' | 'educativo'

/** nueva: sin mirar · guardada: me gusta para más adelante · en_plan: ya está en el Plan · descartada: no sirve. */
export type EstadoIdea = 'nueva' | 'guardada' | 'en_plan' | 'descartada'

/** Una idea de video: del banco que viene con la app, o generada por la IA para un cliente. */
export interface Idea {
  id: string
  titulo: string
  rubro: Rubro
  tipo: TipoIdea
  /** El formato del video: "POV", "Antes y después", "Detrás de cámaras"... */
  formato: string
  /** Lo que se dice o se ve en los primeros segundos para que no pasen de largo. */
  gancho: string
  /** Cómo grabarla, paso a paso. */
  pasos: string[]
  /** Qué tipo de audio le queda (opcional). */
  audio: string
  /** Un video real de Instagram o TikTok que hizo algo parecido y funcionó ('' si no hay). */
  ejemploUrl: string
  /** Qué es ese video y por qué sirve de ejemplo (de quién es, cuántas vistas tuvo...). */
  ejemploNota: string
  /** Si es una idea pensada para un cliente puntual (las de la IA). */
  abonoId: string | null
  /** banco: viene con la app · ia: la buscó la IA · propia: la mandaron desde Instagram o TikTok. */
  origen: 'banco' | 'ia' | 'propia'
  estado: EstadoIdea
  creadaEn: Date
}

