import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, CalendarDays, Lightbulb, Pencil, Plus, SquareKanban, Target, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useHoy } from '../../app/hooks'
import { useAbonos, useVideos } from '../../data/useData'
import { accionDeEtapa, cuentaPorEtapa, etapaAnterior, etapas, etiquetaEtapa, queHagoAhora, siguienteEtapa } from '../../domain/plan'
import type { Abono, EtapaVideo, VideoPlan } from '../../domain/types'
import { cn } from '../../lib/cn'
import { diasHasta } from '../../lib/dates'
import { eliminarPublicados, eliminarVideo, moverVideo } from '../../services/plan'
import { Badge } from '../../ui/Badge'
import { Button, IconButton } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { useConfirmar } from '../../ui/Confirm'
import { colorDeAbono, estiloPunto } from '../../ui/estilosEvento'
import { Menu } from '../../ui/Menu'
import { EmptyState, ItemAnimado, ListaCargando, PageHeader, PrimaryAction } from '../../ui/Pieces'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/Toast'
import { useDialogo } from '../../ui/useDialogo'
import { VideoForm, type ValorVideo } from './VideoForm'

const columnas = etapas.filter((e) => e !== 'publicado')
const TODOS = 'todos'
const OTROS = 'otros'

/**
 * El plan de videos: cada video es una tarjeta que va pasando de etapa (idea,
 * guion, grabar, editar, publicar). Arriba, "¿Qué hago ahora?" dice qué conviene
 * encarar primero, así con varios clientes no hay que pensar por dónde empezar.
 */
