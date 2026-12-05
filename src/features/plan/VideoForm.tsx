import { useState } from 'react'
import { etapas, etiquetaEtapa } from '../../domain/plan'
import type { Abono, EtapaVideo, VideoPlan } from '../../domain/types'
import { aInputFecha, desdeInputFecha } from '../../lib/dates'
import { guardarVideo } from '../../services/plan'
import { Campo, Input, Select, Textarea } from '../../ui/Fields'
import { FormModal } from '../../ui/FormModal'
import type { Dialogo } from '../../ui/useDialogo'

/** Qué abre el formulario: un video para editar, o uno nuevo ya en una etapa o para un cliente. */
export interface ValorVideo {
  existente?: VideoPlan
  etapa?: EtapaVideo
  abonoId?: string
}

const OTRO = '__otro__'

export function VideoForm({ dialogo, abonos }: { dialogo: Dialogo<ValorVideo>; abonos: Abono[] }) {
  return <Formulario key={dialogo.clave} dialogo={dialogo} abonos={abonos} />
}

function Formulario({ dialogo, abonos }: { dialogo: Dialogo<ValorVideo>; abonos: Abono[] }) {
  const existente = dialogo.valor?.existente
  const [titulo, setTitulo] = useState(existente?.titulo ?? '')
  const [cliente, setCliente] = useState(existente ? (existente.abonoId ?? (existente.cliente ? OTRO : '')) : (dialogo.valor?.abonoId ?? ''))
  const [otroCliente, setOtroCliente] = useState(existente?.cliente ?? '')
  const [etapa, setEtapa] = useState<EtapaVideo>(existente?.etapa ?? dialogo.valor?.etapa ?? 'idea')
  const [fecha, setFecha] = useState(aInputFecha(existente?.fechaPublicacion ?? null))
  const [notas, setNotas] = useState(existente?.notas ?? '')

  const activos = abonos.filter((a) => a.activo || a.id === existente?.abonoId)

  return (
    <FormModal
      open={dialogo.abierto}
      onClose={dialogo.cerrar}
      titulo={existente ? 'Editar video' : 'Nuevo video'}
      descripcion="Cada video va pasando por las etapas hasta publicarse."
      etiquetaGuardar={existente ? 'Actualizar' : 'Guardar'}
      mensajeExito={existente ? 'Video actualizado' : 'Video agregado al plan'}
      onSubmit={async () => {
        await guardarVideo(
          {
            titulo,
            abonoId: cliente !== '' && cliente !== OTRO ? cliente : null,
            cliente: cliente === OTRO ? otroCliente : '',
            etapa,
            fechaPublicacion: desdeInputFecha(fecha),
            notas,
          },
          existente,
        )
      }}
    >
      <Campo etiqueta="De qué es el video">
        {(id) => <Input id={id} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ej: Unboxing del móvil nuevo" autoFocus />}
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Cliente" opcional>
          {(id) => (
            <Select id={id} value={cliente} onChange={(e) => setCliente(e.target.value)}>
              <option value="">Sin cliente</option>
              {activos.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombreCliente}
                </option>
              ))}
              <option value={OTRO}>Otro cliente…</option>
            </Select>
          )}
        </Campo>
        <Campo etiqueta="Etapa">
          {(id) => (
            <Select id={id} value={etapa} onChange={(e) => setEtapa(e.target.value as EtapaVideo)}>
              {etapas.map((e) => (
                <option key={e} value={e}>
                  {etiquetaEtapa[e]}
                </option>
              ))}
            </Select>
          )}
        </Campo>
      </div>

      {cliente === OTRO && (
        <Campo etiqueta="Nombre del cliente">{(id) => <Input id={id} value={otroCliente} onChange={(e) => setOtroCliente(e.target.value)} />}</Campo>
      )}

      <Campo etiqueta="Para cuándo tiene que estar publicado" opcional>
        {(id) => <Input id={id} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />}
      </Campo>

      <Campo etiqueta="Notas" opcional ayuda="Guion, tomas, audio, lo que haga falta recordar">
        {(id) => <Textarea id={id} value={notas} onChange={(e) => setNotas(e.target.value)} rows={5} />}
      </Campo>
    </FormModal>
  )
}
