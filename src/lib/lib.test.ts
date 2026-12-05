import { describe, expect, it } from 'vitest'
import { claveMes, diaIso, listaDeDias } from './dates'
import { esLinkDeInstagramValido, normalizarUsuarioInstagram, urlEmbebidaReel } from './instagram'
import { formatearPrecio, parsearMonto } from './money'
import { analizarUrlVideo, extraerUrlVideo } from './videos'

describe('parsearMonto', () => {
  it('acepta un número simple', () => {
    expect(parsearMonto('15000')).toBe(15000)
    expect(parsearMonto('  250 ')).toBe(250)
  })

  it('el punto con grupos de tres cifras es separador de miles', () => {
    expect(parsearMonto('15.000')).toBe(15000)
    expect(parsearMonto('1.234.567')).toBe(1234567)
  })

  it('la coma es el decimal y los puntos son miles', () => {
    expect(parsearMonto('15.000,50')).toBe(15000.5)
    expect(parsearMonto('1.234.567,89')).toBe(1234567.89)
    expect(parsearMonto('15,5')).toBe(15.5)
  })

  it('un punto que no es de miles es decimal', () => {
    expect(parsearMonto('15.5')).toBe(15.5)
    expect(parsearMonto('0.75')).toBe(0.75)
  })

  it('ignora el signo de moneda ($ o €) y los espacios', () => {
    expect(parsearMonto('$ 15.000')).toBe(15000)
    expect(parsearMonto('$15000')).toBe(15000)
    expect(parsearMonto('15.000 €')).toBe(15000)
    expect(parsearMonto('€90,5')).toBe(90.5)
  })

  it('devuelve null si no es un número', () => {
    expect(parsearMonto('')).toBeNull()
    expect(parsearMonto('   ')).toBeNull()
    expect(parsearMonto('abc')).toBeNull()
    expect(parsearMonto('12.34.567')).toBeNull()
  })
})

describe('fechas', () => {
  it('el día ISO va de lunes (1) a domingo (7)', () => {
    expect(diaIso(new Date(2026, 9, 26))).toBe(1) // lunes
    expect(diaIso(new Date(2026, 9, 30))).toBe(5) // viernes
    expect(diaIso(new Date(2026, 10, 1))).toBe(7) // domingo
  })

  it('claveMes arma "año-mes" con el mes en dos cifras', () => {
    expect(claveMes(new Date(2026, 2, 20))).toBe('2026-03')
    expect(claveMes(new Date(2026, 11, 1))).toBe('2026-12')
  })

  it('listaDeDias escribe los días en una frase', () => {
    expect(listaDeDias([1])).toBe('los lunes')
    expect(listaDeDias([1, 5])).toBe('los lunes y viernes')
    expect(listaDeDias([1, 3, 5])).toBe('los lunes, miércoles y viernes')
    expect(listaDeDias([5, 1, 3, 1])).toBe('los lunes, miércoles y viernes')
    expect(listaDeDias([7, 6])).toBe('los sábados y domingos')
    expect(listaDeDias([])).toBe('')
  })
})

describe('instagram', () => {
  it('normaliza usuarios, @usuario y links', () => {
    expect(normalizarUsuarioInstagram('@barpepe')).toBe('barpepe')
    expect(normalizarUsuarioInstagram('  barpepe ')).toBe('barpepe')
    expect(normalizarUsuarioInstagram('https://www.instagram.com/barpepe/')).toBe('barpepe')
    expect(normalizarUsuarioInstagram('instagram.com/barpepe?igsh=abc')).toBe('barpepe')
    expect(normalizarUsuarioInstagram('')).toBe('')
  })

  it('solo acepta links de instagram.com', () => {
    expect(esLinkDeInstagramValido('https://www.instagram.com/reel/abc/')).toBe(true)
    expect(esLinkDeInstagramValido('https://instagram.com/reel/abc')).toBe(true)
    expect(esLinkDeInstagramValido('https://evil.com/instagram.com')).toBe(false)
    expect(esLinkDeInstagramValido('https://notinstagram.com/x')).toBe(false)
    expect(esLinkDeInstagramValido('javascript:alert(1)')).toBe(false)
    expect(esLinkDeInstagramValido('abc')).toBe(false)
  })

  it('arma la URL del visor embebido', () => {
    expect(urlEmbebidaReel('https://www.instagram.com/reel/abc/?igsh=1')).toBe('https://www.instagram.com/reel/abc/embed/captioned/')
    expect(urlEmbebidaReel('https://www.instagram.com/reel/abc')).toBe('https://www.instagram.com/reel/abc/embed/captioned/')
  })
})

