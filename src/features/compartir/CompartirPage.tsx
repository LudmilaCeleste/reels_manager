import { ClipboardPaste, ExternalLink, Lightbulb, Play, Share2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAbonos } from '../../data/useData'
import { etiquetaRubro, rubros } from '../../domain/rubros'
import { ErrorDeValidacion, type Rubro } from '../../domain/types'
import { abrirEnPestana } from '../../lib/clipboard'
import { cn } from '../../lib/cn'
import { extraerUrlVideo, type VideoExterno } from '../../lib/videos'
import { agregarIdeaPropia } from '../../services/ideas'
import { guardarReel } from '../../services/simples'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Campo, Input, Segmentado, Select } from '../../ui/Fields'
import { PageHeader } from '../../ui/Pieces'
import { useToast } from '../../ui/Toast'
import { VistaPreviaReel } from '../reels/ReelComponentes'

type Destino = 'idea' | 'reel'

/** Lo que mandan Instagram y TikTok como título o texto, sin el link ni lo genérico. */
function tituloSugerido(...textos: (string | null)[]): string {
  for (const texto of textos) {
    const limpio = (texto ?? '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (limpio.length >= 4 && !/^(instagram|tiktok)$/i.test(limpio)) return limpio.slice(0, 90)
  }
  return ''
}

/**
 * Para guardar un video de Instagram o TikTok en la app: llega solo al
 * compartirlo desde esas apps (en Android, con la app instalada) o pegando el link.
 * Se guarda como idea para un cliente (con el video de ejemplo) o como reel de ejemplo.
 */
export function CompartirPage() {
  const [params] = useSearchParams()
  const compartido = extraerUrlVideo(params.get('url'), params.get('text'), params.get('title'))
  return <FormularioCompartir key={params.toString()} inicial={compartido} tituloInicial={tituloSugerido(params.get('title'), params.get('text'))} />
}

function FormularioCompartir({ inicial, tituloInicial }: { inicial: VideoExterno | null; tituloInicial: string }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { datos: abonos } = useAbonos()
  const clientes = (abonos ?? []).filter((a) => a.activo).sort((a, b) => a.nombreCliente.localeCompare(b.nombreCliente, 'es'))

  const [link, setLink] = useState(inicial?.url ?? '')
  const [destino, setDestino] = useState<Destino>('idea')
  const [titulo, setTitulo] = useState(tituloInicial)
  const [abonoId, setAbonoId] = useState('')
  const [rubro, setRubro] = useState<Rubro | ''>('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const video = extraerUrlVideo(link)
  const deInstagram = video?.plataforma === 'instagram'
  // Los reels de la app son de Instagram (se ven dentro de la app); los de TikTok van como idea.
  const destinoReal: Destino = deInstagram ? destino : 'idea'
  const cliente = clientes.find((c) => c.id === abonoId)
  const rubroFinal = cliente?.rubro ?? (rubro || null)

  async function pegar() {
    try {
      const texto = await navigator.clipboard.readText()
      if (extraerUrlVideo(texto)) {
        setLink(texto.trim())
        if (!titulo) setTitulo(tituloSugerido(texto))
      } else toast.error('Lo que copiaste no es un link de Instagram o TikTok')
    } catch {
      toast.error('No se pudo leer lo copiado. Pegalo a mano en el cuadro.')
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!video) return
    setError(null)
    setGuardando(true)
    try {
      if (destinoReal === 'reel') {
        await guardarReel({
          urlInstagram: video.url,
          descripcion: titulo,
          categoria: cliente ? 'abono' : 'ejemplo',
          colaboracionId: null,
          abonoId: cliente?.id ?? null,
        })
        toast.exito('Reel guardado')
        navigate('/reels')
      } else {
        if (!rubroFinal) throw new ErrorDeValidacion(cliente ? `Elegí el rubro de ${cliente.nombreCliente} (o elegí uno acá abajo).` : 'Elegí para qué cliente es, o al menos el rubro.')
        await agregarIdeaPropia({ titulo, abonoId: cliente?.id ?? null, rubro: rubroFinal, ejemploUrl: video.url, ejemploNota: nota })
        toast.exito('Idea guardada, con el video de ejemplo')
        navigate('/ideas')
      }
    } catch (err) {
      setError(err instanceof ErrorDeValidacion ? err.message : 'No se pudo guardar. Revisá tu conexión e intentá de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <PageHeader titulo="Agregar un video" icono={<Share2 />} subtitulo="De Instagram o TikTok, como idea para un cliente o como reel de ejemplo" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="p-5">
          <form onSubmit={guardar} noValidate className="space-y-4">
            <Campo etiqueta="Link del video" ayuda={link && !video ? 'Tiene que ser el link de un reel de Instagram o de un video de TikTok.' : undefined}>
              {(id) => (
                <div className="flex gap-2">
                  <Input id={id} type="url" inputMode="url" placeholder="https://www.instagram.com/reel/..." value={link} onChange={(e) => setLink(e.target.value)} />
                  <Button icono={<ClipboardPaste className="size-4" />} onClick={() => void pegar()} className="shrink-0">
                    Pegar
                  </Button>
                </div>
              )}
            </Campo>

            {video && (
              <>
                {deInstagram && (
                  <Segmentado
                    etiqueta="Guardarlo como"
                    valor={destino}
                    onChange={setDestino}
                    opciones={[
                      { valor: 'idea', etiqueta: 'Idea para hacer' },
                      { valor: 'reel', etiqueta: 'Reel de ejemplo' },
                    ]}
                  />
                )}

                <Campo etiqueta={destinoReal === 'idea' ? 'Qué idea es' : 'Descripción'} ayuda={destinoReal === 'idea' ? 'Corto, para reconocerla. Ej.: "POV del cliente que pide lo de siempre"' : undefined}>
                  {(id) => <Input id={id} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={destinoReal === 'idea' ? 'Qué se hace en el video' : 'De qué es el reel'} />}
                </Campo>

                <Campo etiqueta="Para qué cliente" opcional={destinoReal === 'reel'}>
                  {(id) => (
                    <Select id={id} value={abonoId} onChange={(e) => setAbonoId(e.target.value)}>
                      <option value="">{destinoReal === 'idea' ? 'Para el rubro en general' : 'Ejemplo general'}</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombreCliente}
                        </option>
                      ))}
                    </Select>
                  )}
                </Campo>

                {destinoReal === 'idea' && !cliente?.rubro && (
                  <Campo etiqueta="Rubro">
                    {(id) => (
                      <Select id={id} value={rubro} onChange={(e) => setRubro(e.target.value as Rubro | '')}>
                        <option value="">Elegí uno</option>
                        {rubros.map((r) => (
                          <option key={r} value={r}>
                            {etiquetaRubro[r]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Campo>
                )}

                {destinoReal === 'idea' && (
                  <Campo etiqueta="Qué te gustó" opcional>
                    {(id) => <Input id={id} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: el gancho del principio, tiene 2M de vistas" />}
                  </Campo>
                )}

                {error && (
                  <p role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <Button onClick={() => navigate(-1)}>Cancelar</Button>
                  <Button type="submit" variante="primario" cargando={guardando} icono={destinoReal === 'idea' ? <Lightbulb className="size-4" /> : <Play className="size-4" />}>
                    {destinoReal === 'idea' ? 'Guardar idea' : 'Guardar reel'}
                  </Button>
                </div>
              </>
            )}
          </form>
        </Card>

        <div className="order-first space-y-4 lg:order-none">
          {video && (
            <div
              className={cn(
                'relative mx-auto aspect-[4/5] w-full max-w-[12rem] overflow-hidden rounded-2xl shadow-pop lg:max-w-[18rem]',
                deInstagram ? 'bg-gradient-to-br from-fuchsia-600 via-rose-500 to-amber-400' : 'bg-gradient-to-br from-zinc-900 via-zinc-800 to-cyan-900',
              )}
            >
              {deInstagram ? (
                <VistaPreviaReel url={video.url} titulo={titulo || 'Video'} />
              ) : (
                <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
                  <div>
                    <p className="text-lg font-extrabold">Video de TikTok</p>
                    <p className="mt-1 text-sm text-white/75">TikTok no deja verlo dentro de otras webs en España.</p>
                    <Button className="mt-4" icono={<ExternalLink className="size-4" />} onClick={() => abrirEnPestana(video.url)}>
                      Verlo en TikTok
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        <div className="lg:col-start-2">
          <Card className="p-4 text-sm leading-relaxed text-muted">
            <p className="font-bold text-ink">Para mandar videos directo desde Instagram o TikTok</p>
            <p className="mt-1.5">
              <strong className="text-ink">Android:</strong> con la app instalada en el teléfono, tocá <em>Compartir</em> en el video y elegí <strong className="text-ink">AceMedia</strong>. Se abre esta pantalla con el video ya puesto.
            </p>
            <p className="mt-1.5">
              <strong className="text-ink">iPhone:</strong> el iPhone no deja que las apps web aparezcan en <em>Compartir</em>. Tocá <em>Copiar enlace</em> en el video, entrá acá y tocá <strong className="text-ink">Pegar</strong>.
            </p>
          </Card>
        </div>
      </div>
    </>
  )
}
