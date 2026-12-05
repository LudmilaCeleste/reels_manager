/**
 * Pide a Claude ideas nuevas de videos para cada cliente fijo activo que tenga
 * rubro, y las guarda en la sección Ideas de la app. Lo corre GitHub Actions los
 * lunes y jueves (.github/workflows/ideas.yml); también se puede correr a mano:
 *
 *   FIREBASE_SERVICE_ACCOUNT='{...}' ANTHROPIC_API_KEY=... npx tsx scripts/generar-ideas.ts [--simular]
 *
 *   --simular  pide las ideas y las muestra, sin guardarlas
 *
 * Para no acumular ideas sin mirar (ni gastar de más), a un cliente que ya tiene
 * muchas ideas nuevas de la IA sin revisar no se le piden más.
 *
 * Después, para cada cliente busca en TikTok e Instagram (con el buscador web de
 * la API) un video real que haya funcionado haciendo algo parecido a cada idea
 * sin ejemplo, las nuevas y unas cuantas de antes (también las del banco), y lo
 * guarda como "video de ejemplo". Solo se aceptan links que aparecieron de verdad
 * en los resultados de la búsqueda, así no hay videos inventados.
 */
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { cert, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Doc } from '../src/data/backend.ts'
import { aAbono, aIdea, COLECCION } from '../src/data/mappers.ts'
import { analizarUrlVideo } from '../src/lib/videos.ts'
import { etiquetaRubro } from '../src/domain/rubros.ts'
import type { Abono, Idea } from '../src/domain/types.ts'

const simular = process.argv.includes('--simular')
const IDEAS_POR_CLIENTE = Number(process.env.IDEAS_POR_CLIENTE ?? 6)
const MAXIMO_SIN_REVISAR = Number(process.env.MAXIMO_SIN_REVISAR ?? 12)
/** Cuántas ideas por cliente y por corrida reciben un video de ejemplo (cada una cuesta una o dos búsquedas). */
const EJEMPLOS_POR_CLIENTE = Number(process.env.EJEMPLOS_POR_CLIENTE ?? 6)
/** A una idea en la que ya se buscó ejemplo y no se encontró, no se le vuelve a buscar hasta pasados estos días. */
const DIAS_ENTRE_BUSQUEDAS = 30
const MODELO = 'claude-opus-5-5'

const requerida = (nombre: string): string => {
  const valor = process.env[nombre]
  if (!valor) {
    console.error(`Falta la variable ${nombre}.`)
    process.exit(1)
  }
  return valor
}

/** Firestore guarda las fechas como Timestamp; la app trabaja con Date. */
function convertir(valor: unknown): unknown {
  if (valor instanceof Timestamp) return valor.toDate()
  if (Array.isArray(valor)) return valor.map(convertir)
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, convertir(v)]))
  return valor
}

const EsquemaIdeas = z.object({
  ideas: z.array(
    z.object({
      titulo: z.string(),
      tipo: z.enum(['gracioso', 'marketing', 'tendencia', 'educativo']),
      formato: z.string(),
      gancho: z.string(),
      pasos: z.array(z.string()),
      audio: z.string(),
    }),
  ),
})

const SISTEMA = `Sos el estratega de contenido de AceMedia Marketing, una agencia chica que hace videos verticales cortos (reels de Instagram y TikTok) para negocios locales en España. Quien graba es una sola persona, con el móvil y poco equipo, así que las ideas tienen que poder grabarse en un rato, en el local del cliente, sin actores ni producción cara.

Cada idea tiene que ser concreta y lista para grabar:
- titulo: corto y claro, que se entienda de qué va el video.
- tipo: gracioso (humor, sketches, POV), marketing (muestra el producto o servicio y empuja a comprar o visitar), tendencia (un formato o reto que está funcionando en reels) o educativo (consejos, mitos, trucos).
- formato: el formato del video en pocas palabras (POV, antes y después, ASMR, detrás de cámaras, sketch de personajes, lista rápida...).
- gancho: lo que se ve o se dice en los primeros 2 segundos para que no pasen de largo. Si es un texto en pantalla, entre comillas.
- pasos: de 3 a 5 pasos cortos de cómo grabarla (tomas, orden, cierre).
- audio: qué tipo de audio le queda, descrito en general (sin nombrar canciones con derechos), o vacío si va sin música.

Escribí las indicaciones en español neutro y los textos que van en pantalla en español de España. Variá los tipos: mezclá graciosas con marketing. Que cada idea sea distinta de las demás y de las que ya tiene el cliente.

Si el negocio vende productos de vapeo o tabaco: la publicidad del vapeo está muy restringida en España y en Instagram. Nunca propongas mostrar a alguien vapeando, promocionar el vapeo, sus sabores o sus efectos, hacer afirmaciones de salud, ni nada que pueda atraer a menores. Para esos negocios, enfocá las ideas en la tienda, la atención, el equipo y el resto de lo que venden (por ejemplo móviles, accesorios o reparaciones).`