describe('formatearPrecio', () => {
  const sinEspacios = (t: string) => t.replace(/\s/g, ' ')

  it('formatea en euros, con punto para los miles', () => {
    expect(sinEspacios(formatearPrecio(15000))).toBe('15.000 €')
    expect(sinEspacios(formatearPrecio(1500))).toBe('1.500 €')
    expect(sinEspacios(formatearPrecio(2690000))).toBe('2.690.000 €')
    expect(sinEspacios(formatearPrecio(0))).toBe('0 €')
  })

  it('muestra los centavos solo si los hay', () => {
    expect(sinEspacios(formatearPrecio(15000.5))).toBe('15.000,50 €')
  })
})

describe('analizarUrlVideo', () => {
  it('reconoce reels de Instagram y los deja limpios', () => {
    expect(analizarUrlVideo('https://www.instagram.com/reel/DgdXP7MBPFz/?utm_source=ig_web_copy_link')).toEqual({ plataforma: 'instagram', url: 'https://www.instagram.com/reel/DgdXP7MBPFz/' })
    expect(analizarUrlVideo('https://instagram.com/reels/DgdXP7MBPFz')?.url).toBe('https://www.instagram.com/reel/DgdXP7MBPFz/')
    expect(analizarUrlVideo('https://www.instagram.com/instagram/reel/DgdXP7MBPFz/')?.url).toBe('https://www.instagram.com/reel/DgdXP7MBPFz/')
    expect(analizarUrlVideo('https://www.instagram.com/p/ABCDE123/')?.url).toBe('https://www.instagram.com/p/ABCDE123/')
  })

  it('reconoce videos de TikTok', () => {
    expect(analizarUrlVideo('https://www.tiktok.com/@tiktok/video/7714103616696667423?is_from_webapp=1')).toEqual({
      plataforma: 'tiktok',
      url: 'https://www.tiktok.com/@tiktok/video/7714103616696667423',
    })
    expect(analizarUrlVideo('https://m.tiktok.com/@bar.pepe/video/7714103616696667423')?.plataforma).toBe('tiktok')
  })

  it('rechaza perfiles, otras páginas y cualquier cosa que no sea un video', () => {
    expect(analizarUrlVideo('https://www.instagram.com/instagram/')).toBeNull()
    expect(analizarUrlVideo('https://www.tiktok.com/@tiktok')).toBeNull()
    expect(analizarUrlVideo('https://www.tiktok.com/@tiktok/video/abc')).toBeNull()
    expect(analizarUrlVideo('https://www.youtube.com/watch?v=x')).toBeNull()
    expect(analizarUrlVideo('no es un link')).toBeNull()
    expect(analizarUrlVideo('javascript:alert(1)')).toBeNull()
  })
})

describe('links compartidos desde las apps', () => {
  it('acepta los links cortos de TikTok', () => {
    expect(analizarUrlVideo('https://vm.tiktok.com/ZMabc123/')).toEqual({ plataforma: 'tiktok', url: 'https://vm.tiktok.com/ZMabc123/' })
    expect(analizarUrlVideo('https://www.tiktok.com/t/ZTabc123')?.url).toBe('https://www.tiktok.com/t/ZTabc123/')
  })

  it('saca el link del texto que mandan al compartir', () => {
    expect(extraerUrlVideo(null, 'Mirá este video de @bar https://vm.tiktok.com/ZMabc123/ ¡qué bueno!')?.url).toBe('https://vm.tiktok.com/ZMabc123/')
    expect(extraerUrlVideo('', 'https://www.instagram.com/reel/DgdXP7MBPFz/?igsh=MTc4MmM1YmI2Ng==')?.url).toBe('https://www.instagram.com/reel/DgdXP7MBPFz/')
    expect(extraerUrlVideo('https://www.instagram.com/reel/DgdXP7MBPFz/.', undefined)?.plataforma).toBe('instagram')
    expect(extraerUrlVideo('Hola', 'https://example.com/x')).toBeNull()
  })
})

