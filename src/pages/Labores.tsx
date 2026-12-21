import { useState, useMemo, useEffect } from 'react'
import useSWR from 'swr'
import {
  Plus, Search, Pencil, Activity, Pickaxe,
  Lock, AlertCircle, Globe, X, Shield, ToggleLeft, ToggleRight, Loader2, Package
} from 'lucide-react'
import api, { fetcher } from '../lib/api'
import { useAuth } from '../contexts/auth-context'
import { useCotizacionDolar, fmtPrecio, type Moneda } from '../lib/moneda'
import { setMonedaGlobal } from '../lib/monedaStore'
import MonedaToggle from '../components/MonedaToggle'
import SelectAutocomplete from '../components/SelectAutocomplete'
import { tieneRolAsesor } from '../constantes'

interface Labor {
  id: number
  nombre: string
  descripcion: string | null
  idEmpresa: number | null
  /** UID del asesor dueño (alcance "todos sus productores"). */
  uidPropietario: string | null
  precioUnitario?: number | null
  activo: boolean
  createdAt?: string
  updatedAt?: string
}

type AlcanceForm = 'empresa' | 'asesor' | 'global'

export default function Labores() {
  const [searchTerm, setSearchTerm] = useState('')

  const [moneda, setMoneda] = useState<Moneda>('pesos')
  const { compra } = useCotizacionDolar()
  const dolar = compra
  useEffect(() => { setMonedaGlobal(moneda, 'compra', 'pesos') }, [moneda])

  // Alcance unificado para todos los roles: todas | global | por empresa | de asesor
  const [scope, setScope] = useState<'todas' | 'global' | 'empresa' | 'asesor'>('todas')
  const [scopeEmpresaId, setScopeEmpresaId] = useState<number | null>(null)
  const [scopeAsesorUid, setScopeAsesorUid] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingLabor, setEditingLabor] = useState<Labor | null>(null)
  const [formData, setFormData] = useState({
    nombre: '',
    descripcion: '',
    idEmpresa: null as number | null,
    alcance: 'empresa' as AlcanceForm,
    uidAsesor: '',
  })
  const [precioUnitario, setPrecioUnitario] = useState('')

  const [updatingIds, setUpdatingIds] = useState<Set<number>>(new Set())
  const [saving, setSaving] = useState(false)

  const { permisos, isSysAdmin, isAsesor, isProductor, empresas, currentEmpresaId, user } = useAuth()
  const isAdmin = isSysAdmin
  const userEmpresas = (user?.idEmpresas || [])
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0)
  // Empresas visibles en el alcance "Por empresa": admins ven todas, el resto solo sus asociadas
  const scopeEmpresas = isAdmin ? empresas : empresas.filter((e) => userEmpresas.includes(e.id))
  const canWrite = permisos.includes('escritura:labor')
  const canRead = permisos.includes('lectura:labor') && !isProductor

  const laboresFetcher = async ([url, empresaId, scopeSel, asesorUid]: [string, number | boolean, string, string]) => {
    const params: Record<string, unknown> = {}
    if (scopeSel === 'global') {
      params.scope = 'global'
    } else if (scopeSel === 'empresa' && empresaId) {
      params.scope = 'empresa'
      params.currentEmpresaId = Number(empresaId)
    } else if (scopeSel === 'asesor') {
      params.scope = 'asesor'
      if (asesorUid) params.uidAsesor = asesorUid
    }

    const res = await api.get(url, { params })
    return res.data
  }

  const swrLaboresKey: [string, number | boolean, string, string] | null = canRead
    ? ['labores', scope === 'empresa' ? (scopeEmpresaId || 0) : false, scope, scope === 'asesor' ? scopeAsesorUid : '']
    : null

  const { data: labores = [], isLoading, mutate } = useSWR<Labor[]>(
    swrLaboresKey,
    laboresFetcher,
    {
      revalidateOnFocus: false,
      revalidateOnMount: true,
      dedupingInterval: 0,
    }
  )

  const filteredLabores = useMemo(() => {
    return labores
      ?.filter(l =>
        l.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (l.descripcion?.toLowerCase() || '').includes(searchTerm.toLowerCase())
      )
      ?.toSorted((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1
        if (a.idEmpresa !== b.idEmpresa) {
          if (a.idEmpresa === null) return -1
          if (b.idEmpresa === null) return 1
          return a.idEmpresa - b.idEmpresa
        }
        return a.nombre.localeCompare(b.nombre)
      })
  }, [labores, searchTerm])

  const handleOpenModal = (labor: Labor | null = null) => {
    if (labor) {
      setEditingLabor(labor)
      setFormData({
        nombre: labor.nombre,
        descripcion: labor.descripcion || '',
        idEmpresa: labor.idEmpresa,
        alcance: labor.uidPropietario != null ? 'asesor' : labor.idEmpresa != null ? 'empresa' : 'global',
        uidAsesor: labor.uidPropietario || '',
      })
      setPrecioUnitario(labor.precioUnitario != null ? String(labor.precioUnitario) : '')
    } else {
      setEditingLabor(null)
      setFormData({
        nombre: '',
        descripcion: '',
        idEmpresa: isAdmin ? null : (currentEmpresaId || userEmpresas[0] || null),
        alcance: isAdmin ? 'global' : 'asesor',
        uidAsesor: '',
      })
      setPrecioUnitario('')
    }
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    const payload = {
      ...formData,
      idEmpresa: formData.alcance === 'empresa' ? formData.idEmpresa : null,
      uidAsesor: formData.alcance === 'asesor' && formData.uidAsesor !== '' ? formData.uidAsesor : undefined,
      precioUnitario: precioUnitario.trim() === '' ? null : parseFloat(precioUnitario)
    }
    try {
      if (editingLabor) {
        await api.patch(`/labores/${editingLabor.id}`, payload)
      } else {
        await api.post('/labores', payload)
      }
      setIsModalOpen(false)
      mutate()
    } catch (err) {
      console.error('Error al guardar labor', err)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActivo = async (labor: Labor) => {
    setUpdatingIds(prev => new Set(prev).add(labor.id))
    try {
      await api.patch(`/labores/${labor.id}`, { activo: !labor.activo })
      await mutate()
    } catch (err) {
      console.error('Error al cambiar estado de la labor', err)
    } finally {
      setUpdatingIds(prev => {
        const next = new Set(prev)
        next.delete(labor.id)
        return next
      })
    }
  }

  const isEditable = (labor: Labor) => {
    if (!canWrite) return false
    if (isAdmin) return true
    if (labor.uidPropietario != null) return labor.uidPropietario === user?.id
    return labor.idEmpresa !== null
  }

  // Asesores para alcance "De asesor" y badges (sólo sys-admin).
  const { data: candidatos = [] } = useSWR<{ uid: string; nombreUsuario: string; roles: string[] }[]>(
    isSysAdmin ? '/usuarios/candidatos' : null,
    fetcher,
    { revalidateOnFocus: false },
  )
  const asesoresOpciones = useMemo(
    () =>
      candidatos
        .filter((c) => tieneRolAsesor(c.roles))
        .map((c) => ({ value: c.uid, label: c.nombreUsuario }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es')),
    [candidatos],
  )
  const nombreAsesor = (uid: string | null): string =>
    asesoresOpciones.find((o) => o.value === uid)?.label || 'De asesor'

  if (!canRead) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <AlertCircle className="size-10 text-destructive mb-4" strokeWidth={1.5} />
        <h2 className="text-xl font-semibold text-foreground">Acceso Denegado</h2>
        <p className="text-sm text-muted-foreground mt-1.5">No tienes permisos para ver esta sección.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold text-foreground tracking-tight">Labores</h1>
            {isAdmin && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary-soft text-primary text-[10px] font-semibold uppercase tracking-wider rounded">
                <Shield className="size-3" strokeWidth={2} />
                Admin
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">Catálogo maestro de actividades agrícolas</p>
        </div>

        <div className="flex items-center gap-2">
          <MonedaToggle value={moneda} onChange={setMoneda} />
          {canWrite && (
            <button
              onClick={() => handleOpenModal()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium shadow-sm hover:opacity-90 transition-opacity w-full sm:w-auto justify-center cursor-pointer"
            >
              <Plus className="size-4" strokeWidth={2} />
              <span>Nueva Labor</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Alcance</span>
          <div className="flex items-center rounded-md border border-border overflow-hidden">
            {([
              ['todas', 'Todas'],
              ['global', 'Global'],
              ['asesor', 'De asesor'],
              ['empresa', 'Por productor'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScope(key)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${scope === key
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-accent text-foreground hover:bg-muted'
                  }`}
              >
                {label}
              </button>
            ))}
          </div>
          {scope === 'empresa' && scopeEmpresas.length > 0 && (
            <SelectAutocomplete
              value={scopeEmpresaId ?? ''}
              onChange={(v) => setScopeEmpresaId(v === '' ? null : Number(v))}
              options={scopeEmpresas.map((e) => ({ value: e.id, label: e.nombre }))}
              placeholder="Seleccionar productor"
            />
          )}
          {scope === 'empresa' && !scopeEmpresaId && (
            <span className="text-xs text-muted-foreground">Elegí un productor para ver solo sus labores.</span>
          )}
          {scope === 'asesor' && isSysAdmin && (
            <SelectAutocomplete
              value={scopeAsesorUid}
              onChange={(v) => setScopeAsesorUid(String(v))}
              options={[
                { value: '', label: 'Todos los asesores' },
                ...asesoresOpciones.map((o) => ({ value: String(o.value), label: o.label })),
              ]}
              placeholder="Filtrar por asesor"
            />
          )}
        </div>
      </div>

      {/* Search */}
      <div className="bg-card/60 border border-border rounded-lg p-3">
        <div className="relative group">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={1.75} />
          <input
            type="text"
            placeholder="Buscar labores por nombre o descripción..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary transition-colors"
          />
        </div>
      </div>

      {/* Content Section */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card rounded-lg border border-border border-dashed">
          <Activity className="size-8 text-primary mb-3 animate-pulse" strokeWidth={1.75} />
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cargando labores...</p>
        </div>
      ) : (
        <>
          {/* Mobile View: Cards */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {filteredLabores?.map((labor) => {
              const editable = isEditable(labor)
              return (
                <div
                  key={labor.id}
                  className={`bg-card border border-border rounded-lg p-4 space-y-3 transition-opacity ${!labor.activo ? 'opacity-60' : ''
                    }`}
                >
                  <div className="flex justify-between items-start gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-semibold text-foreground leading-tight">{labor.nombre}</h3>
                        {labor.uidPropietario == null && labor.idEmpresa === null && (
                          <span title="Labor global">
                            <Globe className="size-3.5 text-info" strokeWidth={2} />
                          </span>
                        )}
                        {labor.uidPropietario != null && (
                          <span
                            className="px-1.5 py-0.5 bg-primary-soft text-primary text-[10px] font-semibold uppercase tracking-wider rounded"
                            title={labor.uidPropietario === user?.id ? 'Visible en todos tus productores' : 'Labor de otro asesor'}
                          >
                            {labor.uidPropietario === user?.id ? 'Mis productores' : 'De asesor'}
                          </span>
                        )}
                        {!labor.activo && (
                          <span className="px-1.5 py-0.5 bg-destructive-soft text-destructive text-[10px] font-semibold uppercase tracking-wider rounded">
                            Inactivo
                          </span>
                        )}
                      </div>
                      {labor.descripcion && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{labor.descripcion}</p>
                      )}
                      {labor.precioUnitario != null && (
                        <p className="text-sm font-medium text-success mt-0.5">
                          {fmtPrecio(labor.precioUnitario, moneda, dolar)}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {editable ? (
                        <>
                          <button
                            onClick={() => handleOpenModal(labor)}
                            className="p-1.5 rounded-md text-primary hover:bg-primary-soft transition-colors cursor-pointer"
                            disabled={updatingIds.has(labor.id)}
                            aria-label="Editar"
                          >
                            <Pencil className="size-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            onClick={() => handleToggleActivo(labor)}
                            className={`p-1.5 rounded-md cursor-pointer transition-colors disabled:opacity-50 ${labor.activo
                              ? 'text-success hover:bg-success-soft'
                              : 'text-muted-foreground hover:bg-muted'
                              }`}
                            title={labor.activo ? 'Desactivar' : 'Activar'}
                            disabled={updatingIds.has(labor.id)}
                            aria-label={labor.activo ? 'Desactivar' : 'Activar'}
                          >
                            {updatingIds.has(labor.id) ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : labor.activo ? (
                              <ToggleRight className="size-4" strokeWidth={1.75} />
                            ) : (
                              <ToggleLeft className="size-4" strokeWidth={1.75} />
                            )}
                          </button>
                        </>
                      ) : (
                        <span
                          className="p-1.5 rounded-md bg-muted text-muted-foreground"
                          title="Esta labor es global y no puede ser editada"
                        >
                          <Lock className="size-3.5" strokeWidth={1.75} />
                        </span>
                      )}
                    </div>
                  </div>

                  {(isAdmin || isAsesor) && labor.idEmpresa !== null && (
                    <div className="pt-2 border-t border-border text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <Package className="size-3" strokeWidth={1.75} />
                      <span>Productor: {empresas.find((e) => e.id === labor.idEmpresa)?.nombre || `ID: ${labor.idEmpresa}`}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Desktop/Tablet View: Table */}
          <div className="hidden sm:block bg-card border border-border rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground w-1/4">
                      Nombre
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Descripción
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground w-1/6">
                      Precio / ha
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground w-1/6">
                      Alcance
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground w-1/6">
                      Estado
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredLabores?.map((labor) => {
                    const editable = isEditable(labor)
                    return (
                      <tr
                        key={labor.id}
                        className={`transition-colors ${labor.activo ? 'hover:bg-muted/40' : 'bg-muted/20 opacity-60'}`}
                      >
                        <td className="px-4 py-3">
                          <span className={`font-medium ${labor.activo ? 'text-foreground' : 'text-muted-foreground'}`}>
                            {labor.nombre}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm text-muted-foreground line-clamp-1">{labor.descripcion || '—'}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm text-muted-foreground">
                            {labor.precioUnitario != null ? fmtPrecio(labor.precioUnitario, moneda, dolar) : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {labor.uidPropietario != null ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary-soft text-primary text-[10px] font-semibold uppercase tracking-wider rounded">
                              {labor.uidPropietario === user?.id
                                ? 'Todos mis productores'
                                : isSysAdmin
                                  ? nombreAsesor(labor.uidPropietario)
                                  : 'De asesor'}
                            </span>
                          ) : labor.idEmpresa === null ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-info-soft text-info text-[10px] font-semibold uppercase tracking-wider rounded">
                              <Globe className="size-3" strokeWidth={2} />
                              Global
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-warning-soft text-warning-foreground text-[10px] font-semibold uppercase tracking-wider rounded">
                              <Package className="size-3" strokeWidth={2} />
                              {isAdmin || isAsesor
                                ? `${empresas.find((e) => e.id === labor.idEmpresa)?.nombre || 'Productor'} · ${labor.idEmpresa}`
                                : 'Yo como Productor'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded ${labor.activo
                              ? 'bg-success-soft text-success'
                              : 'bg-destructive-soft text-destructive'
                              }`}
                          >
                            {labor.activo ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex justify-end gap-1">
                            {editable ? (
                              <>
                                <button
                                  onClick={() => handleOpenModal(labor)}
                                  className="p-1.5 rounded-md text-primary hover:bg-primary-soft transition-colors cursor-pointer"
                                  title="Editar"
                                  aria-label="Editar"
                                >
                                  <Pencil className="size-3.5" strokeWidth={1.75} />
                                </button>
                                <button
                                  onClick={() => handleToggleActivo(labor)}
                                  className={`p-1.5 rounded-md cursor-pointer transition-colors disabled:opacity-50 ${labor.activo
                                    ? 'text-success hover:bg-success-soft'
                                    : 'text-muted-foreground hover:bg-muted'
                                    }`}
                                  title={labor.activo ? 'Desactivar' : 'Activar'}
                                  disabled={updatingIds.has(labor.id)}
                                  aria-label={labor.activo ? 'Desactivar' : 'Activar'}
                                >
                                  {updatingIds.has(labor.id) ? (
                                    <Loader2 className="size-4 animate-spin" />
                                  ) : labor.activo ? (
                                    <ToggleRight className="size-4" strokeWidth={1.75} />
                                  ) : (
                                    <ToggleLeft className="size-4" strokeWidth={1.75} />
                                  )}
                                </button>
                              </>
                            ) : (
                              <span
                                className="p-1.5 rounded-md bg-muted text-muted-foreground inline-flex"
                                title="Esta labor es global y no puede ser editada"
                              >
                                <Lock className="size-3.5" strokeWidth={1.75} />
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {filteredLabores?.length === 0 && (
              <div className="p-12 text-center">
                <Pickaxe className="size-10 text-muted-foreground/40 mx-auto mb-3" strokeWidth={1.5} />
                <p className="text-sm text-muted-foreground">No se encontraron labores.</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal for Create/Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-foreground/40 backdrop-blur-sm transition-opacity"
            onClick={() => setIsModalOpen(false)}
            aria-hidden
          />

          <div className="relative w-full max-w-lg bg-card border border-border rounded-lg shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex justify-between items-center">
              <h2 className="text-base font-semibold text-foreground">
                {editingLabor ? 'Editar Labor' : 'Nueva Labor'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="size-4" strokeWidth={1.75} />
              </button>
            </div>

            <form className="p-5 space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-1.5">
                <label htmlFor="labor-nombre" className="text-xs font-medium text-foreground">
                  Nombre
                </label>
                <input
                  id="labor-nombre"
                  type="text"
                  value={formData.nombre}
                  onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                  placeholder="Ej: Siembra Directa"
                  required
                  className="w-full px-3 py-2 bg-background border border-input border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="labor-descripcion" className="text-xs font-medium text-foreground">
                  Descripción
                </label>
                <textarea
                  id="labor-descripcion"
                  value={formData.descripcion}
                  onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                  placeholder="Detalles adicionales de la labor..."
                  rows={3}
                  className="w-full px-3 py-2 bg-background border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary transition-colors resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="labor-precio" className="text-xs font-medium text-foreground">
                  Precio / ha (referencia - en pesos $)
                </label>
                <input
                  id="labor-precio"
                  type="number"
                  min="0"
                  step="0.01"
                  value={precioUnitario}
                  onChange={(e) => setPrecioUnitario(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 bg-background border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="labor-alcance" className="text-xs font-medium text-foreground">
                  Alcance
                </label>
                <SelectAutocomplete
                  value={formData.alcance}
                  onChange={(v) => {
                    const alcance = String(v) as AlcanceForm
                    setFormData((prev) => ({
                      ...prev,
                      alcance,
                      idEmpresa:
                        alcance === 'empresa' && prev.idEmpresa == null
                          ? (currentEmpresaId || userEmpresas[0] || null)
                          : prev.idEmpresa,
                      uidAsesor:
                        alcance === 'asesor' && isAdmin && prev.uidAsesor === '' && asesoresOpciones.length > 0
                          ? String(asesoresOpciones[0].value)
                          : prev.uidAsesor,
                    }))
                  }}
                  options={
                    isAdmin
                      ? [
                        { value: 'empresa', label: 'De productor' },
                        { value: 'asesor', label: 'De asesor (todos sus productores)' },
                        { value: 'global', label: 'Global (todos)' },
                      ]
                      : [
                        { value: 'empresa', label: 'Solo esta empresa' },
                        { value: 'asesor', label: 'Todos mis productores' },
                      ]
                  }
                />
              </div>

              {formData.alcance === 'empresa' && (
                <div className="space-y-1.5">
                  <label htmlFor="labor-empresa" className="text-xs font-medium text-foreground">
                    Productor
                  </label>
                  <SelectAutocomplete
                    value={formData.idEmpresa === null ? '' : String(formData.idEmpresa)}
                    onChange={(v) => setFormData({ ...formData, idEmpresa: v === '' ? null : Number(v) })}
                    options={[
                      ...(isAdmin
                        ? []
                        : [{ value: '', label: 'Seleccionar productor' }]),
                      ...(formData.idEmpresa != null &&
                      !empresas?.some((e) => e.id === formData.idEmpresa && (isAdmin || userEmpresas.includes(e.id)))
                        ? [{ value: String(formData.idEmpresa), label: `Productor ${formData.idEmpresa}` }]
                        : []),
                      ...(empresas?.filter((e) => isAdmin || userEmpresas.includes(e.id)) ?? []).map((e) => ({ value: String(e.id), label: e.nombre })),
                    ]}
                  />
                </div>
              )}

              {formData.alcance === 'asesor' && isAdmin && (
                <div className="space-y-1.5">
                  <label htmlFor="labor-asesor" className="text-xs font-medium text-foreground">
                    Asesor
                  </label>
                  <SelectAutocomplete
                    value={formData.uidAsesor}
                    onChange={(v) => setFormData({ ...formData, uidAsesor: String(v) })}
                    options={[
                      { value: '', label: 'Seleccionar asesor...' },
                      ...(formData.uidAsesor !== '' && !asesoresOpciones.some((o) => o.value === formData.uidAsesor)
                        ? [{ value: formData.uidAsesor, label: 'Asesor asignado' }]
                        : []),
                      ...asesoresOpciones.map((o) => ({ value: String(o.value), label: o.label })),
                    ]}
                  />
                </div>
              )}
              {formData.alcance === 'global' && (
                <p className="text-[11px] text-muted-foreground">
                  Solo como sys-admin puedes crear labores globales.
                </p>
              )}

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2 border border-border rounded-md text-sm font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium shadow-sm hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      {editingLabor ? 'Guardando…' : 'Creando…'}
                    </>
                  ) : (
                    editingLabor ? 'Guardar cambios' : 'Crear Labor'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