function pedido(cliente: Abono, existentes: Idea[]): string {
  const titulos = (estado: Idea['estado'][]) =>
    existentes
      .filter((i) => estado.includes(i.estado))
      .map((i) => `- ${i.titulo}`)
      .slice(0, 60)
      .join('\n') || '(ninguna)'

  return `Cliente: ${cliente.nombreCliente}
Rubro: ${cliente.rubro ? etiquetaRubro[cliente.rubro] : 'sin especificar'}
${cliente.instagramCliente ? `Instagram: @${cliente.instagramCliente}\n` : ''}${cliente.descripcion ? `Qué le hacemos: ${cliente.descripcion}\n` : ''}
Ideas que ya tiene (no las repitas ni hagas variaciones obvias):
${titulos(['nueva', 'guardada', 'en_plan', 'descartada'])}

Le gustaron (guardadas o ya en el plan), para orientarte:
${titulos(['guardada', 'en_plan'])}

No le sirvieron (evitá ideas parecidas):
${titulos(['descartada'])}

Proponé ${IDEAS_POR_CLIENTE} ideas nuevas de videos para este cliente.`
}

const SISTEMA_EJEMPLOS = `Ayudás a una agencia chica de videos verticales para negocios locales en España. Te pasan ideas de videos y, para cada una, buscás en la web un video real y público de TikTok o de Instagram (un reel) que haga algo parecido y que haya funcionado bien: muchas vistas o me gusta, o de una cuenta conocida del rubro. Sirve de referencia para grabar la idea. Si hay uno de España o en español, mejor; si no, vale de cualquier país.

Usá el buscador. Solo podés responder con links que hayas visto en los resultados de tus búsquedas, copiados tal cual: el link de un video concreto (tiktok.com/@cuenta/video/número o instagram.com/reel/código), nunca de un perfil, una etiqueta o una búsqueda. Si para una idea no encontrás un video que encaje de verdad, no pongas nada para esa idea: es mejor sin ejemplo que con uno que no tiene que ver.

Si la idea es para un negocio de vapeo o tabaco, el ejemplo no puede mostrar a nadie vapeando ni promocionar el vapeo: buscá uno del mismo formato aplicado a otra tienda (por ejemplo de móviles o accesorios).

Al final respondé solo con una línea por cada idea que tenga ejemplo, así:
número de la idea | link del video | de quién es y por qué sirve, en una frase corta (por ejemplo cuántas vistas tuvo)`

interface Ejemplo {
  url: string
  nota: string
}

