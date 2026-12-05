import { describe, expect, it } from 'vitest'
import { decidirEnvio, diaEnZona, partesEnZona } from './horarioAvisos'

// Instantes en UTC; en España es UTC+1 en invierno y UTC+2 en verano.
const utc = (texto: string) => new Date(texto)

describe('hora de España', () => {
  it('convierte bien en invierno y en verano', () => {
    expect(partesEnZona(utc('2026-12-05T08:00:00Z'), 'Europe/Madrid').hora).toBe(9)
    expect(partesEnZona(utc('2026-07-05T07:00:00Z'), 'Europe/Madrid').hora).toBe(9)
  })

  it('el día es el de España aunque en UTC todavía sea el anterior', () => {
    expect(diaEnZona(utc('2026-12-04T23:30:00Z'), 'Europe/Madrid')).toBe('2026-12-05')
  })
})

describe('cuándo se manda el aviso', () => {
  it('si falta menos de una hora, espera hasta las 9:00 en punto', () => {
    const d = decidirEnvio(utc('2026-12-05T07:35:00Z'), false) // 8:35 en España
    expect(d).toEqual({ tipo: 'enviar', esperarMs: 25 * 60_000, dia: '2026-12-05' })
  })

  it('en verano también espera hasta las 9:00 de España', () => {
    const d = decidirEnvio(utc('2026-07-06T06:45:00Z'), false) // 8:45 en España (verano)
    expect(d).toMatchObject({ tipo: 'enviar', esperarMs: 15 * 60_000 })
  })

  it('si es muy temprano no hace nada (lo manda una corrida posterior)', () => {
    expect(decidirEnvio(utc('2026-12-05T06:30:00Z'), false).tipo).toBe('saltear') // 7:30
  })

  it('si GitHub arrancó un poco tarde, manda enseguida', () => {
    expect(decidirEnvio(utc('2026-12-05T08:40:00Z'), false)).toMatchObject({ tipo: 'enviar', esperarMs: 0 }) // 9:40
  })

  it('nunca manda pasadas las 11:00: mejor nada que de noche', () => {
    expect(decidirEnvio(utc('2026-12-05T10:05:00Z'), false).tipo).toBe('saltear') // 11:05
    expect(decidirEnvio(utc('2026-12-05T19:28:00Z'), false).tipo).toBe('saltear') // 20:28
  })

  it('si ya se mandó hoy, no se repite', () => {
    expect(decidirEnvio(utc('2026-12-05T08:10:00Z'), true)).toMatchObject({ tipo: 'saltear', motivo: 'ya se mandó el aviso de hoy' })
  })
})
