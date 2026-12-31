import { useState, useMemo } from 'react'
import useSWR from 'swr'
import {
  Plus, Search, Pencil, ShieldCheck, Activity,
  AlertCircle, Globe, X, Shield, ToggleLeft, ToggleRight, Loader2,
} from 'lucide-react'
import api, { fetcher } from '../lib/api'
import { useAuth } from '../contexts/auth-context'

interface Termino {
  id: number
  nombre: string
  categoria: 'maleza' | 'peste'
  descripcion: string | null
  idEmpresa: number | null
  uidPropietario: string | null
  activo: boolean
}

type CategoriaFiltro = 'todas' | 'maleza' | 'peste'

export default function MalezasPestes() {
  const [searchTerm, setSearchTerm] = useState('')
  const [categoriaFiltro, setCategoriaFiltro] = useState<CategoriaFiltro>('todas')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<Termino | null>(null)
  const [formData, setFormData] = useState({
    nombre: '',
    categoria: 'maleza' as 'maleza' | 'peste',
    descripcion: '',
  })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [updatingIds, setUpdatingIds] = useState<Set<number>>(new Set())

  const { permisos, isSysAdmin, isAsesorAdmin, isProductor } = useAuth()
  const puedeGestionar = isSysAdmin || isAsesorAdmin
  const canWrite = permisos.includes('escritura:maleza-peste') && puedeGestionar
  const canRead = permisos.includes('lectura:maleza-peste') && !isProductor

  const { data: terminos = [], isLoading, mutate } = useSWR<Termino[]>(
    canRead ? '/malezas-pestes' : null,
    fetcher,
    { revalidateOnFocus: false },
  )

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return terminos
      .filter((t) => categoriaFiltro === 'todas' || t.categoria === categoriaFiltro)
      .filter(
        (t) =>
          !q ||
          t.nombre.toLowerCase().includes(q) ||
          (t.descripcion || '').toLowerCase().includes(q),
      )
      .toSorted((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1
        if (a.categoria !== b.categoria) return a.categoria === 'maleza' ? -1 : 1
        return a.nombre.localeCompare(b.nombre, 'es')
      })
  }, [terminos, searchTerm, categoriaFiltro])

  const handleOpenModal = (t: Termino | null = null) => {
    setFormError(null)
    if (t) {
      setEditing(t)
      setFormData({
        nombre: t.nombre,
        categoria: t.categoria,
        descripcion: t.descripcion || '',
      })
    } else {
      setEditing(null)
      setFormData({
        nombre: '',
        categoria: categoriaFiltro === 'peste' ? 'peste' : 'maleza',
        descripcion: '',
      })
    }
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const payload = {
        nombre: formData.nombre.trim(),
        categoria: formData.categoria,
        descripcion: formData.descripcion.trim() || undefined,
      }
      if (editing) {
        await api.patch(`/malezas-pestes/${editing.id}`, payload)
      } else {
        await api.post('/malezas-pestes', payload)
      }
      setIsModalOpen(false)
      mutate()
    } catch (err) {
      const e = err as { response?: { data?: { message?: string | string[] } }; message?: string }
      const msg = e?.response?.data?.message
      setFormError(
        Array.isArray(msg) ? msg.join(', ') : typeof msg === 'string' ? msg : (e?.message || 'No se pudo guardar el término'),
      )
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActivo = async (t: Termino) => {
    setUpdatingIds((prev) => new Set(prev).add(t.id))
    try {
      await api.patch(`/malezas-pestes/${t.id}`, { activo: !t.activo })
      await mutate()
    } catch (err) {
      console.error('Error al cambiar estado del término', err)
    } finally {
      setUpdatingIds((prev) => {
        const next = new Set(prev)
        next.delete(t.id)
        return next
      })
    }
  }

  const badgeCategoria = (c: 'maleza' | 'peste') =>
    c === 'maleza' ? (
      <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 text-[10px] font-semibold uppercase tracking-wider rounded">
        Maleza
      </span>
    ) : (
      <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 text-[10px] font-semibold uppercase tracking-wider rounded">
        Peste
      </span>
    )

  if (!canRead) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <AlertCircle className="size-10 text-destructive mb-4" strokeWidth={1.5} />
        <h2 className="text-xl font-semibold text-foreground">Acceso Denegado</h2>
        <p className="text-sm text-muted-foreground mt-1.5">No tienes permisos para ver esta sección.</p>
      </div>
    )
  }

  const inputCls =
    'w-full px-3 py-2 bg-background border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary transition-colors disabled:opacity-60'
  const labelCls = 'text-xs font-medium text-foreground'

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold text-foreground tracking-tight">Malezas y Pestes</h1>
            {puedeGestionar && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary-soft text-primary text-[10px] font-semibold uppercase tracking-wider rounded">
                <Shield className="size-3" strokeWidth={2} />
                Admin
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Catálogo global de malezas y pestes para diagnósticos y prescripciones
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => handleOpenModal()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium shadow-sm hover:opacity-90 transition-opacity w-full sm:w-auto justify-center cursor-pointer"
          >
            <Plus className="size-4" strokeWidth={2} />
            <span>Nuevo término</span>
          </button>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Categoría</span>
          <div className="flex items-center rounded-md border border-border overflow-hidden">
            {(
              [
                ['todas', 'Todas'],
                ['maleza', 'Malezas'],
                ['peste', 'Pestes'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoriaFiltro(key)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  categoriaFiltro === key
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-accent text-foreground hover:bg-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="relative group">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" strokeWidth={1.75} />
          <input
            type="text"
            placeholder="Buscar por nombre o descripción..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary transition-colors"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card rounded-lg border border-border border-dashed">
          <Activity className="size-8 text-primary mb-3 animate-pulse" strokeWidth={1.75} />
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cargando términos...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card border border-border border-dashed rounded-lg p-10 text-center text-sm text-muted-foreground">
          Sin términos para los filtros elegidos.
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Nombre</th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Categoría</th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Descripción</th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Alcance</th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Estado</th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((t) => (
                  <tr key={t.id} className={`hover:bg-muted/40 transition-colors ${!t.activo ? 'opacity-60' : ''}`}>
                    <td className="px-4 py-3 font-medium text-foreground">{t.nombre}</td>
                    <td className="px-4 py-3">{badgeCategoria(t.categoria)}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-72">
                      <span className="line-clamp-2 leading-tight" title={t.descripcion || undefined}>
                        {t.descripcion || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Globe className="size-3.5 text-info" strokeWidth={2} /> Global
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded ${
                          t.activo
                            ? 'bg-success-soft text-success'
                            : 'bg-destructive-soft text-destructive'
                        }`}
                      >
                        {t.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {canWrite ? (
                          <>
                            <button
                              onClick={() => handleOpenModal(t)}
                              className="p-1.5 rounded-md text-primary hover:bg-primary-soft transition-colors cursor-pointer"
                              aria-label="Editar"
                            >
                              <Pencil className="size-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              onClick={() => handleToggleActivo(t)}
                              className={`p-1.5 rounded-md cursor-pointer transition-colors disabled:opacity-50 ${
                                t.activo
                                  ? 'text-success hover:bg-success-soft'
                                  : 'text-muted-foreground hover:bg-muted'
                              }`}
                              title={t.activo ? 'Desactivar' : 'Activar'}
                              disabled={updatingIds.has(t.id)}
                              aria-label={t.activo ? 'Desactivar' : 'Activar'}
                            >
                              {updatingIds.has(t.id) ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : t.activo ? (
                                <ToggleRight className="size-4" strokeWidth={1.75} />
                              ) : (
                                <ToggleLeft className="size-4" strokeWidth={1.75} />
                              )}
                            </button>
                          </>
                        ) : (
                          <ShieldCheck className="size-4 text-muted-foreground" strokeWidth={1.75} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} aria-hidden />
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-card border border-border rounded-lg shadow-xl"
          >
            <div className="sticky top-0 z-10 px-5 py-4 border-b border-border bg-card flex justify-between items-center">
              <h2 className="text-base font-semibold text-foreground">
                {editing ? 'Editar término' : 'Nuevo término'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-md text-muted-foreground hover:bg-accent cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="size-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="mp-nombre" className={labelCls}>Nombre común</label>
                <input
                  id="mp-nombre"
                  type="text"
                  value={formData.nombre}
                  onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                  placeholder="Ej: Yuyo colorado"
                  maxLength={200}
                  required
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="mp-categoria" className={labelCls}>Categoría</label>
                <select
                  id="mp-categoria"
                  value={formData.categoria}
                  onChange={(e) =>
                    setFormData({ ...formData, categoria: e.target.value as 'maleza' | 'peste' })
                  }
                  className={inputCls + ' cursor-pointer'}
                >
                  <option value="maleza">Maleza</option>
                  <option value="peste">Peste</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="mp-descripcion" className={labelCls}>
                  Descripción <span className="text-muted-foreground font-normal">(nombre científico / notas)</span>
                </label>
                <textarea
                  id="mp-descripcion"
                  value={formData.descripcion}
                  onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                  rows={3}
                  maxLength={1000}
                  className={inputCls + ' resize-y'}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Catálogo global: visible para todos los asesores.
              </p>
              {formError && (
                <p className="text-sm text-destructive bg-destructive-soft border border-destructive/30 rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={saving}
                  className="flex-1 cursor-pointer px-4 py-2 border border-border rounded-md text-sm font-medium text-foreground hover:bg-accent transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !formData.nombre.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-2 cursor-pointer px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium shadow-sm hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {saving && <Loader2 className="size-4 animate-spin" />}
                  {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear término'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