const PATRON_LINK = /https?:\/\/(?:www\.|m\.)?(?:instagram\.com|tiktok\.com)\/[^\s"'<>\\)\]]+/g

/**
 * Busca un video de ejemplo para cada idea. Devuelve uno por idea (en el mismo
 * orden) o `null` donde no encontró nada confiable.
 */
async function buscarEjemplos(cliente: Abono, lista: Pick<Idea, 'titulo' | 'formato' | 'gancho'>[]): Promise<(Ejemplo | null)[]> {
  const ideasTexto = lista.map((i, n) => `${n + 1}. ${i.titulo}${i.formato ? ` (${i.formato})` : ''}${i.gancho ? `. Gancho: ${i.gancho}` : ''}`).join('\n')
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: `Negocio: ${cliente.nombreCliente} (${cliente.rubro ? etiquetaRubro[cliente.rubro] : 'sin rubro'})\n\nIdeas:\n${ideasTexto}\n\nBuscá un video de ejemplo para cada una.`,
    },
  ]

  // Los links que aparecieron en los resultados de búsqueda: los únicos que se aceptan.
  const vistos = new Set<string>()
  let textoFinal = ''
  let entrada = 0
  let salida = 0
  let busquedas = 0

  for (let vuelta = 0; vuelta < 5; vuelta++) {
    const respuesta = await claude.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SISTEMA_EJEMPLOS,
      output_config: { effort: 'medium' },
      tools: [
        {
          type: 'web_search_20260209',
          name: 'web_search',
          max_uses: lista.length * 2,
          allowed_domains: ['tiktok.com', 'instagram.com'],
        },
      ],
      messages,
    })
    entrada += respuesta.usage.input_tokens
    salida += respuesta.usage.output_tokens
    busquedas += respuesta.usage.server_tool_use?.web_search_requests ?? 0

    for (const bloque of respuesta.content) {
      if (bloque.type === 'text') textoFinal += `${bloque.text}\n`
      else if (bloque.type.endsWith('_tool_result')) {
        for (const link of JSON.stringify(bloque).match(PATRON_LINK) ?? []) {
          const video = analizarUrlVideo(link)
          if (video) vistos.add(video.url)
        }
      }
    }
    if (respuesta.stop_reason === 'refusal') return lista.map(() => null)
    // Una búsqueda larga puede pausarse: se le devuelve lo que lleva para que siga.
    if (respuesta.stop_reason !== 'pause_turn') break
    messages.push({ role: 'assistant', content: respuesta.content })
  }

  const ejemplos: (Ejemplo | null)[] = lista.map(() => null)
  for (const linea of textoFinal.split('\n')) {
    const partes = linea.match(/^\s*\D{0,3}(\d+)\D{0,3}\|\s*(\S+)\s*(?:\|\s*(.*))?$/)
    if (!partes) continue
    const n = Number(partes[1]) - 1
    const video = analizarUrlVideo(partes[2].replace(/[.,;]+$/, ''))
    if (n < 0 || n >= lista.length || !video || !vistos.has(video.url)) continue
    ejemplos[n] = {
      url: video.url,
      nota: (partes[3] ?? '').trim().slice(0, 200),
    }
  }
  console.log(`  ejemplos: ${ejemplos.filter(Boolean).length} de ${lista.length} (${busquedas} búsquedas, ${entrada} tokens de entrada, ${salida} de salida).`)
  return ejemplos
}

initializeApp({
  credential: cert(JSON.parse(requerida('FIREBASE_SERVICE_ACCOUNT'))),
})
const db = getFirestore()
requerida('ANTHROPIC_API_KEY')
const claude = new Anthropic()

const leer = async (coleccion: string): Promise<Doc[]> =>
  (await db.collection(coleccion).get()).docs.map((d) => ({
    id: d.id,
    data: convertir(d.data()) as Doc['data'],
  }))

const [abonos, docsIdeas] = await Promise.all([leer(COLECCION.abonos).then((d) => d.map(aAbono)), leer(COLECCION.ideas)])
const ideas = docsIdeas.map(aIdea)
// Cuándo se buscó por última vez un ejemplo para cada idea (solo lo usa este script).
const ejemploBuscadoEn = new Map(docsIdeas.flatMap((d) => (d.data.ejemploBuscadoEn instanceof Date ? [[d.id, d.data.ejemploBuscadoEn] as const] : [])))
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000)
const clientes = abonos.filter((a) => a.activo && a.rubro !== null)
console.log(`Clientes activos con rubro: ${clientes.length}.`)

let guardadas = 0
let fallidos = 0
let conEjemplo = 0