export function PlanPage() {
  const { datos, cargando } = useVideos()
  const { datos: abonos } = useAbonos()
  const hoy = useHoy()
  const navigate = useNavigate()
  const dialogo = useDialogo<ValorVideo>()
  const confirmar = useConfirmar()
  const toast = useToast()
  const [cliente, setCliente] = useState(TODOS)
  const [etapaMovil, setEtapaMovil] = useState<EtapaVideo>('grabar')

  const videos = datos ?? []
  const clientes = (abonos ?? []).filter((a) => a.activo).sort((a, b) => a.nombreCliente.localeCompare(b.nombreCliente, 'es'))
  const abonoDe = (v: VideoPlan) => abonos?.find((a) => a.id === v.abonoId)

  const visibles = useMemo(
    () => videos.filter((v) => cliente === TODOS || (cliente === OTROS ? !v.abonoId : v.abonoId === cliente)),
    [videos, cliente],
  )
  const pendientesDe = (filtro: (v: VideoPlan) => boolean) => videos.filter((v) => v.etapa !== 'publicado' && filtro(v)).length
  const hayOtros = videos.some((v) => !v.abonoId)
  const proximos = queHagoAhora(visibles, hoy)
  const cuenta = cuentaPorEtapa(visibles)
  const publicados = visibles.filter((v) => v.etapa === 'publicado')

  async function avanzar(v: VideoPlan) {
    const siguiente = siguienteEtapa(v.etapa)
    if (!siguiente) return
    await moverVideo(v.id, siguiente)
    toast.exito(siguiente === 'publicado' ? '¡Publicado! 🎉' : `Pasó a ${etiquetaEtapa[siguiente]}`)
  }

  async function borrar(v: VideoPlan) {
    if (await confirmar({ titulo: `¿Eliminar "${v.titulo}"?` })) {
      await eliminarVideo(v.id)
      toast.exito('Video eliminado')
    }
  }

  async function limpiarPublicados() {
    if (await confirmar({ titulo: '¿Sacar los videos publicados?', mensaje: 'Se borran de la lista los que ya están publicados. Los demás quedan igual.' })) {
      await eliminarPublicados(publicados)
      toast.exito('Lista despejada')
    }
  }

  const tarjeta = (v: VideoPlan, i: number) => (
    <ItemAnimado key={v.id} indice={i}>
      <TarjetaVideo video={v} abono={abonoDe(v)} hoy={hoy} onAvanzar={() => void avanzar(v)} onRetroceder={(e) => void moverVideo(v.id, e)} onEditar={() => dialogo.abrir({ existente: v })} onBorrar={() => void borrar(v)} />
    </ItemAnimado>
  )

  return (
    <>
      <PageHeader
        titulo="Plan de videos"
        icono={<SquareKanban />}
        subtitulo="Cada video avanza por etapas hasta publicarse"
        acciones={<PrimaryAction etiqueta="Nuevo video" onClick={() => dialogo.abrir({ abonoId: cliente !== TODOS && cliente !== OTROS ? cliente : undefined })} />}
      />

      {/* Filtro por cliente, con su color y cuántos videos le faltan */}
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
        <Filtro activo={cliente === TODOS} onClick={() => setCliente(TODOS)} etiqueta="Todos" cantidad={pendientesDe(() => true)} />
        {clientes.map((a) => (
          <Filtro key={a.id} activo={cliente === a.id} onClick={() => setCliente(a.id)} etiqueta={a.nombreCliente} color={colorDeAbono(a).base} cantidad={pendientesDe((v) => v.abonoId === a.id)} />
        ))}
        {hayOtros && <Filtro activo={cliente === OTROS} onClick={() => setCliente(OTROS)} etiqueta="Otros" cantidad={pendientesDe((v) => !v.abonoId)} />}
      </div>

      {cargando ? (
        <ListaCargando />
      ) : videos.length === 0 ? (
        <EmptyState
          icono={<SquareKanban />}
          titulo="Todavía no hay videos en el plan"
          descripcion="Cargá los videos que tenés que hacer para cada cliente y movelos de etapa a medida que avanzás. Las ideas de la sección Ideas se pasan acá con un toque."
          accion={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variante="primario" icono={<Plus className="size-4" />} onClick={() => dialogo.abrir()}>
                Agregar el primero
              </Button>
              <Button icono={<Lightbulb className="size-4" />} onClick={() => navigate('/ideas')}>
                Ver ideas
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <QueHagoAhora proximos={proximos} abonoDe={abonoDe} onAvanzar={(v) => void avanzar(v)} onIdeas={() => navigate('/ideas')} />

          {/* Celular: una etapa por vez */}
          <div className="lg:hidden">
            <Tabs
              className="mb-4"
              valor={etapaMovil}
              onChange={setEtapaMovil}
              pestanas={etapas.map((e) => ({ valor: e, etiqueta: etiquetaEtapa[e], cantidad: cuenta[e] }))}
            />
            <div className="space-y-3">
              <AnimatePresence mode="popLayout">{visibles.filter((v) => v.etapa === etapaMovil).map(tarjeta)}</AnimatePresence>
              {cuenta[etapaMovil] === 0 && <p className="rounded-2xl border border-dashed border-line py-8 text-center text-sm text-muted">No hay videos en {etiquetaEtapa[etapaMovil].toLowerCase()}.</p>}
            </div>
          </div>

          {/* Compu: tablero con una columna por etapa */}
          <div className="hidden gap-3 lg:grid lg:grid-cols-5">
            {columnas.map((e) => (
              <section key={e} className="flex min-w-0 flex-col rounded-3xl border border-line bg-surface2/50 p-2.5">
                <div className="mb-2.5 flex items-center justify-between px-1.5">
                  <h2 className="text-sm font-extrabold tracking-tight text-ink">
                    {etiquetaEtapa[e]} <span className="ml-1 text-xs font-bold text-faint">{cuenta[e]}</span>
                  </h2>
                  <IconButton etiqueta={`Agregar en ${etiquetaEtapa[e]}`} className="size-7" onClick={() => dialogo.abrir({ etapa: e, abonoId: cliente !== TODOS && cliente !== OTROS ? cliente : undefined })}>
                    <Plus className="size-4" />
                  </IconButton>
                </div>
                <div className="flex flex-1 flex-col gap-2.5">
                  <AnimatePresence mode="popLayout">{visibles.filter((v) => v.etapa === e).map(tarjeta)}</AnimatePresence>
                </div>
              </section>
            ))}
          </div>

          {publicados.length > 0 && (
            <details className="group mt-6 hidden rounded-3xl border border-line bg-surface p-4 lg:block">
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-ink">
                <span>Publicados ({publicados.length})</span>
                <Button tamano="sm" variante="fantasma" onClick={(ev) => { ev.preventDefault(); void limpiarPublicados() }}>
                  Sacar los publicados
                </Button>
              </summary>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">{publicados.map(tarjeta)}</div>
            </details>
          )}
        </>
      )}

      <VideoForm dialogo={dialogo} abonos={abonos ?? []} />
    </>
  )
}

function Filtro({ activo, onClick, etiqueta, color, cantidad }: { activo: boolean; onClick: () => void; etiqueta: string; color?: string; cantidad: number }) {
  return (
    <motion.button
      type="button"
      aria-pressed={activo}
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition-colors',
        activo ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink',
      )}
    >
      {color && <span style={{ backgroundColor: color }} className="size-2.5 rounded-full" />}
      {etiqueta}
      <span className={cn('text-xs font-bold', activo ? 'opacity-70' : 'text-faint')}>{cantidad}</span>
    </motion.button>
  )
}

interface PropsQueHago {
  proximos: ReturnType<typeof queHagoAhora>
  abonoDe: (v: VideoPlan) => Abono | undefined
  onAvanzar: (v: VideoPlan) => void
  onIdeas: () => void
}

