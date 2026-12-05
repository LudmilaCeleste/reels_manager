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
 */
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { cert, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Doc } from '../src/data/backend.ts'
import { aAbono, aIdea, COLECCION } from '../src/data/mappers.ts'
import { etiquetaRubro } from '../src/domain/rubros.ts'
import type { Abono, Idea } from '../src/domain/types.ts'

const simular = process.argv.includes('--simular')
const IDEAS_POR_CLIENTE = Number(process.env.IDEAS_POR_CLIENTE ?? 6)
const MAXIMO_SIN_REVISAR = Number(process.env.MAXIMO_SIN_REVISAR ?? 12)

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

initializeApp({ credential: cert(JSON.parse(requerida('FIREBASE_SERVICE_ACCOUNT'))) })
const db = getFirestore()
requerida('ANTHROPIC_API_KEY')
const claude = new Anthropic()

const leer = async (coleccion: string): Promise<Doc[]> =>
  (await db.collection(coleccion).get()).docs.map((d) => ({ id: d.id, data: convertir(d.data()) as Doc['data'] }))

const [abonos, ideas] = await Promise.all([leer(COLECCION.abonos).then((d) => d.map(aAbono)), leer(COLECCION.ideas).then((d) => d.map(aIdea))])
const clientes = abonos.filter((a) => a.activo && a.rubro !== null)
console.log(`Clientes activos con rubro: ${clientes.length}.`)

let guardadas = 0
let fallidos = 0

for (const cliente of clientes) {
  const suyas = ideas.filter((i) => i.abonoId === cliente.id || (i.abonoId === null && i.rubro === cliente.rubro))
  const sinRevisar = ideas.filter((i) => i.abonoId === cliente.id && i.origen === 'ia' && i.estado === 'nueva').length
  if (sinRevisar >= MAXIMO_SIN_REVISAR) {
    console.log(`${cliente.nombreCliente}: tiene ${sinRevisar} ideas de la IA sin revisar; no se piden más por ahora.`)
    continue
  }

  try {
    const respuesta = await claude.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      // Si el modelo rechaza el pedido, la API lo reintenta sola con otro modelo.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SISTEMA,
      output_config: { effort: 'medium', format: betaZodOutputFormat(EsquemaIdeas) },
      messages: [{ role: 'user', content: pedido(cliente, suyas) }],
    })

    if (respuesta.stop_reason === 'refusal') {
      console.error(`${cliente.nombreCliente}: el modelo no generó ideas (${respuesta.stop_details?.category ?? 'sin categoría'}).`)
      fallidos++
      continue
    }
    const nuevas = respuesta.parsed_output?.ideas ?? []
    if (nuevas.length === 0) {
      console.error(`${cliente.nombreCliente}: la respuesta no trajo ideas válidas (${respuesta.stop_reason}).`)
      fallidos++
      continue
    }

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
        pasos: idea.pasos.map((p) => p.trim()).filter(Boolean).slice(0, 6),
        audio: idea.audio.trim(),
        abonoId: cliente.id,
        origen: 'ia',
        estado: 'nueva',
        creadaEn: ahora,
      }
      if (simular) console.log(`  [${cliente.nombreCliente}] ${datos.titulo} (${datos.tipo})`)
      else await db.collection(COLECCION.ideas).doc(randomUUID()).set(datos)
      yaEstan.add(datos.titulo.toLowerCase())
      guardadas++
    }
    const uso = respuesta.usage
    console.log(`${cliente.nombreCliente}: ${nuevas.length} ideas (${uso.input_tokens} tokens de entrada, ${uso.output_tokens} de salida).`)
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

console.log(`${simular ? 'Ideas generadas (sin guardar)' : 'Ideas guardadas'}: ${guardadas}. Clientes con error: ${fallidos}.`)
if (fallidos > 0 && guardadas === 0) process.exit(1)