for (const cliente of clientes) {
  const suyas = ideas.filter((i) => i.abonoId === cliente.id || (i.abonoId === null && i.rubro === cliente.rubro))
  const sinRevisar = ideas.filter((i) => i.abonoId === cliente.id && i.origen === 'ia' && i.estado === 'nueva').length
  const pedirIdeas = sinRevisar < MAXIMO_SIN_REVISAR
  if (!pedirIdeas) console.log(`${cliente.nombreCliente}: tiene ${sinRevisar} ideas de la IA sin revisar; no se piden más por ahora.`)

  const recienCreadas: Idea[] = []
  if (pedirIdeas) {
    try {
      const respuesta = await claude.beta.messages.parse({
        model: MODELO,
        max_tokens: 16000,
        // Si el modelo rechaza el pedido, la API lo reintenta sola con otro modelo.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SISTEMA,
        output_config: {
          effort: 'medium',
          format: betaZodOutputFormat(EsquemaIdeas),
        },
        messages: [{ role: 'user', content: pedido(cliente, suyas) }],
      })

      const nuevas = respuesta.parsed_output?.ideas ?? []
      if (respuesta.stop_reason === 'refusal') {
        console.error(`${cliente.nombreCliente}: el modelo no generó ideas (${respuesta.stop_details?.category ?? 'sin categoría'}).`)
        fallidos++
      } else if (nuevas.length === 0) {
        console.error(`${cliente.nombreCliente}: la respuesta no trajo ideas válidas (${respuesta.stop_reason}).`)
        fallidos++
      } else {
        const yaEstan = new Set(suyas.map((i) => i.titulo.trim().toLowerCase()))
        const ahora = new Date()
        for (const idea of nuevas) {
          if (yaEstan.has(idea.titulo.trim().toLowerCase())) continue
          const datos: Omit<Idea, 'id'> = {
            titulo: idea.titulo.trim(),
            rubro: cliente.rubro!,
            tipo: idea.tipo,
            formato: idea.formato.trim(),
            gancho: idea.gancho.trim(),
            pasos: idea.pasos
              .map((p) => p.trim())
              .filter(Boolean)
              .slice(0, 6),
            audio: idea.audio.trim(),
            ejemploUrl: '',
            ejemploNota: '',
            abonoId: cliente.id,
            origen: 'ia',
            estado: 'nueva',
            creadaEn: ahora,
          }
          const id = randomUUID()
          if (simular) console.log(`  [${cliente.nombreCliente}] ${datos.titulo} (${datos.tipo})`)
          else await db.collection(COLECCION.ideas).doc(id).set(datos)
          recienCreadas.push({ id, ...datos })
          yaEstan.add(datos.titulo.toLowerCase())
          guardadas++
        }
        const uso = respuesta.usage
        console.log(`${cliente.nombreCliente}: ${nuevas.length} ideas (${uso.input_tokens} tokens de entrada, ${uso.output_tokens} de salida).`)
      }
    } catch (error) {
      // Un cliente que falla no frena a los demás.
      if (error instanceof Anthropic.AuthenticationError) {
        console.error('La clave de Anthropic (ANTHROPIC_API_KEY) no es válida.')
        process.exit(1)
      } else if (error instanceof Anthropic.RateLimitError) {
        console.error(`${cliente.nombreCliente}: límite de uso de la API alcanzado; se reintenta en la próxima corrida.`)
      } else if (error instanceof Anthropic.APIError) {
        console.error(`${cliente.nombreCliente}: error de la API (${error.status}): ${error.message}`)
      } else {
        console.error(`${cliente.nombreCliente}: ${(error as Error).message}`)
      }
      fallidos++
    }
  }

  // Videos de ejemplo: primero las ideas recién creadas, después las que siguen sin
  // mirar o guardadas sin ejemplo (las de la IA para este cliente y las del banco de su rubro).
  const sinEjemplo = [
    ...recienCreadas,
    ...suyas
      .filter((i) => !i.ejemploUrl && (i.estado === 'nueva' || i.estado === 'guardada'))
      .filter((i) => (ejemploBuscadoEn.get(i.id) ?? new Date(0)) < hace(DIAS_ENTRE_BUSQUEDAS))
      .sort((a, b) => (a.origen === b.origen ? 0 : a.origen === 'ia' ? -1 : 1)),
  ].slice(0, EJEMPLOS_POR_CLIENTE)
  if (sinEjemplo.length === 0) continue

  try {
    const ejemplos = await buscarEjemplos(cliente, sinEjemplo)
    for (const [n, ejemplo] of ejemplos.entries()) {
      const idea = sinEjemplo[n]
      ejemploBuscadoEn.set(idea.id, new Date())
      if (!ejemplo) {
        if (!simular) await db.collection(COLECCION.ideas).doc(idea.id).update({ ejemploBuscadoEn: Timestamp.now() })
        continue
      }
      if (simular) console.log(`  [${cliente.nombreCliente}] ${idea.titulo} → ${ejemplo.url} (${ejemplo.nota})`)
      else await db.collection(COLECCION.ideas).doc(idea.id).update({ ejemploUrl: ejemplo.url, ejemploNota: ejemplo.nota, ejemploBuscadoEn: Timestamp.now() })
      // Las del banco las comparten varios clientes del mismo rubro: así no se buscan dos veces.
      idea.ejemploUrl = ejemplo.url
      idea.ejemploNota = ejemplo.nota
      conEjemplo++
    }
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error('La clave de Anthropic (ANTHROPIC_API_KEY) no es válida.')
      process.exit(1)
    }
    // Sin ejemplos no es grave: las ideas quedan igual y se reintenta en la próxima corrida.
    console.error(`${cliente.nombreCliente}: no se pudieron buscar videos de ejemplo: ${(error as Error).message}`)
  }
}

console.log(`Ideas con video de ejemplo nuevo: ${conEjemplo}.`)
console.log(`${simular ? 'Ideas generadas (sin guardar)' : 'Ideas guardadas'}: ${guardadas}. Clientes con error: ${fallidos}.`)
if (fallidos > 0 && guardadas === 0) process.exit(1)
