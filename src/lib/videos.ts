export type PlataformaVideo = 'instagram' | 'tiktok'

export interface VideoExterno {
  plataforma: PlataformaVideo
  /** El link limpio, siempre igual para el mismo video (sin parámetros ni barras de más). */
  url: string
}

/**
 * Reconoce un link de un video de Instagram (reel o publicación) o de TikTok y lo
 * devuelve limpio. Cualquier otra cosa (un perfil, otra página, un link roto): `null`.
 */
export function analizarUrlVideo(texto: string): VideoExterno | null {
  let url: URL
  try {
    url = new URL(texto.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '')
  const partes = url.pathname.split('/').filter(Boolean)

  if (host === 'instagram.com') {
    // /reel/CODIGO, /reels/CODIGO, /p/CODIGO o /usuario/reel/CODIGO
    const i = partes.findIndex((p) => p === 'reel' || p === 'reels' || p === 'p')
    const codigo = i >= 0 ? partes[i + 1] : undefined
    if (!codigo || !/^[A-Za-z0-9_-]{5,}$/.test(codigo)) return null
    const tipo = partes[i] === 'p' ? 'p' : 'reel'
    return { plataforma: 'instagram', url: `https://www.instagram.com/${tipo}/${codigo}/` }
  }

  // Links cortos que arma la app de TikTok al compartir: vm.tiktok.com/CODIGO o tiktok.com/t/CODIGO.
  if ((host === 'vm.tiktok.com' || host === 'vt.tiktok.com') && /^[A-Za-z0-9]{5,}$/.test(partes[0] ?? '')) {
    return { plataforma: 'tiktok', url: `https://${host}/${partes[0]}/` }
  }
  if (host === 'tiktok.com' && partes[0] === 't' && /^[A-Za-z0-9]{5,}$/.test(partes[1] ?? '')) {
    return { plataforma: 'tiktok', url: `https://www.tiktok.com/t/${partes[1]}/` }
  }

  if (host === 'tiktok.com') {
    // /@usuario/video/1234567890
    const i = partes.indexOf('video')
    const usuario = partes[0]
    const id = i >= 0 ? partes[i + 1] : undefined
    if (!usuario?.startsWith('@') || !id || !/^\d{8,}$/.test(id)) return null
    return { plataforma: 'tiktok', url: `https://www.tiktok.com/${usuario}/video/${id}` }
  }

  return null
}

/**
 * Busca el primer link de un video de Instagram o TikTok dentro de un texto (lo
 * que mandan esas apps al compartir: a veces el link solo, a veces con texto alrededor).
 */
export function extraerUrlVideo(...textos: (string | null | undefined)[]): VideoExterno | null {
  for (const texto of textos) {
    for (const link of texto?.match(/https?:\/\/[^\s<>"']+/g) ?? []) {
      const video = analizarUrlVideo(link.replace(/[.,;:!?)\]]+$/, ''))
      if (video) return video
    }
  }
  return null
}
