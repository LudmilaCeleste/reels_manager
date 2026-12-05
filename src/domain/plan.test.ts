import { describe, expect, it } from 'vitest'
import { bancoDeIdeas } from './bancoIdeas'
import { ideasDeCliente, ideasDeClientes, ordenarIdeas } from './ideas'
import { armarAvisoDiario } from './avisosDiarios'
import { cuentaPorEtapa, etapaAnterior, queHagoAhora, siguienteEtapa, videosComoEventos } from './plan'
import { rubros } from './rubros'
import type { Idea, VideoPlan } from './types'

const hoy = new Date(2026, 11, 5)

const video = (p: Partial<VideoPlan> = {}): VideoPlan => ({
  id: 'v', titulo: 'Video', abonoId: null, cliente: '', etapa: 'grabar', fechaPublicacion: null, notas: '', ideaId: null,
  creadoEn: new Date(2026, 11, 1), actualizadoEn: new Date(2026, 11, 1), ...p,
})

const idea = (p: Partial<Idea> = {}): Idea => ({
  id: 'i', titulo: 'Idea', rubro: 'gastronomia', tipo: 'marketing', formato: '', gancho: '', pasos: [], audio: '', ejemploUrl: '', ejemploNota: '', abonoId: null, origen: 'banco', estado: 'nueva',
  creadaEn: new Date(2026, 11, 1), ...p,
})

describe('etapas del plan', () => {
  it('avanzan y retroceden en orden, sin pasarse de las puntas', () => {
    expect(siguienteEtapa('idea')).toBe('guion')
    expect(siguienteEtapa('publicar')).toBe('publicado')
    expect(siguienteEtapa('publicado')).toBeNull()
    expect(etapaAnterior('grabar')).toBe('guion')
    expect(etapaAnterior('idea')).toBeNull()
  })

  it('cuenta los videos por etapa', () => {
    const cuenta = cuentaPorEtapa([video({ etapa: 'grabar' }), video({ etapa: 'grabar' }), video({ etapa: 'editar' })])
    expect(cuenta.grabar).toBe(2)
    expect(cuenta.editar).toBe(1)
    expect(cuenta.idea).toBe(0)
  })
})

describe('¿qué hago ahora?', () => {
  it('primero lo atrasado y lo de hoy, después lo más cercano, y al final lo sin fecha; nunca lo publicado', () => {
    const lista = queHagoAhora(
      [
        video({ id: 'sin-fecha' }),
        video({ id: 'viernes', fechaPublicacion: new Date(2026, 11, 11) }),
        video({ id: 'hoy', fechaPublicacion: hoy }),
        video({ id: 'atrasado', fechaPublicacion: new Date(2026, 11, 3) }),
        video({ id: 'publicado', etapa: 'publicado', fechaPublicacion: new Date(2026, 11, 1) }),
      ],
      hoy,
      10,
    )
    expect(lista.map((p) => p.video.id)).toEqual(['atrasado', 'hoy', 'viernes', 'sin-fecha'])
    expect(lista.map((p) => p.cuando)).toEqual(['Atrasado 2 días', 'Para hoy', 'Para el 11/12', 'Sin fecha'])
    expect(lista.map((p) => p.urgente)).toEqual([true, true, false, false])
  })

  it('con la misma fecha, primero el que está más cerca de terminarse', () => {
    const lista = queHagoAhora([video({ id: 'idea', etapa: 'idea', fechaPublicacion: hoy }), video({ id: 'editar', etapa: 'editar', fechaPublicacion: hoy })], hoy)
    expect(lista.map((p) => p.video.id)).toEqual(['editar', 'idea'])
  })

  it('devuelve como mucho los que se piden, y mañana se dice "Para mañana"', () => {
    const muchos = Array.from({ length: 6 }, (_, i) => video({ id: `v${i}`, fechaPublicacion: new Date(2026, 11, 6) }))
    const lista = queHagoAhora(muchos, hoy)
    expect(lista).toHaveLength(3)
    expect(lista[0].cuando).toBe('Para mañana')
  })
})

