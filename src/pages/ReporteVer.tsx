import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import useSWR from 'swr'
import {
  ArrowLeft, Printer, Pencil, AlertCircle, Loader2, Building2, Calendar, FileBarChart, ClipboardList, ArrowUpRight,
  RefreshCw, Check,
} from 'lucide-react'
import api, { esErrorDeAcceso } from '../lib/api'
import { useAuth } from '../contexts/auth-context'
import { useVolver } from '../lib/navegacion'
import {
  TIPOS_REPORTE_LABEL, fmtPesos, refrescarPrecioSoja, actualizarPrecioSoja, mensajeError,
  type ReporteCalculado, type ResumenFila, type ResumenTotales,
  type DetalleFila, type DetalleTotales,
} from '../lib/reportes'

const fetcher = (url: string) => api.get(url).then((r) => r.data)

const decimalAPct = (v: number): string => String(Math.round(v * 10000) / 100)

export default function ReporteVer() {
  const params = useParams<{ id: string }>()
  const navigate = useNavigate()
  const volver = useVolver('/reportes')
  const { permisos } = useAuth()
  const canRead = permisos.includes('lectura:reporte')
  const canWrite = permisos.includes('escritura:reporte')

  const { data: reporte, error, isLoading, mutate } = useSWR<ReporteCalculado>(
    canRead && params.id ? `/reportes/${params.id}` : null,
    fetcher,
  )

  const [precioSojaEdit, setPrecioSojaEdit] = useState<string | null>(null)
  const [precioSojaBusy, setPrecioSojaBusy] = useState<'refresh' | 'save' | null>(null)
  const [precioSojaError, setPrecioSojaError] = useState<string | null>(null)

  // Draft derivado: el valor guardado manda hasta que el usuario edita (null = sin editar).
  const precioGuardadoStr = reporte?.tipo === 'resumen_campania' && reporte.precioSojaQq != null
    ? String(reporte.precioSojaQq)
    : ''
  const precioSojaDraft = precioSojaEdit ?? precioGuardadoStr
  const setPrecioSojaDraft = (v: string) => setPrecioSojaEdit(v)

  const handleRefrescarPrecio = async () => {
    if (!reporte || precioSojaBusy) return
    setPrecioSojaBusy('refresh')
    setPrecioSojaError(null)
    try {
      await refrescarPrecioSoja(reporte.id as number)
      setPrecioSojaEdit(null)
      await mutate()
    } catch (e) {
      setPrecioSojaError(mensajeError(e, 'No se pudo refrescar el precio de pizarra.'))
    } finally {
      setPrecioSojaBusy(null)
    }
  }

  const handleGuardarPrecio = async () => {
    if (!reporte || precioSojaBusy) return
    const v = Number(precioSojaDraft)
    if (!Number.isFinite(v) || v <= 0) {
      setPrecioSojaError('El precio debe ser mayor a 0.')
      return
    }
    setPrecioSojaBusy('save')
    setPrecioSojaError(null)
    try {
      await actualizarPrecioSoja(reporte.id as number, v)
      setPrecioSojaEdit(null)
      await mutate()
    } catch (e) {
      setPrecioSojaError(mensajeError(e, 'No se pudo guardar el precio.'))
    } finally {
      setPrecioSojaBusy(null)
    }
  }

  // Sin permiso sobre la empresa (403), inexistente (404) o sin sesión (401):
  // volver al listado.
  useEffect(() => {
    if (error && esErrorDeAcceso(error)) navigate('/reportes', { replace: true })
  }, [error, navigate])

  if (!canRead) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <AlertCircle className="size-10 text-destructive mb-4" strokeWidth={1.5} />
        <h2 className="text-xl font-semibold text-foreground">Acceso Denegado</h2>
        <p className="text-sm text-muted-foreground mt-1.5">No tienes permisos para ver esta sección.</p>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <Loader2 className="size-8 text-primary mb-3 animate-spin" strokeWidth={1.75} />
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cargando reporte...</p>
      </div>
    )
  }

  if (error || !reporte) {
    if (error && esErrorDeAcceso(error)) return null // redirigiendo al listado
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <AlertCircle className="size-10 text-destructive mb-4" strokeWidth={1.5} />
        <h2 className="text-xl font-semibold text-foreground">No encontrado</h2>
        <p className="text-sm text-muted-foreground mt-1.5">El reporte no existe o no tenés acceso.</p>
        <Link to="/reportes" className="text-sm font-medium text-primary hover:underline mt-4">
          Volver a reportes
        </Link>
      </div>
    )
  }

  const esResumen = reporte.tipo === 'resumen_campania'
  const titulo = esResumen
    ? `RESUMEN CAMPAÑA ${reporte.campania}`
    : `DETALLE ASESORAMIENTO ${reporte.tipoCosecha === 'fina' ? 'FINA' : 'GRUESA'} ${reporte.campania}`

  const editUrl = esResumen
    ? `/reportes/resumen?id=${reporte.id}`
    : `/reportes/detalle?id=${reporte.id}`

  return (
    <>
      <style>{'@page { margin: 0; }'}</style>
      <div className="max-w-5xl mx-auto space-y-6 pb-20 md:pb-0 print:px-6 print:py-4">
        <div className="print-hide flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={volver}
              className="p-2 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              aria-label="Volver"
            >
              <ArrowLeft className="size-4" strokeWidth={1.75} />
            </button>
            <h1 className="text-xl font-semibold text-foreground tracking-tight">
              {TIPOS_REPORTE_LABEL[reporte.tipo]}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent transition-opacity cursor-pointer"
            >
              <Printer className="size-3.5" strokeWidth={1.75} />
              Imprimir / PDF
            </button>
            {canWrite && (
              <Link
                to={editUrl}
                className="inline-flex h-9 items-center gap-2 px-4 py-2 border border-border bg-card text-foreground rounded-md text-sm font-medium hover:bg-accent transition-opacity"
              >
                <Pencil className="size-4" strokeWidth={1.75} />
                Editar
              </Link>
            )}
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-base font-semibold text-foreground tracking-tight">{titulo}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="size-3.5" strokeWidth={1.75} />
                {reporte.empresaNombre}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-3.5" strokeWidth={1.75} />
                Campaña {reporte.campania}
              </span>
              <span className="inline-flex items-center gap-1.5">
                {esResumen ? (
                  <FileBarChart className="size-3.5" strokeWidth={1.75} />
                ) : (
                  <ClipboardList className="size-3.5" strokeWidth={1.75} />
                )}
                {TIPOS_REPORTE_LABEL[reporte.tipo]}
                {!esResumen && reporte.tipoCosecha && (
                  <span className="text-primary font-medium">
                    · {reporte.tipoCosecha === 'fina' ? 'Fina' : 'Gruesa'}
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            {esResumen ? (
              <ResumenTabla
                reporte={reporte}
                canWrite={canWrite}
                precioDraft={precioSojaDraft}
                setPrecioDraft={setPrecioSojaDraft}
                onRefrescar={handleRefrescarPrecio}
                onGuardarPrecio={handleGuardarPrecio}
                precioBusy={precioSojaBusy}
                precioError={precioSojaError}
              />
            ) : (
              <DetalleTabla reporte={reporte} />
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function ResumenTabla({
  reporte,
  canWrite,
  precioDraft,
  setPrecioDraft,
  onRefrescar,
  onGuardarPrecio,
  precioBusy,
  precioError,
}: {
  reporte: ReporteCalculado
  canWrite: boolean
  precioDraft: string
  setPrecioDraft: (v: string) => void
  onRefrescar: () => void
  onGuardarPrecio: () => void
  precioBusy: 'refresh' | 'save' | null
  precioError: string | null
}) {
  const totales = reporte.totales as ResumenTotales
  const inputCls =
    'w-32 px-2 py-1 bg-background border border-border rounded-md text-sm text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary'
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-border bg-muted/20">
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Campo</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Lote</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Cultivo invierno</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Cultivo verano</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Margen bruto / ha</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Superficie (has)</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Margen bruto lote</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {reporte.filas.map((f, i) => {
          const r = f as ResumenFila
          return (
            <tr key={i}>
              <td className="px-4 py-3 text-foreground">{r.campoNombre || '—'}</td>
              <td className="px-4 py-3 font-medium text-foreground">{r.loteNombre}</td>
              <td className="px-4 py-3 text-foreground">
                <div className="flex items-center gap-1.5">
                  <span>{r.cultivoFinaNombre || '—'}</span>
                  {r.idProduccionFina != null ? (
                    <Link
                      to={`/campanias/${r.idProduccionFina}`}
                      className="p-1 rounded-md text-primary hover:bg-primary-soft transition-colors"
                      title="Ir a la producción"
                      aria-label={`Ir a la producción ${r.cultivoFinaNombre || ''}`}
                    >
                      <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
                    </Link>
                  ) : (
                    <span className="p-1 rounded-md text-muted-foreground/40" title="Sin producción">
                      <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
                    </span>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 text-foreground">
                <div className="flex items-center gap-1.5">
                  <span>{r.cultivoGruesaNombre || '—'}</span>
                  {r.idProduccionGruesa != null ? (
                    <Link
                      to={`/campanias/${r.idProduccionGruesa}`}
                      className="p-1 rounded-md text-primary hover:bg-primary-soft transition-colors"
                      title="Ir a la producción"
                      aria-label={`Ir a la producción ${r.cultivoGruesaNombre || ''}`}
                    >
                      <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
                    </Link>
                  ) : (
                    <span className="p-1 rounded-md text-muted-foreground/40" title="Sin producción">
                      <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
                    </span>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{fmtPesos(r.margenBrutoHa)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{r.superficie != null ? r.superficie : '—'}</td>
              <td className="px-4 py-3 text-right tabular-nums font-medium">{fmtPesos(r.margenBrutoLote)}</td>
            </tr>
          )
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-border bg-muted/30">
          <td colSpan={6} className="px-4 py-3 text-sm text-muted-foreground">Superficie total</td>
          <td className="px-4 py-3 text-right text-sm tabular-nums font-medium">{totales.superficieTotal}</td>
        </tr>
        <tr className="bg-muted/30">
          <td colSpan={6} className="px-4 py-2 text-sm text-muted-foreground">Margen bruto total</td>
          <td className="px-4 py-2 text-right text-sm tabular-nums font-medium">{fmtPesos(totales.margenBrutoTotal)}</td>
        </tr>
        <tr className="bg-muted/30">
          <td colSpan={6} className="px-4 py-2 text-sm text-muted-foreground">Margen bruto medio / ha</td>
          <td className="px-4 py-2 text-right text-sm tabular-nums font-medium">{fmtPesos(totales.margenBrutoMedioHa)}</td>
        </tr>
        <tr className="bg-muted/30">
          <td colSpan={6} className="px-4 py-2 text-sm text-muted-foreground">
            EQ Soja
            {precioError && (
              <span className="ml-2 text-[11px] text-destructive">{precioError}</span>
            )}
          </td>
          <td className="px-4 py-2 text-right text-sm tabular-nums font-medium">{totales.eqSoja != null ? totales.eqSoja : '—'}</td>
        </tr>
        <tr className="bg-muted/30 print-hide">
          <td colSpan={6} className="px-4 py-2 text-sm text-muted-foreground">
            Precio Soja ($/qq)
            {totales.pizarraSojaQq != null && (
              <span className="ml-2 text-[11px] text-muted-foreground">
                Pizarra · {fmtPesos(totales.pizarraSojaQq)}/qq
              </span>
            )}
            {canWrite && (
              <span className="ml-2 inline-flex items-center gap-1.5 align-middle">
                <button
                  type="button"
                  onClick={onRefrescar}
                  disabled={precioBusy != null || totales.pizarraSojaQq == null}
                  title={
                    totales.pizarraSojaQq == null
                      ? 'Sin precio de pizarra vigente'
                      : `Restablecer valor de pizarra (${fmtPesos(totales.pizarraSojaQq)}/qq)`
                  }
                  aria-label="Restablecer valor de pizarra"
                  className="p-1 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {precioBusy === 'refresh' ? (
                    <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <RefreshCw className="size-4" strokeWidth={1.75} />
                  )}
                </button>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={precioDraft}
                  onChange={(e) => setPrecioDraft(e.target.value)}
                  placeholder="—"
                  aria-label="Precio Soja ($/qq)"
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={onGuardarPrecio}
                  disabled={precioBusy != null}
                  title="Guardar precio"
                  aria-label="Guardar precio"
                  className="p-1 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {precioBusy === 'save' ? (
                    <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Check className="size-4" strokeWidth={1.75} />
                  )}
                </button>
              </span>
            )}
          </td>
          <td className="px-4 py-2 text-right text-sm tabular-nums font-medium">
            {fmtPesos(reporte.precioSojaQq)}
          </td>
        </tr>
      </tfoot>
    </table>
  )
}

function DetalleTabla({ reporte }: { reporte: ReporteCalculado }) {
  const totales = reporte.totales as DetalleTotales
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-border bg-muted/20">
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Campo</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Lote</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Cultivo</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Producción (QQ)</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Precio ($/QQ)</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">% Asesoramiento</th>
          <th className="px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Total asesoramiento</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {reporte.filas.map((f, i) => {
          const r = f as DetalleFila
          return (
            <tr key={i}>
              <td className="px-4 py-3 text-foreground">{r.campoNombre || '—'}</td>
              <td className="px-4 py-3 font-medium text-foreground">{r.loteNombre}</td>
              <td className="px-4 py-3 text-foreground">
                <div className="flex items-center gap-1.5">
                  <span>{r.cultivoNombre}</span>
                  {r.idProduccion != null ? (
                    <Link
                      to={`/campanias/${r.idProduccion}`}
                      className="p-1 rounded-md text-primary hover:bg-primary-soft transition-colors"
                      title="Ir a la producción"
                      aria-label={`Ir a la producción ${r.cultivoNombre}`}
                    >
                      <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
                    </Link>
                  ) : (
                    <span className="p-1 rounded-md text-muted-foreground/40" title="Sin producción">
                      <ArrowUpRight className="size-3.5" strokeWidth={1.75} />
                    </span>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 text-right tabular-nums">{r.produccionQq != null ? r.produccionQq : '—'}</td>
              <td className="px-4 py-3 text-right tabular-nums">{fmtPesos(r.precioQq)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{decimalAPct(r.porcentajeAsesoramiento)}%</td>
              <td className="px-4 py-3 text-right tabular-nums font-medium">{fmtPesos(r.totalAsesoramiento)}</td>
            </tr>
          )
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-border bg-muted/30">
          <td colSpan={6} className="px-4 py-3 text-sm text-muted-foreground">Total s/ IVA</td>
          <td className="px-4 py-3 text-right text-sm tabular-nums font-medium">{fmtPesos(totales.totalSinIva)}</td>
        </tr>
        {totales.aplicaIva && (
          <>
            <tr className="bg-muted/30">
              <td colSpan={6} className="px-4 py-2 text-sm text-muted-foreground">IVA (21%)</td>
              <td className="px-4 py-2 text-right text-sm tabular-nums font-medium">{fmtPesos(totales.iva)}</td>
            </tr>
            <tr className="bg-muted/30">
              <td colSpan={6} className="px-4 py-2 text-sm font-medium text-foreground">Total c/ IVA</td>
              <td className="px-4 py-2 text-right text-sm tabular-nums font-bold">{fmtPesos(totales.totalConIva)}</td>
            </tr>
          </>
        )}
      </tfoot>
    </table>
  )
}
