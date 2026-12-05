/** Los avisos al teléfono salen a esta hora de España (con el cambio de hora de verano incluido). */
export const ZONA_AVISOS = 'Europe/Madrid'
export const HORA_AVISOS = 9
/** Si GitHub arranca el trabajo más tarde que esto, ese día no se manda: mejor nada que un aviso de noche. */
export const HORA_LIMITE_AVISOS = 11
/** Lo máximo que se espera, si el trabajo arranca antes de la hora. */
export const ESPERA_MAXIMA_MIN = 60

interface Partes {
  anio: number
  mes: number
  dia: number
  hora: number
  minuto: number
  segundo: number
}

/** La fecha y la hora que marca el reloj en esa zona horaria para ese instante. */
export function partesEnZona(instante: Date, zona: string): Partes {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instante)
  const valor = (tipo: Intl.DateTimeFormatPartTypes) => Number(partes.find((p) => p.type === tipo)?.value ?? 0)
  return { anio: valor('year'), mes: valor('month'), dia: valor('day'), hora: valor('hour'), minuto: valor('minute'), segundo: valor('second') }
}

/** "2026-12-05": el día en esa zona horaria (sirve para no mandar dos veces el mismo día). */
export function diaEnZona(instante: Date, zona: string): string {
  const p = partesEnZona(instante, zona)
  return `${p.anio}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`
}

export type DecisionEnvio = { tipo: 'enviar'; esperarMs: number; dia: string } | { tipo: 'saltear'; motivo: string; dia: string }

/**
 * Qué hacer cuando arranca el trabajo de los avisos. GitHub atrasa los trabajos
 * programados (a veces horas), así que se dispara varias veces por la mañana y
 * este cálculo decide: si falta poco para la hora, esperar y mandar; si ya es la
 * hora (y todavía es de mañana), mandar ya; si es muy temprano, muy tarde o ya se
 * mandó hoy, no hacer nada.
 */
export function decidirEnvio(ahora: Date, yaSeMandoHoy: boolean, zona = ZONA_AVISOS): DecisionEnvio {
  const dia = diaEnZona(ahora, zona)
  if (yaSeMandoHoy) return { tipo: 'saltear', motivo: 'ya se mandó el aviso de hoy', dia }

  const p = partesEnZona(ahora, zona)
  const segundosDelDia = p.hora * 3600 + p.minuto * 60 + p.segundo
  const faltan = HORA_AVISOS * 3600 - segundosDelDia

  if (faltan > ESPERA_MAXIMA_MIN * 60) return { tipo: 'saltear', motivo: `es temprano (${p.hora}:${String(p.minuto).padStart(2, '0')}); lo manda una corrida más cerca de las ${HORA_AVISOS}:00`, dia }
  if (faltan > 0) return { tipo: 'enviar', esperarMs: faltan * 1000, dia }
  if (p.hora >= HORA_LIMITE_AVISOS) return { tipo: 'saltear', motivo: `ya pasaron las ${HORA_LIMITE_AVISOS}:00; hoy no se manda para no avisar fuera de la mañana`, dia }
  return { tipo: 'enviar', esperarMs: 0, dia }
}
