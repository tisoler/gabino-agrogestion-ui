import { useState } from 'react'
import useSWR from 'swr'
import {
  AlertCircle,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Trash2,
  User,
} from 'lucide-react'
import api, { fetcher } from '../lib/api'
import { useAuth } from '../contexts/auth-context'

interface SegmentoPlan {
  hasta: number | null
  precio: number
}

interface ProduccionBalance {
  idCampania: number
  periodo: string
  lote: string
  cultivo: string
  creadoEn: string
  fechaSiembra: string | null
  estado: 'pendiente' | 'pagado'
  monto: number
  precioReferencia: number | null
  usoTarifaBase: boolean
  meses: number
  fechaPago: string | null
}

interface DuenoBalance {
  idUsuario: string
  nombre: string
  email: string
  aCobrar: number
  cobrado: number
  producciones: ProduccionBalance[]
}

interface EmpresaBalance {
  idEmpresa: number
  nombre: string
  aCobrar: number
  cobrado: number
  duenos: DuenoBalance[]
}

interface Balance {
  desde: string
  hasta: string
  tarifaBase: number
  plan: {
    precioReferencia: number
    segmentos: SegmentoPlan[]
  }
  periodosDisponibles: string[]
  resumen: {
    aCobrar: number
    cobrado: number
    total: number
    pendientes: number
    pagados: number
  }
  empresas: EmpresaBalance[]
}

const anioActual = new Date().getFullYear()

