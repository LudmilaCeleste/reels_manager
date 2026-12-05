import { motion } from 'framer-motion'
import { ArrowRight, ExternalLink, Lightbulb, Link2, Music, Play, RotateCcw, Share2, Sparkles, Star, ThumbsDown, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAbonos, useIdeas } from '../../data/useData'
import { etiquetaTipoIdea, ideasDeCliente, ideasDeClientes, ordenarIdeas, tiposIdea } from '../../domain/ideas'
import { etiquetaRubro } from '../../domain/rubros'
import { ErrorDeValidacion, type Abono, type Idea, type TipoIdea } from '../../domain/types'
import { abrirEnPestana } from '../../lib/clipboard'
import { cn } from '../../lib/cn'
import { aInputFecha, desdeInputFecha } from '../../lib/dates'
import { analizarUrlVideo } from '../../lib/videos'
import { cambiarEjemploIdea, cambiarEstadoIdea, eliminarIdeas, pasarIdeaAlPlan, sembrarBancoDeIdeas } from '../../services/ideas'
import { Badge, type TonoBadge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { colorDeAbono } from '../../ui/estilosEvento'
import { useConfirmar } from '../../ui/Confirm'
import { Campo, Input, Select } from '../../ui/Fields'
import { Menu } from '../../ui/Menu'
import { ReproductorInstagram, useVistaPrevia, VistaPreviaReel } from '../reels/ReelComponentes'
import { FormModal } from '../../ui/FormModal'
import { EmptyState, ItemAnimado, ListaCargando, PageHeader } from '../../ui/Pieces'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/Toast'
import { useDialogo, type Dialogo } from '../../ui/useDialogo'

type Vista = 'para-hacer' | 'guardadas' | 'en-plan' | 'descartadas'
const MIS_CLIENTES = 'mis-clientes'
const TODO = 'todo'

const tonoTipo: Record<TipoIdea, TonoBadge> = { gracioso: 'aviso', marketing: 'marca', tendencia: 'violeta', educativo: 'info' }

/**
 * Ideas de videos listas para grabar, filtradas para los clientes con los que se
 * trabaja (según el rubro de cada uno). Vienen de un banco que trae la app y de
 * la IA, que suma ideas pensadas para cada cliente. Con un toque pasan al Plan.
 */
export function IdeasPage() {
  const { datos, cargando } = useIdeas()
  const { datos: abonos } = useAbonos()
  const navigate = useNavigate()
  const toast = useToast()
  const dialogo = useDialogo<Idea>()
  const dialogoEjemplo = useDialogo<Idea>()
  const [viendo, setViendo] = useState<Idea | null>(null)
  const [vistaPrevia] = useVistaPrevia()
  const confirmar = useConfirmar()
  const [cliente, setCliente] = useState(MIS_CLIENTES)
  const [tipo, setTipo] = useState<TipoIdea | 'todas'>('todas')
  const [vista, setVista] = useState<Vista>('para-hacer')

  // La primera vez carga el banco de ideas que viene con la app.
  useEffect(() => {
    sembrarBancoDeIdeas().catch(() => undefined)
  }, [])

  const ideas = datos ?? []
  const clientes = (abonos ?? []).filter((a) => a.activo).sort((a, b) => a.nombreCliente.localeCompare(b.nombreCliente, 'es'))
  const sinRubro = clientes.filter((a) => a.rubro === null)
  const elegido = clientes.find((a) => a.id === cliente)

  const delCliente = useMemo(() => {
    if (cliente === TODO) return ideas
    if (elegido) return ideasDeCliente(ideas, elegido)
    return ideasDeClientes(ideas, clientes)
  }, [ideas, cliente, elegido, clientes])

  const porTipo = delCliente.filter((i) => tipo === 'todas' || i.tipo === tipo)
  const enVista = (v: Vista) =>
    porTipo.filter((i) => (v === 'para-hacer' ? i.estado === 'nueva' || i.estado === 'guardada' : v === 'guardadas' ? i.estado === 'guardada' : v === 'en-plan' ? i.estado === 'en_plan' : i.estado === 'descartada'))
  const visibles = ordenarIdeas(enVista(vista))
  const deIA = ideas.filter((i) => i.origen === 'ia').length

  const clienteDeIdea = (i: Idea) => abonos?.find((a) => a.id === i.abonoId)

  async function alternarGuardada(i: Idea) {
    await cambiarEstadoIdea(i.id, i.estado === 'guardada' ? 'nueva' : 'guardada')
  }

  async function eliminar(i: Idea) {
    if (await confirmar({ titulo: `¿Eliminar "${i.titulo}"?`, mensaje: 'Se borra para siempre. Si solo no te sirve ahora, mejor tocá "No me sirve".' })) {
      await eliminarIdeas([i])
      toast.info('Idea eliminada')
    }
  }

  async function vaciarDescartadas() {
    const descartadas = ideas.filter((i) => i.estado === 'descartada')
    if (await confirmar({ titulo: `¿Eliminar las ${descartadas.length} ideas descartadas?`, mensaje: 'Se borran para siempre, de todos los clientes. Las demás quedan igual.' })) {
      await eliminarIdeas(descartadas)
      toast.info('Descartadas eliminadas')
    }
  }

  async function descartar(i: Idea) {
    await cambiarEstadoIdea(i.id, 'descartada')
    toast.info('Idea descartada')
  }

  return (
    <>
      <PageHeader
        titulo="Ideas para videos"
        icono={<Lightbulb />}
        subtitulo="Graciosas y de marketing, pensadas para tus clientes"
        acciones={
          <Button icono={<Share2 className="size-4" />} onClick={() => navigate('/compartir')}>
            Agregar video de IG o TikTok
          </Button>
        }
      />

      <Card className="relative mb-5 flex items-start gap-3 overflow-hidden p-4">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-600 text-white">
          <Sparkles className="size-[18px]" />
        </div>
        <p className="text-sm leading-relaxed text-muted">
          <span className="font-bold text-ink">La IA suma ideas nuevas para cada cliente los lunes y jueves</span>, según su rubro y lo que hace, con un video de TikTok o Instagram que ya funcionó haciendo algo parecido.{' '}
          {deIA > 0 ? `Ya hay ${deIA} ${deIA === 1 ? 'idea' : 'ideas'} de la IA.` : 'Todavía no llegó ninguna; mientras, tenés el banco de ideas de la app.'} Las que te gusten, guardalas o pasalas al Plan.
        </p>
      </Card>

      {sinRubro.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <span className="text-ink">
            Para ver ideas de <strong>{sinRubro.map((a) => a.nombreCliente).join(', ')}</strong>, elegí su rubro en el abono (Colaboraciones → Mensuales → Editar).
          </span>
          <Button tamano="sm" variante="suave" onClick={() => navigate('/colaboraciones')}>
            Ir a los abonos
          </Button>
        </div>
      )}

      {/* Para quién */}
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
        <Chip activo={cliente === MIS_CLIENTES} onClick={() => setCliente(MIS_CLIENTES)}>
          Mis clientes
        </Chip>
        {clientes.map((a) => (
          <Chip key={a.id} activo={cliente === a.id} onClick={() => setCliente(a.id)} color={colorDeAbono(a).base}>
            {a.nombreCliente}
            {a.rubro && <span className="font-normal opacity-70">· {etiquetaRubro[a.rubro]}</span>}
          </Chip>
        ))}
        <Chip activo={cliente === TODO} onClick={() => setCliente(TODO)}>
          Todo el banco
        </Chip>
      </div>

      {/* Qué tipo */}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {(['todas', ...tiposIdea] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tipo === t}
            onClick={() => setTipo(t)}
            className={cn('rounded-full px-3 py-1.5 text-xs font-bold transition-colors', tipo === t ? 'bg-brand-600 text-white' : 'bg-ink/6 text-muted hover:text-ink')}
          >
            {t === 'todas' ? 'Todas' : `${etiquetaTipoIdea[t]}s`}
          </button>
        ))}
      </div>

      <Tabs
        className="mb-5"
        valor={vista}
        onChange={setVista}
        pestanas={[
          { valor: 'para-hacer', etiqueta: 'Para hacer', cantidad: enVista('para-hacer').length },
          { valor: 'guardadas', etiqueta: 'Guardadas', cantidad: enVista('guardadas').length, icono: <Star /> },
          { valor: 'en-plan', etiqueta: 'En el plan', cantidad: enVista('en-plan').length },
          { valor: 'descartadas', etiqueta: 'Descartadas', cantidad: enVista('descartadas').length },
        ]}
      />

      {vista === 'descartadas' && ideas.some((i) => i.estado === 'descartada') && (
        <div className="mb-4 flex justify-end">
          <Button tamano="sm" variante="fantasma" icono={<Trash2 className="size-4" />} onClick={() => void vaciarDescartadas()}>
            Eliminar todas las descartadas
          </Button>
        </div>
      )}

      {cargando ? (
        <ListaCargando />
      ) : visibles.length === 0 ? (
        <EmptyState
          icono={<Lightbulb />}
          titulo={vista === 'para-hacer' ? 'No hay ideas para este filtro' : 'Nada por acá todavía'}
          descripcion={
            vista === 'para-hacer'
              ? clientes.length === 0
                ? 'Cargá tus clientes fijos en Colaboraciones → Mensuales, con su rubro, y acá aparecen las ideas para cada uno.'
                : 'Probá con otro tipo o con "Todo el banco".'
              : vista === 'guardadas'
                ? 'Tocá la estrella en una idea para guardarla para más adelante.'
                : vista === 'en-plan'
                  ? 'Cuando pases una idea al Plan, aparece acá.'
                  : 'Las que marques como "No me sirve" quedan acá, por si cambiás de opinión.'
          }
        />
      ) : (
        <div className="masonry">
          {visibles.map((i, n) => (
            <ItemAnimado key={i.id} indice={n} className="mb-4 break-inside-avoid">
              <TarjetaIdea
                idea={i}
                cliente={clienteDeIdea(i)}
                onGuardar={() => void alternarGuardada(i)}
                onPlan={() => dialogo.abrir(i)}
                onDescartar={() => void descartar(i)}
                onRecuperar={() => void cambiarEstadoIdea(i.id, 'nueva')}
                onVerPlan={() => navigate('/plan')}
                onEliminar={() => void eliminar(i)}
                onVerEjemplo={() => setViendo(i)}
                onCambiarEjemplo={() => dialogoEjemplo.abrir(i)}
                vistaPrevia={vistaPrevia}
              />
            </ItemAnimado>
          ))}
        </div>
      )}

      <ReproductorInstagram video={viendo && { clave: viendo.id, url: viendo.ejemploUrl, titulo: `Ejemplo: ${viendo.titulo}` }} onClose={() => setViendo(null)} />
      <FormularioEjemplo dialogo={dialogoEjemplo} onListo={(hay) => toast.exito(hay ? 'Video de ejemplo guardado' : 'Video de ejemplo quitado')} />
      <AlPlan dialogo={dialogo} clientes={clientes} clienteElegido={elegido} onListo={() => toast.exito('Pasó al Plan de videos')} />
    </>
  )
}