/** Lo que conviene hacer primero, con el botón para marcar el paso como hecho. */
function QueHagoAhora({ proximos, abonoDe, onAvanzar, onIdeas }: PropsQueHago) {
  return (
    <Card className="relative mb-6 overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-10 -top-12 size-44 rounded-full bg-brand-500/10 blur-2xl" />
      <div className="relative mb-3.5 flex items-center gap-2.5">
        <div className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white">
          <Target className="size-[18px]" />
        </div>
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-ink">¿Qué hago ahora?</h2>
          <p className="text-xs text-muted">Primero lo atrasado y lo que vence antes</p>
        </div>
      </div>

      {proximos.length === 0 ? (
        <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-500/8 p-4">
          <p className="text-sm font-semibold text-ink">Todo al día 🎉 No hay videos pendientes.</p>
          <Button tamano="sm" variante="suave" icono={<Lightbulb className="size-4" />} onClick={onIdeas}>
            Buscar ideas
          </Button>
        </div>
      ) : (
        <ol className="relative space-y-2">
          {proximos.map(({ video, cuando, urgente }, i) => {
            const abono = abonoDe(video)
            const siguiente = siguienteEtapa(video.etapa)
            return (
              <motion.li
                key={video.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink/6 text-xs font-extrabold text-ink">{i + 1}</span>
                <div className="min-w-[11rem] flex-1">
                  <p className="text-sm font-bold leading-snug text-ink">
                    {accionDeEtapa[video.etapa]}: {video.titulo}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    {abono && (
                      <span className="inline-flex items-center gap-1.5">
                        <span style={estiloPunto(colorDeAbono(abono))} className="size-2 rounded-full" />
                        {abono.nombreCliente}
                      </span>
                    )}
                    {!abono && video.cliente && <span>{video.cliente}</span>}
                    <span className={cn('font-semibold', urgente ? 'text-rose-600 dark:text-rose-300' : '')}>{cuando}</span>
                  </p>
                </div>
                {siguiente && (
                  <Button tamano="sm" variante="primario" icono={<ArrowRight className="size-4" />} onClick={() => onAvanzar(video)} className="w-full sm:w-auto">
                    Listo, pasar a {etiquetaEtapa[siguiente]}
                  </Button>
                )}
              </motion.li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}

interface PropsTarjeta {
  video: VideoPlan
  abono: Abono | undefined
  hoy: Date
  onAvanzar: () => void
  onRetroceder: (etapa: EtapaVideo) => void
  onEditar: () => void
  onBorrar: () => void
}

function TarjetaVideo({ video, abono, hoy, onAvanzar, onRetroceder, onEditar, onBorrar }: PropsTarjeta) {
  const siguiente = siguienteEtapa(video.etapa)
  const anterior = etapaAnterior(video.etapa)
  const dias = video.fechaPublicacion ? diasHasta(video.fechaPublicacion, hoy) : null
  const atrasado = dias !== null && dias < 0 && video.etapa !== 'publicado'
  const nombreCliente = abono?.nombreCliente ?? video.cliente
  const fecha = video.fechaPublicacion

  return (
    <Card className={cn('relative overflow-hidden p-3.5', video.etapa === 'publicado' && 'opacity-70')}>
      {abono && <span aria-hidden style={estiloPunto(colorDeAbono(abono))} className="absolute inset-y-0 left-0 w-1" />}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {nombreCliente && <p className="mb-0.5 truncate text-[11px] font-bold uppercase tracking-wide text-faint">{nombreCliente}</p>}
          <p className="text-sm font-bold leading-snug text-ink">{video.titulo}</p>
        </div>
        <Menu
          items={[
            { etiqueta: 'Editar', icono: <Pencil />, onClick: onEditar },
            { etiqueta: `Volver a ${anterior ? etiquetaEtapa[anterior] : ''}`, icono: <ArrowLeft />, oculto: !anterior, onClick: () => anterior && onRetroceder(anterior) },
            { etiqueta: 'Eliminar', icono: <Trash2 />, peligro: true, onClick: onBorrar },
          ]}
        />
      </div>

      {video.notas && <p className="mt-1.5 line-clamp-2 whitespace-pre-line text-xs text-muted">{video.notas}</p>}

      {(fecha || siguiente) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {fecha && (
            <Badge tono={atrasado ? 'peligro' : dias === 0 ? 'aviso' : 'neutro'} icono={atrasado ? <TriangleAlert className="size-3.5" /> : <CalendarDays className="size-3.5" />}>
              {atrasado ? 'Atrasado' : dias === 0 ? 'Hoy' : `${fecha.getDate()}/${fecha.getMonth() + 1}`}
            </Badge>
          )}
          {siguiente && (
            <Button tamano="sm" variante="suave" className="ml-auto h-7 px-2.5" icono={<ArrowRight className="size-3.5" />} onClick={onAvanzar}>
              {etiquetaEtapa[siguiente]}
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