describe('ideas por cliente', () => {
  const ideas = [
    idea({ id: 'gas', rubro: 'gastronomia' }),
    idea({ id: 'tec', rubro: 'tecnologia' }),
    idea({ id: 'ia-wiccao', rubro: 'tecnologia', abonoId: 'wiccao', origen: 'ia' }),
    idea({ id: 'ia-otro', rubro: 'tecnologia', abonoId: 'otro-cliente', origen: 'ia' }),
  ]

  it('un cliente ve las del banco de su rubro y las de la IA pensadas para él', () => {
    expect(ideasDeCliente(ideas, { id: 'wiccao', rubro: 'tecnologia' }).map((i) => i.id)).toEqual(['tec', 'ia-wiccao'])
    expect(ideasDeCliente(ideas, { id: 'bar', rubro: 'gastronomia' }).map((i) => i.id)).toEqual(['gas'])
  })

  it('sin rubro, solo las pensadas para él', () => {
    expect(ideasDeCliente(ideas, { id: 'wiccao', rubro: null }).map((i) => i.id)).toEqual(['ia-wiccao'])
  })

  it('todos los clientes juntos, sin repetir', () => {
    const juntas = ideasDeClientes(ideas, [{ id: 'wiccao', rubro: 'tecnologia' }, { id: 'bar', rubro: 'gastronomia' }, { id: 'bar2', rubro: 'gastronomia' }])
    expect(juntas.map((i) => i.id).sort()).toEqual(['gas', 'ia-wiccao', 'tec'])
  })

  it('ordena: guardadas, después las de la IA y después el banco', () => {
    const orden = ordenarIdeas([idea({ id: 'banco' }), idea({ id: 'ia', origen: 'ia' }), idea({ id: 'guardada', estado: 'guardada' })])
    expect(orden.map((i) => i.id)).toEqual(['guardada', 'ia', 'banco'])
  })
})

describe('banco de ideas', () => {
  it('cada idea tiene id único, rubro válido, gancho y pasos', () => {
    expect(new Set(bancoDeIdeas.map((i) => i.id)).size).toBe(bancoDeIdeas.length)
    for (const i of bancoDeIdeas) {
      expect(rubros).toContain(i.rubro)
      expect(i.gancho.length).toBeGreaterThan(0)
      expect(i.pasos.length).toBeGreaterThan(0)
    }
  })

  it('trae ideas para los rubros de los clientes actuales', () => {
    expect(bancoDeIdeas.filter((i) => i.rubro === 'gastronomia').length).toBeGreaterThanOrEqual(15)
    expect(bancoDeIdeas.filter((i) => i.rubro === 'tecnologia').length).toBeGreaterThanOrEqual(15)
  })
})

describe('videos del plan en el calendario', () => {
  const lunes = new Date(2026, 11, 7)
  const domingo = new Date(2026, 11, 13)

  it('los videos con fecha aparecen ese día, con su etapa y cliente; los sin fecha o fuera del rango no', () => {
    const eventos = videosComoEventos(
      [
        video({ id: 'a', titulo: 'Unboxing', fechaPublicacion: new Date(2026, 11, 9), etapa: 'editar', cliente: 'Wiccao' }),
        video({ id: 'b', fechaPublicacion: null }),
        video({ id: 'c', fechaPublicacion: new Date(2026, 11, 20) }),
      ],
      lunes,
      domingo,
    )
    expect(eventos).toHaveLength(1)
    expect(eventos[0]).toMatchObject({ id: 'video-plan-a', titulo: 'Video: Unboxing', tipo: 'video', descripcion: 'Editar · Wiccao' })
  })

  it('los publicados llevan ✓ y por eso no avisan', () => {
    const [e] = videosComoEventos([video({ fechaPublicacion: new Date(2026, 11, 9), etapa: 'publicado' })], lunes, domingo)
    expect(e.titulo.startsWith('✓')).toBe(true)
  })

  it('el aviso del día incluye el video que se publica hoy', () => {
    const aviso = armarAvisoDiario(
      { eventos: [], abonos: [], tareas: [], reglas: [], consultas: [], videos: [video({ titulo: 'Unboxing', fechaPublicacion: new Date(2026, 11, 9) })] },
      new Date(2026, 11, 9),
    )
    expect(aviso?.cuerpo).toBe('Video: Unboxing')
    expect(aviso?.url).toBe('/#/calendario')
  })
})