const fmtARS = (n: number | null | undefined): string =>
  n === null || n === undefined || Number.isNaN(Number(n))
    ? '—'
    : `$${Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const fmtFecha = (iso: string | null): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-AR')
}

function toggleEnSet<T>(prev: Set<T>, v: T): Set<T> {
  const next = new Set(prev)
  if (next.has(v)) next.delete(v)
  else next.add(v)
  return next
}

interface FilaSegmento {
  hasta: string // '' = tramo abierto (último)
  precio: string
}

function PlanEditor({ segmentosIniciales, onGuardado, onEdit }: { segmentosIniciales: SegmentoPlan[]; onGuardado: () => void; onEdit: () => void }) {
  const [filas, setFilas] = useState<FilaSegmento[]>(() =>
    segmentosIniciales.map((s) => ({
      hasta: s.hasta == null ? '' : String(s.hasta),
      precio: String(s.precio),
    })),
  )
  const [guardando, setGuardando] = useState(false)
  const [msg, setMsg] = useState<'ok' | 'error' | null>(null)

  const setFila = (i: number, campo: keyof FilaSegmento, valor: string) => {
    setMsg(null)
    onEdit()
    setFilas((prev) => prev.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)))
  }

  const agregarSegmento = () => {
    setMsg(null)
    onEdit()
    setFilas((prev) => {
      if (prev.length === 0) return [{ hasta: '3', precio: '30000' }, { hasta: '', precio: '30000' }]
      const abierto = prev[prev.length - 1]
      const ultimoFinito = [...prev].reverse().find((f) => f.hasta !== '')
      const base = ultimoFinito ? Number(ultimoFinito.hasta) : 0
      const nuevo: FilaSegmento = { hasta: String(base + 3), precio: abierto.precio || '30000' }
      return [...prev.slice(0, -1), nuevo, abierto]
    })
  }

  const quitarSegmento = (i: number) => {
    setMsg(null)
    onEdit()
    setFilas((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : prev))
  }

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    const segmentos: SegmentoPlan[] = []
    let anterior = 0
    let valido = filas.length > 0
    for (let i = 0; i < filas.length; i++) {
      const precio = Number(filas[i].precio)
      if (!Number.isFinite(precio) || precio <= 0) valido = false
      if (i === filas.length - 1) {
        segmentos.push({ hasta: null, precio })
      } else {
        const hasta = Number(filas[i].hasta)
        if (!Number.isInteger(hasta) || hasta <= anterior) valido = false
        anterior = hasta
        segmentos.push({ hasta, precio })
      }
    }
    if (!valido) {
      setMsg('error')
      return
    }
    setGuardando(true)
    setMsg(null)
    try {
      await api.patch('/facturacion/plan', { segmentos })
      // El aviso de éxito lo muestra el padre: este editor se remonta al
      // cambiar los segmentos (key) y perdería su estado local.
      onGuardado()
    } catch {
      setMsg('error')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-2 pt-1 border-t border-border">
      <p className="text-xs text-muted-foreground">
        Cuota <strong>mensual por productor</strong> según producciones activas en el mes. Se acumula
        y se paga junto en la cosecha de cada producción; al cambiar los valores, las
        <strong> pagadas conservan</strong> su monto histórico.
      </p>
      <div className="space-y-1.5">
        {filas.map((f, i) => {
          const esUltimo = i === filas.length - 1
          return (
            <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground text-xs w-36">
                {i === 0 ? 'Hasta' : 'Desde anterior hasta'}
              </span>
              <input
                type="number"
                min={1}
                step={1}
                value={f.hasta}
                disabled={esUltimo}
                placeholder="∞"
                onChange={(e) => setFila(i, 'hasta', e.target.value)}
                aria-label={esUltimo ? 'Tramo abierto' : 'Cantidad de producciones hasta'}
                className="w-20 px-2 py-1.5 rounded-md border border-border bg-input-background tabular-nums outline-none focus:border-primary disabled:opacity-50"
              />
              <span className="text-xs text-muted-foreground">
                {esUltimo ? 'producciones en adelante · cuota $' : 'producciones · cuota $'}
              </span>
              <input
                type="number"
                min={1}
                step="0.01"
                value={f.precio}
                onChange={(e) => setFila(i, 'precio', e.target.value)}
                aria-label="Cuota mensual en pesos"
                className="w-28 px-2 py-1.5 rounded-md border border-border bg-input-background tabular-nums outline-none focus:border-primary"
              />
              {filas.length > 1 && (
                <button
                  type="button"
                  onClick={() => quitarSegmento(i)}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive-soft transition-colors cursor-pointer"
                  aria-label="Quitar segmento"
                  title="Quitar segmento"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={agregarSegmento}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
        >
          <Plus className="size-3.5" strokeWidth={1.75} />
          Agregar segmento
        </button>
        <button
          type="submit"
          disabled={guardando}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          {guardando && <Loader2 className="size-3.5 animate-spin" />}
          Guardar plan
        </button>
        {msg === 'error' && (
          <span className="inline-flex items-center gap-1 text-xs text-destructive">
            <AlertCircle className="size-3.5" /> Revisá los valores: precios mayores a 0 y topes crecientes
          </span>
        )}
      </div>
    </form>
  )
}

export default function Facturacion() {
  const { isSysAdmin } = useAuth()
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [campaniaFiltro, setCampaniaFiltro] = useState('')
  // Sets de colapsados (opt-out): todo arranca expandido…
  const [empresasColapsadas, setEmpresasColapsadas] = useState<Set<number>>(new Set())
  const [duenosColapsados, setDuenosColapsados] = useState<Set<string>>(new Set())
  // …excepto las pagadas por empresa, que arrancan colapsadas (opt-in).
  const [pagadasAbiertas, setPagadasAbiertas] = useState<Set<number>>(new Set())
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [planGuardadoOk, setPlanGuardadoOk] = useState(false)

  const params = new URLSearchParams()
  if (desde) params.set('desde', desde)
  if (hasta) params.set('hasta', hasta)
  if (campaniaFiltro) params.set('campania', campaniaFiltro)
  const swrKey = isSysAdmin ? `/facturacion/balance?${params.toString()}` : null
  const { data, isLoading, mutate } = useSWR<Balance>(swrKey, fetcher, {
    revalidateOnFocus: false,
  })

  const cambiarEstado = async (p: ProduccionBalance) => {
    const nuevo = p.estado === 'pagado' ? 'pendiente' : 'pagado'
    const confirma = window.confirm(
      nuevo === 'pagado'
        ? `¿Marcar como PAGADA la producción ${p.periodo} (${p.lote}) por ${fmtARS(p.monto)} (${p.meses} meses devengados)? Se congela el acumulado como registro histórico.`
        : `¿Volver a PENDIENTE la producción ${p.periodo} (${p.lote})? Se limpia el registro de pago y vuelve a devengar.`,
    )
    if (!confirma) return
    setPendingId(p.idCampania)
    setError(null)
    try {
      await api.patch(`/facturacion/pagos/${p.idCampania}`, { estado: nuevo })
      await mutate()
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      setError(e?.response?.data?.message || e?.message || 'No se pudo actualizar el estado de pago')
    } finally {
      setPendingId(null)
    }
  }

  const renderProduccion = (p: ProduccionBalance) => (
    <li
      key={p.idCampania}
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 pl-6 sm:pl-10"
    >
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-medium text-foreground truncate">
          {p.periodo} · {p.lote}
        </p>
        <p className="text-xs text-muted-foreground">
          {p.cultivo} · {p.meses} {p.meses === 1 ? 'mes' : 'meses'}
          {p.fechaSiembra ? ` · siembra ${fmtFecha(p.fechaSiembra)}` : ` · creada ${fmtFecha(p.creadoEn)}`}
          {p.estado === 'pagado' && p.fechaPago && (
            <> · pagada {fmtFecha(p.fechaPago)}</>
          )}
        </p>
      </div>
      <span className="text-sm font-semibold tabular-nums text-foreground">
        {fmtARS(p.monto)}
      </span>
      <span
        className={`text-[10px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 ${p.estado === 'pagado'
            ? 'text-success bg-success-soft'
            : 'text-warning bg-warning-soft'
          }`}
      >
        {p.estado}
      </span>
      <button
        onClick={() => cambiarEstado(p)}
        disabled={pendingId === p.idCampania}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
      >
        {pendingId === p.idCampania && <Loader2 className="size-3 animate-spin" />}
        {p.estado === 'pagado' ? 'Volver a pendiente' : 'Marcar pagado'}
      </button>
    </li>
  )

  const renderDueno = (
    empresa: EmpresaBalance,
    dueno: DuenoBalance,
    producciones: ProduccionBalance[],
    modo: 'pendientes' | 'pagadas',
  ) => {
    const key = `${modo}:${empresa.idEmpresa}:${dueno.idUsuario}`
    const colapsado = duenosColapsados.has(key)
    const total = producciones.reduce((acc, p) => acc + p.monto, 0)
    return (
      <div key={key}>
        <button
          onClick={() => setDuenosColapsados((prev) => toggleEnSet(prev, key))}
          className="w-full flex items-center gap-2.5 px-4 py-2.5 pl-6 bg-muted/30 hover:bg-accent/50 transition-colors cursor-pointer text-left"
        >
          <User className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <span className="text-sm text-foreground truncate flex-1">
            {dueno.nombre}
            {dueno.email && (
              <span className="text-xs text-muted-foreground ml-2">{dueno.email}</span>
            )}
          </span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {modo === 'pendientes' ? 'A cobrar' : 'Cobrado'}:{' '}
            <strong className="text-foreground">{fmtARS(total)}</strong>
            {' · '}
            {producciones.length} {producciones.length === 1 ? 'producción' : 'producciones'}
          </span>
          {colapsado ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
        </button>
        {!colapsado && <ul className="divide-y divide-border">{producciones.map(renderProduccion)}</ul>}
      </div>
    )
  }

  if (!isSysAdmin) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <AlertCircle className="size-10 text-destructive mb-4" strokeWidth={1.5} />
        <h2 className="text-xl font-semibold text-foreground">Acceso Denegado</h2>
        <p className="text-sm text-muted-foreground mt-1.5">No tenés permisos para ver esta sección.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-foreground tracking-tight">Facturación</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Cuota mensual por productor según producciones activas, acumulada hasta la
          cosecha de cada producción. Sin fechas ni campaña = todo el histórico.
        </p>
      </div>

      {/* Filtros: campaña + fechas por creación */}
      <section className="bg-card border border-border rounded-lg p-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Campaña
          <select
            value={campaniaFiltro}
            onChange={(e) => setCampaniaFiltro(e.target.value)}
            className="px-3 py-2 rounded-md border border-border bg-input-background text-sm text-foreground outline-none focus:border-primary"
          >
            <option value="">Todas las campañas</option>
            {(data?.periodosDisponibles ?? []).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Desde (creación)
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className="px-3 py-2 rounded-md border border-border bg-input-background text-sm text-foreground outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Hasta (creación)
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className="px-3 py-2 rounded-md border border-border bg-input-background text-sm text-foreground outline-none focus:border-primary"
          />
        </label>
        <button
          onClick={() => { setDesde(`${anioActual}-01-01`); setHasta(`${anioActual}-12-31`) }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-border text-sm text-muted-foreground hover:bg-accent transition-colors cursor-pointer"
        >
          <CalendarDays className="size-4" strokeWidth={1.75} />
          Año actual
        </button>
      </section>

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground p-6 justify-center">
          <Loader2 className="size-4 animate-spin" /> Cargando balance…
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 text-sm text-destructive bg-destructive-soft border border-destructive/30 rounded-md px-3 py-2">
          <AlertCircle className="size-3.5 shrink-0" /> {error}
        </div>
      )}

      {data && (
        <>
          {/* Resumen */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-card border border-border rounded-lg p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Saldo a cobrar ({data.resumen.pendientes})
              </p>
              <p className="text-2xl font-semibold tabular-nums text-foreground mt-1">{fmtARS(data.resumen.aCobrar)}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Cobrado ({data.resumen.pagados})
              </p>
              <p className="text-2xl font-semibold tabular-nums text-success mt-1">{fmtARS(data.resumen.cobrado)}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total</p>
              <p className="text-2xl font-semibold tabular-nums text-foreground mt-1">{fmtARS(data.resumen.total)}</p>
            </div>
          </section>

          {/* Plan mensual */}
          <section className="bg-card border border-border rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>
                Plan mensual: <strong className="tabular-nums text-foreground">{fmtARS(data.plan.precioReferencia)}</strong>{' '}
                hasta 3 producciones activas, con tramos crecientes configurables.
              </span>
            </div>
            <PlanEditor
              key={JSON.stringify(data.plan.segmentos)}
              segmentosIniciales={data.plan.segmentos}
              onGuardado={() => { setPlanGuardadoOk(true); void mutate() }}
              onEdit={() => setPlanGuardadoOk(false)}
            />
            {planGuardadoOk && (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <CheckCircle2 className="size-3.5" /> Plan actualizado
              </span>
            )}
          </section>

          {/* Accordion empresa → (pendientes | pagadas) por dueño */}
          {data.empresas.length === 0 && (
            <p className="text-sm text-muted-foreground text-center p-8">
              No hay producciones con esos criterios.
            </p>
          )}
          {data.empresas.map((empresa) => {
            const empColapsada = empresasColapsadas.has(empresa.idEmpresa)
            const pendientesDe = (d: DuenoBalance) => d.producciones.filter((p) => p.estado === 'pendiente')
            const pagadasDe = (d: DuenoBalance) => d.producciones.filter((p) => p.estado === 'pagado')
            const totalPendientes = empresa.duenos.reduce((a, d) => a + pendientesDe(d).length, 0)
            const totalPagadas = empresa.duenos.reduce((a, d) => a + pagadasDe(d).length, 0)
            const pagadasAbierta = pagadasAbiertas.has(empresa.idEmpresa)
            return (
              <section key={empresa.idEmpresa} className="bg-card border border-border rounded-lg overflow-hidden">
                <button
                  onClick={() => setEmpresasColapsadas((prev) => toggleEnSet(prev, empresa.idEmpresa))}
                  className="w-full flex items-center gap-2.5 px-4 py-3 hover:bg-accent/50 transition-colors cursor-pointer text-left"
                >
                  <Building2 className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  <span className="font-medium text-sm text-foreground truncate flex-1">{empresa.nombre}</span>
                  <span className="hidden sm:inline text-xs text-muted-foreground tabular-nums">
                    A cobrar: <strong className="text-foreground">{fmtARS(empresa.aCobrar)}</strong>
                  </span>
                  <span className="hidden sm:inline text-xs text-muted-foreground tabular-nums">
                    Cobrado: <strong className="text-success">{fmtARS(empresa.cobrado)}</strong>
                  </span>
                  <span className="hidden md:inline text-xs text-muted-foreground tabular-nums">
                    {totalPendientes} pendientes
                  </span>
                  {empColapsada ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
                </button>
                {!empColapsada && (
                  <div className="border-t border-border divide-y divide-border">
                    {empresa.duenos.map((dueno) => {
                      const pendientes = pendientesDe(dueno)
                      return pendientes.length > 0 ? renderDueno(empresa, dueno, pendientes, 'pendientes') : null
                    })}
                    {totalPagadas > 0 && (
                      <div>
                        <button
                          onClick={() => setPagadasAbiertas((prev) => toggleEnSet(prev, empresa.idEmpresa))}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 bg-muted/20 hover:bg-accent/50 transition-colors cursor-pointer text-left"
                          aria-expanded={pagadasAbierta}
                        >
                          <CheckCircle2 className="size-3.5 shrink-0 text-success" strokeWidth={1.75} />
                          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex-1">
                            Pagadas ({totalPagadas})
                          </span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            Cobrado: <strong className="text-success">{fmtARS(empresa.cobrado)}</strong>
                          </span>
                          {pagadasAbierta ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                        </button>
                        {pagadasAbierta && empresa.duenos.map((dueno) => {
                          const pagadas = pagadasDe(dueno)
                          return pagadas.length > 0 ? renderDueno(empresa, dueno, pagadas, 'pagadas') : null
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}