function Chip({ activo, onClick, color, children }: { activo: boolean; onClick: () => void; color?: string; children: React.ReactNode }) {
  return (
    <motion.button
      type="button"
      aria-pressed={activo}
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors',
        activo ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink',
      )}
    >
      {color && <span style={{ backgroundColor: color }} className="size-2.5 rounded-full" />}
      {children}
    </motion.button>
  )
}

interface PropsTarjeta {
  idea: Idea
  cliente: Abono | undefined
  onGuardar: () => void
  onPlan: () => void
  onDescartar: () => void
  onRecuperar: () => void
  onVerPlan: () => void
  onEliminar: () => void
  /** Abre el video de ejemplo de Instagram en el visor grande. */
  onVerEjemplo: () => void
  /** Pone, cambia o quita el video de ejemplo. */
  onCambiarEjemplo: () => void
  vistaPrevia: boolean
}

function TarjetaIdea({ idea, cliente, onGuardar, onPlan, onDescartar, onRecuperar, onVerPlan, onEliminar, onVerEjemplo, onCambiarEjemplo, vistaPrevia }: PropsTarjeta) {
  const guardada = idea.estado === 'guardada'
  return (
    <Card className={cn('p-5', idea.estado === 'descartada' && 'opacity-60')}>
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          <Badge tono={tonoTipo[idea.tipo]}>{etiquetaTipoIdea[idea.tipo]}</Badge>
          {idea.origen === 'ia' ? (
            <Badge tono="violeta" icono={<Sparkles className="size-3.5" />}>
              IA{cliente ? ` · ${cliente.nombreCliente}` : ''}
            </Badge>
          ) : idea.origen === 'propia' ? (
            <Badge tono="info" icono={<Share2 className="size-3.5" />}>
              Tuya · {cliente ? cliente.nombreCliente : etiquetaRubro[idea.rubro]}
            </Badge>
          ) : (
            <Badge>{etiquetaRubro[idea.rubro]}</Badge>
          )}
        </div>
        {idea.estado !== 'en_plan' && idea.estado !== 'descartada' && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={onGuardar}
            aria-pressed={guardada}
            aria-label={guardada ? 'Sacar de guardadas' : 'Guardar para más adelante'}
            title={guardada ? 'Sacar de guardadas' : 'Guardar para más adelante'}
            className={cn('grid size-8 shrink-0 place-items-center rounded-full transition-colors', guardada ? 'text-amber-500' : 'text-faint hover:text-amber-500')}
          >
            <Star className={cn('size-5', guardada && 'fill-current')} />
          </motion.button>
        )}
        <Menu
          className="-mr-2 shrink-0"
          items={[
            { etiqueta: idea.ejemploUrl ? 'Cambiar el video de ejemplo' : 'Poner un video de ejemplo', icono: <Link2 className="size-4" />, onClick: onCambiarEjemplo },
            { etiqueta: 'Eliminar idea', icono: <Trash2 className="size-4" />, onClick: onEliminar, peligro: true },
          ]}
        />
      </div>

      <h3 className="mt-3 text-base font-extrabold leading-snug tracking-tight text-ink">{idea.titulo}</h3>
      {idea.formato && <p className="mt-0.5 text-xs font-semibold text-muted">{idea.formato}</p>}

      {idea.ejemploUrl && <EjemploDeIdea idea={idea} vistaPrevia={vistaPrevia} onVer={onVerEjemplo} onCambiar={onCambiarEjemplo} />}

      {idea.gancho && (
        <div className="mt-3 rounded-xl bg-brand-500/8 px-3 py-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-700 dark:text-brand-300">Gancho</p>
          <p className="mt-0.5 text-sm text-ink">{idea.gancho}</p>
        </div>
      )}

      {idea.pasos.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-faint">Cómo grabarla</p>
          <ol className="mt-1.5 space-y-1 text-sm text-ink">
            {idea.pasos.map((p, n) => (
              <li key={n} className="flex gap-2">
                <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-ink/8 text-[10px] font-bold text-muted">{n + 1}</span>
                <span className="leading-snug">{p}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {idea.audio && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
          <Music className="size-3.5 shrink-0" />
          {idea.audio}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {idea.estado === 'descartada' ? (
          <Button tamano="sm" icono={<RotateCcw className="size-4" />} onClick={onRecuperar}>
            Recuperar
          </Button>
        ) : idea.estado === 'en_plan' ? (
          <Button tamano="sm" variante="suave" icono={<ArrowRight className="size-4" />} onClick={onVerPlan}>
            Ver en el plan
          </Button>
        ) : (
          <>
            <Button tamano="sm" variante="primario" icono={<ArrowRight className="size-4" />} onClick={onPlan}>
              Pasar al plan
            </Button>
            <Button tamano="sm" variante="fantasma" icono={<ThumbsDown className="size-4" />} onClick={onDescartar}>
              No me sirve
            </Button>
          </>
        )}
      </div>
      {!idea.ejemploUrl && idea.estado !== 'descartada' && (
        <button type="button" onClick={onCambiarEjemplo} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
          <Link2 className="size-3.5" />
          Poner un video de ejemplo
        </button>
      )}
    </Card>
  )
}

/**
 * El video real que sirve de ejemplo: de Instagram, con el cuadro del video en
 * chiquito (al tocarlo se ve en grande, dentro de la app); de TikTok, un acceso
 * que lo abre en TikTok (su reproductor no funciona dentro de otras webs en España).
 */
function EjemploDeIdea({ idea, vistaPrevia, onVer, onCambiar }: { idea: Idea; vistaPrevia: boolean; onVer: () => void; onCambiar: () => void }) {
  const video = analizarUrlVideo(idea.ejemploUrl)
  if (!video) return null
  const deInstagram = video.plataforma === 'instagram'
  const abrir = deInstagram ? onVer : () => abrirEnPestana(video.url)

  return (
    <div className="mt-3 flex gap-3 rounded-xl border border-line bg-ink/[0.03] p-2.5">
      <button
        type="button"
        onClick={abrir}
        aria-label={deInstagram ? 'Ver el video de ejemplo' : 'Ver el video de ejemplo en TikTok'}
        className={cn(
          'relative aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-lg',
          deInstagram ? 'bg-gradient-to-br from-fuchsia-600 via-rose-500 to-amber-400' : 'bg-gradient-to-br from-zinc-900 via-zinc-800 to-cyan-900',
        )}
      >
        {deInstagram && vistaPrevia && <VistaPreviaReel url={video.url} titulo={idea.titulo} />}
        <span className="absolute inset-0 grid place-items-center bg-black/15">
          <span className="grid size-8 place-items-center rounded-full bg-white/90 text-zinc-900 shadow">
            <Play className="ml-0.5 size-4 fill-current" />
          </span>
        </span>
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-[11px] font-bold uppercase tracking-wide text-faint">Video de ejemplo · {deInstagram ? 'Instagram' : 'TikTok'}</p>
        {idea.ejemploNota && <p className="mt-0.5 line-clamp-3 text-xs leading-snug text-ink">{idea.ejemploNota}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5">
          <button type="button" onClick={abrir} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">
            {deInstagram ? <Play className="size-3.5" /> : <ExternalLink className="size-3.5" />}
            {deInstagram ? 'Verlo' : 'Verlo en TikTok'}
          </button>
          <button type="button" onClick={onCambiar} className="text-xs font-semibold text-muted hover:text-ink">
            Cambiar
          </button>
        </div>
      </div>
    </div>
  )
}

/** Para poner a mano el video de ejemplo de una idea (o cambiarlo, o quitarlo). */
function FormularioEjemplo(props: { dialogo: Dialogo<Idea>; onListo: (hay: boolean) => void }) {
  return <CamposEjemplo key={props.dialogo.clave} {...props} />
}

function CamposEjemplo({ dialogo, onListo }: { dialogo: Dialogo<Idea>; onListo: (hay: boolean) => void }) {
  const idea = dialogo.valor
  const [url, setUrl] = useState(idea?.ejemploUrl ?? '')
  const [nota, setNota] = useState(idea?.ejemploNota ?? '')
  const valido = url.trim() === '' || analizarUrlVideo(url) !== null

  return (
    <FormModal
      open={dialogo.abierto}
      onClose={dialogo.cerrar}
      titulo="Video de ejemplo"
      descripcion="Pegá el link de un reel de Instagram o de un video de TikTok que haga algo parecido. Dejalo vacío para quitarlo."
      etiquetaGuardar="Guardar"
      onSubmit={async () => {
        if (!idea) return
        if (!(await cambiarEjemploIdea(idea.id, url, nota))) throw new ErrorDeValidacion('Ese link no es de un reel de Instagram ni de un video de TikTok.')
        onListo(url.trim() !== '')
      }}
    >
      <Campo etiqueta="Link del video" ayuda={valido ? undefined : 'Tiene que ser el link de un reel de Instagram o de un video de TikTok.'}>
        {(id) => <Input id={id} type="url" inputMode="url" placeholder="https://www.instagram.com/reel/..." value={url} onChange={(e) => setUrl(e.target.value)} />}
      </Campo>
      <Campo etiqueta="Qué tiene de bueno" opcional>
        {(id) => <Input id={id} placeholder="Ej.: 2M de vistas, el gancho del principio" value={nota} onChange={(e) => setNota(e.target.value)} />}
      </Campo>
    </FormModal>
  )
}

interface PropsAlPlan {
  dialogo: Dialogo<Idea>
  clientes: Abono[]
  clienteElegido: Abono | undefined
  onListo: () => void
}

/** Antes de pasar una idea al Plan: para qué cliente es y para cuándo (si se sabe). */
function AlPlan(props: PropsAlPlan) {
  return <FormularioAlPlan key={props.dialogo.clave} {...props} />
}

function FormularioAlPlan({ dialogo, clientes, clienteElegido, onListo }: PropsAlPlan) {
  const idea = dialogo.valor
  // El cliente más probable: el de la idea, el que está filtrado, o el único de ese rubro.
  const deEseRubro = idea ? clientes.filter((c) => c.rubro === idea.rubro) : []
  const sugerido = idea?.abonoId ?? clienteElegido?.id ?? (deEseRubro.length === 1 ? deEseRubro[0].id : '')
  const [abonoId, setAbonoId] = useState(sugerido)
  const [fecha, setFecha] = useState(aInputFecha(null))

  return (
    <FormModal
      open={dialogo.abierto}
      onClose={dialogo.cerrar}
      titulo="Pasar al plan"
      descripcion={idea ? `"${idea.titulo}" entra al Plan de videos en la etapa Guion.` : undefined}
      etiquetaGuardar="Pasar al plan"
      onSubmit={async () => {
        if (!idea) return
        await pasarIdeaAlPlan(idea, abonoId === '' ? null : abonoId, desdeInputFecha(fecha))
        onListo()
      }}
    >
      <Campo etiqueta="Para qué cliente">
        {(id) => (
          <Select id={id} value={abonoId} onChange={(e) => setAbonoId(e.target.value)}>
            <option value="">Sin cliente</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombreCliente}
              </option>
            ))}
          </Select>
        )}
      </Campo>
      <Campo etiqueta="Para cuándo tiene que estar publicado" opcional>
        {(id) => <Input id={id} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
      </Campo>
    </FormModal>
  )
}
