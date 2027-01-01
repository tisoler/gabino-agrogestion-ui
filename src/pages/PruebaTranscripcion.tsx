import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Trash2, Play, Loader2, AlertCircle } from 'lucide-react'
import api from '../lib/api'
import { useAuth } from '../contexts/auth-context'

interface Identificacion {
  resuelto: boolean
  idLote: number | null
  lote: string | null
  productor: string | null
  campo: string | null
  puntaje: number
  candidatos?: { idLote: number; puntaje: number; exacto: boolean }[]
}

interface Motor {
  texto: string | null
  ms: number | null
  error: string | null
  identificacion?: Identificacion | null
}

interface Borrador {
  id: number
  fecha: string
  hora: string
  diagnostico: string
  observaciones: string | null
  audioUrl: string
  idEmpresa: number | null
  lote: string | null
  periodo: string | null
  cultivo: string | null
}

interface Toma {
  id: number
  url: string
  wav: Blob
  esperado: string
  estado: 'lista' | 'procesando' | 'ok' | 'errorHttp'
  whisper: Motor | null
  tinyasr: Motor | null
  parakeet: Motor | null
  errorHttp: string | null
}

const normTokens = (s: string): string[] =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

/** WER simple por distancia de edición a nivel palabra (0 = idéntico). */
function wer(esperado: string, obtenido: string): number {
  const a = normTokens(esperado)
  const b = normTokens(obtenido)
  if (a.length === 0) return b.length === 0 ? 0 : 1
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i)
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0]
    dp[0] = j
    for (let i = 1; i <= a.length; i++) {
      const tmp = dp[i]
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[a.length] / a.length
}

const sinTildesUI = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const foneticaUI = (s: string): string =>
  sinTildesUI(s)
    .replace(/b/g, 'v')
    .replace(/h/g, '')
    .replace(/ll/g, 'l')
    .replace(/rr/g, 'r')
    .replace(/(.)\1+/g, '$1')

/** ¿El texto menciona tal cual (o fonéticamente) una palabra del lote/productor/campo sugerido? */
function exactoIdUI(m: Motor | null | undefined): number {
  const id = m?.identificacion
  if (!m?.texto || !id) return 0
  const tokens = new Set(
    sinTildesUI(m.texto)
      .split(/[^a-z0-9ñ]+/)
      .filter((w) => w.length >= 3)
      .map(foneticaUI),
  )
  const nombres = [id.lote, id.productor, id.campo].filter((n): n is string => !!n)
  const coincide = nombres.some((n) =>
    sinTildesUI(n)
      .split(/[^a-z0-9ñ]+/)
      .filter((w) => w.length >= 4)
      .some((w) => tokens.has(foneticaUI(w))),
  )
  return coincide ? 1 : 0
}

/** Clave de comparación de sugerencias: resuelto, puntaje, margen, exacto, nombre exacto. */
function claveSugerencia(
  m: Motor | null | undefined,
): [number, number, number, number, number] {
  const id = m?.identificacion
  const top = id?.candidatos?.[0]
  const margen = top ? top.puntaje - (id?.candidatos?.[1]?.puntaje ?? 0) : 0
  return [
    id?.resuelto ? 1 : 0,
    top?.puntaje ?? id?.puntaje ?? 0,
    margen,
    top?.exacto ? 1 : 0,
    exactoIdUI(m),
  ]
}

/** Motor con la sugerencia de identificación más fuerte, o empate. */
function ganadorSugerencia(
  parakeet: Motor | null | undefined,
  whisper: Motor | null | undefined,
): 'Parakeet' | 'Whisper' | 'Empate' | null {
  const hayP = !!parakeet?.texto
  const hayW = !!whisper?.texto
  if (!hayP && !hayW) return null
  if (hayP && !hayW) return 'Parakeet'
  if (hayW && !hayP) return 'Whisper'
  const a = claveSugerencia(parakeet)
  const b = claveSugerencia(whisper)
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 'Parakeet' : 'Whisper'
  }
  return 'Empate'
}

const MOTOR_MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

/** AudioBuffer -> WAV PCM16 mono 16 kHz (con remuestreo lineal si hace falta). */
function bufferAWav(buffer: AudioBuffer): Blob {
  const destinoRate = 16000
  const entrada = buffer.getChannelData(0)
  const origenRate = buffer.sampleRate
  const salidaLen = Math.floor((entrada.length * destinoRate) / origenRate)
  const pcm = new Int16Array(salidaLen)
  for (let i = 0; i < salidaLen; i++) {
    const pos = (i * origenRate) / destinoRate
    const i0 = Math.floor(pos)
    const i1 = Math.min(i0 + 1, entrada.length - 1)
    const frac = pos - i0
    const v = entrada[i0] * (1 - frac) + entrada[i1] * frac
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)))
  }
  const bytesPorMuestra = 2
  const bloque = 1
  const cabecera = new ArrayBuffer(44)
  const dv = new DataView(cabecera)
  const escribirStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i))
  }
  escribirStr(0, 'RIFF')
  dv.setUint32(4, 36 + pcm.byteLength, true)
  escribirStr(8, 'WAVE')
  escribirStr(12, 'fmt ')
  dv.setUint32(16, 16, true)
  dv.setUint16(20, 1, true)
  dv.setUint16(22, bloque, true)
  dv.setUint32(24, destinoRate, true)
  dv.setUint32(28, destinoRate * bloque * bytesPorMuestra, true)
  dv.setUint16(32, bloque * bytesPorMuestra, true)
  dv.setUint16(34, 16, true)
  escribirStr(36, 'data')
  dv.setUint32(40, pcm.byteLength, true)
  return new Blob([cabecera, pcm.buffer], { type: 'audio/wav' })
}

const fmtSeg = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export default function PruebaTranscripcion() {
  const { isSysAdmin } = useAuth()
  const [grabando, setGrabando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [tomas, setTomas] = useState<Toma[]>([])
  const [errorMic, setErrorMic] = useState<string | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const intervaloRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(
    () => () => {
      if (intervaloRef.current) clearInterval(intervaloRef.current)
      streamRef.current?.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  const empezar = async () => {
    setErrorMic(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mime = MOTOR_MIME.find((m) => MediaRecorder.isTypeSupported(m)) || ''
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunksRef.current = []
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.onstop = () => {
        void (async () => {
          const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })
          streamRef.current?.getTracks().forEach((t) => t.stop())
          try {
            const ctx = new AudioContext({ sampleRate: 16000 })
            const audioBuffer = await ctx.decodeAudioData(await blob.arrayBuffer())
            await ctx.close()
            const wav = bufferAWav(audioBuffer)
            setTomas((ts) => [
              {
                id: Date.now(),
                url: URL.createObjectURL(blob),
                wav,
                esperado: '',
                estado: 'lista',
                whisper: null,
                tinyasr: null,
                parakeet: null,
                errorHttp: null,
              },
              ...ts,
            ])
          } catch (e) {
            setErrorMic(`No se pudo decodificar la grabación: ${(e as Error).message}`)
          }
        })()
      }
      recorderRef.current = rec
      rec.start()
      setGrabando(true)
      setSegundos(0)
      intervaloRef.current = setInterval(() => setSegundos((s) => s + 1), 1000)
    } catch (e) {
      setErrorMic(
        `Sin acceso al micrófono: ${(e as Error).message}. Revisá el permiso del navegador.`,
      )
    }
  }

  const detener = () => {
    recorderRef.current?.stop()
    if (intervaloRef.current) clearInterval(intervaloRef.current)
    intervaloRef.current = null
    setGrabando(false)
  }

  const transcribir = async (toma: Toma) => {
    setTomas((ts) => ts.map((t) => (t.id === toma.id ? { ...t, estado: 'procesando' } : t)))
    try {
      const form = new FormData()
      form.append('audio', toma.wav, 'toma.wav')
      if (toma.esperado.trim() !== '') form.append('esperado', toma.esperado.trim())
      const res = await api.post('/pruebas/transcribir', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setTomas((ts) =>
        ts.map((t) =>
          t.id === toma.id
            ? {
                ...t,
                estado: 'ok',
                whisper: res.data.whisper,
                tinyasr: res.data.tinyasr,
                parakeet: res.data.parakeet ?? null,
              }
            : t,
        ),
      )
      void cargarHistorial()
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } }; message?: string }
      const msg = err.response?.data?.message || err.message || 'Error al transcribir'
      setTomas((ts) =>
        ts.map((t) => (t.id === toma.id ? { ...t, estado: 'errorHttp', errorHttp: msg } : t)),
      )
    }
  }

  const quitar = (id: number) => {
    setTomas((ts) => {
      const t = ts.find((x) => x.id === id)
      if (t) URL.revokeObjectURL(t.url)
      return ts.filter((x) => x.id !== id)
    })
  }

  // ---- Borradores con audio (una sola vez, sin persistir) ----
  const [borradores, setBorradores] = useState<Borrador[]>([])
  const [nombresEmpresa, setNombresEmpresa] = useState<Record<number, string>>({})
  const [resultadosBor, setResultadosBor] = useState<
    Record<
      number,
      { whisper: Motor; tinyasr: Motor; parakeet: Motor | null } | 'procesando' | 'error'
    >
  >({})
  const [procesandoTodos, setProcesandoTodos] = useState(false)
  const [historial, setHistorial] = useState<
    {
      id: number
      origen: string
      idMonitoreo: number | null
      werWhisper: string | number | null
      werTiny: string | number | null
      werParakeet: string | number | null
      whisperResuelto: boolean | null
      tinyResuelto: boolean | null
      parakeetResuelto: boolean | null
      whisperPuntaje: string | number | null
      parakeetPuntaje: string | number | null
      whisperMs: number | null
      tinyMs: number | null
      parakeetMs: number | null
      createdAt: string
    }[]
  >([])

  const cargarHistorial = async () => {
    try {
      const res = await api.get('/pruebas/mediciones')
      setHistorial(Array.isArray(res.data) ? res.data : [])
    } catch {
      // Sin historial accesible: la sección queda vacía.
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const [bors, emps] = await Promise.all([
          api.get('/pruebas/borradores'),
          api.get('/empresas').catch(() => ({ data: [] })),
        ])
        setBorradores(bors.data as Borrador[])
        const mapa: Record<number, string> = {}
        for (const e of emps.data as { id: number; nombre: string }[]) mapa[e.id] = e.nombre
        setNombresEmpresa(mapa)
        void cargarHistorial()
      } catch {
        // Sin borradores accesibles: la sección queda vacía.
      }
    })()
  }, [])

  const transcribirBorrador = async (b: Borrador) => {
    setResultadosBor((r) => ({ ...r, [b.id]: 'procesando' }))
    try {
      const res = await api.post('/pruebas/transcribir-borrador', { id: b.id })
      setResultadosBor((r) => ({
        ...r,
        [b.id]: {
          whisper: res.data.whisper,
          tinyasr: res.data.tinyasr,
          parakeet: res.data.parakeet ?? null,
        },
      }))
      void cargarHistorial()
    } catch {
      setResultadosBor((r) => ({ ...r, [b.id]: 'error' }))
    }
  }

  const transcribirTodos = async () => {
    if (procesandoTodos) return
    setProcesandoTodos(true)
    try {
      for (const b of borradores) {
        await transcribirBorrador(b)
      }
    } finally {
      setProcesandoTodos(false)
    }
  }

  const columna = (titulo: string, motor: Motor | null, esperado: string) => (
    <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{titulo}</h4>
        {motor?.ms != null && (
          <span className="text-[11px] tabular-nums text-muted-foreground">{motor.ms} ms</span>
        )}
      </div>
      {!motor ? (
        <p className="text-sm text-muted-foreground">—</p>
      ) : motor.error ? (
        <p className="text-sm text-destructive">{motor.error}</p>
      ) : (
        <>
          <p className="text-sm text-foreground whitespace-pre-wrap">{motor.texto}</p>
          {esperado.trim() !== '' && motor.texto && (
            <p className="text-xs tabular-nums text-muted-foreground">
              WER {(wer(esperado, motor.texto) * 100).toFixed(1)}%
            </p>
          )}
          {motor.identificacion && (
            <p
              className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                motor.identificacion.resuelto
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
              }`}
            >
              {motor.identificacion.resuelto
                ? `Lote ${motor.identificacion.lote ?? '—'} · ${motor.identificacion.productor ?? '—'} · ${motor.identificacion.campo ?? 's/campo'} (${motor.identificacion.puntaje})`
                : `Sin resolver${motor.identificacion.lote ? `: sugiere ${motor.identificacion.lote} (${motor.identificacion.puntaje})` : ''}`}
            </p>
          )}
        </>
      )}
    </div>
  )

  const lineaGanador = (
    parakeet: Motor | null | undefined,
    whisper: Motor | null | undefined,
  ) => {
    const g = ganadorSugerencia(parakeet, whisper)
    if (!g) return null
    return (
      <p className="text-xs text-muted-foreground">
        Sugerencia más fuerte:{' '}
        <span className="font-semibold text-foreground">{g}</span> (resuelto → puntaje → margen →
        exacto)
      </p>
    )
  }

  const promedio = (vals: (string | number | null)[]): string | null => {
    const nums = vals
      .map((v) => (v == null ? NaN : Number(v)))
      .filter((n) => Number.isFinite(n))
    if (nums.length === 0) return null
    return `${((nums.reduce((s, n) => s + n, 0) / nums.length) * 100).toFixed(1)}%`
  }
  const pctResueltos = (
    campo: 'whisperResuelto' | 'tinyResuelto' | 'parakeetResuelto',
  ): string | null => {
    if (historial.length === 0) return null
    const ok = historial.filter((h) => h[campo] === true).length
    return `${Math.round((ok / historial.length) * 100)}%`
  }

  // Ganador histórico de sugerencias Parakeet vs Whisper, con los campos
  // guardados (resuelto → puntaje → WER). Filas viejas sin puntaje no cuentan.
  let ganaParakeet = 0
  let ganaWhisper = 0
  let empateSugerencia = 0
  for (const h of historial) {
    if (h.parakeetPuntaje == null && h.whisperPuntaje == null) continue
    const resP = h.parakeetResuelto ? 1 : 0
    const resW = h.whisperResuelto ? 1 : 0
    const ptsP = Number(h.parakeetPuntaje ?? 0)
    const ptsW = Number(h.whisperPuntaje ?? 0)
    if (resP !== resW) {
      if (resP > resW) ganaParakeet++
      else ganaWhisper++
    } else if (ptsP !== ptsW) {
      if (ptsP > ptsW) ganaParakeet++
      else ganaWhisper++
    } else if (
      h.werParakeet != null &&
      h.werWhisper != null &&
      Number(h.werParakeet) !== Number(h.werWhisper)
    ) {
      if (Number(h.werParakeet) < Number(h.werWhisper)) ganaParakeet++
      else ganaWhisper++
    } else {
      empateSugerencia++
    }
  }

  if (!isSysAdmin) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-center">
        <AlertCircle className="size-10 text-destructive mb-4" strokeWidth={1.5} />
        <h2 className="text-xl font-semibold text-foreground">Acceso Denegado</h2>
        <p className="text-sm text-muted-foreground mt-1.5">Esta vista es sólo para sys-admin.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-foreground tracking-tight">Prueba de transcripción ASR</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Grabá audios de prueba y comparalos entre Parakeet local (con hotwords de tu alcance), Whisper
          (Groq, con el prompt contextual de producción) y TinyASR local. Se guardan las métricas, no los audios.
        </p>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 flex flex-wrap items-center gap-3">
        {!grabando ? (
          <button
            type="button"
            onClick={empezar}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-destructive text-white rounded-full text-sm font-semibold shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Mic className="size-4" strokeWidth={2} /> Grabar
          </button>
        ) : (
          <button
            type="button"
            onClick={detener}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-foreground text-background rounded-full text-sm font-semibold shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Square className="size-4" strokeWidth={2} /> Detener · {fmtSeg(segundos)}
          </button>
        )}
        <span className="text-xs text-muted-foreground">
          Chrome/Edge: el audio se convierte a WAV 16 kHz en el navegador.
        </span>
      </div>

      {errorMic && (
        <p className="text-sm text-destructive bg-destructive-soft border border-destructive/30 rounded-lg px-4 py-3">
          {errorMic}
        </p>
      )}

      {tomas.length === 0 && !grabando ? (
        <div className="bg-card border border-border rounded-lg p-10 text-center text-sm text-muted-foreground">
          Todavía no hay tomas. Grabá la primera.
        </div>
      ) : (
        <div className="space-y-4">
          {tomas.map((t) => (
            <section key={t.id} className="bg-card border border-border rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <audio controls src={t.url} className="h-9" />
                <input
                  value={t.esperado}
                  onChange={(e) =>
                    setTomas((ts) => ts.map((x) => (x.id === t.id ? { ...x, esperado: e.target.value } : x)))
                  }
                  placeholder="Texto esperado (opcional, para calcular WER)"
                  className="flex-1 min-w-52 px-3 py-2 bg-background border border-border rounded-md text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="button"
                  onClick={() => transcribir(t)}
                  disabled={t.estado === 'procesando'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium shadow-sm hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  {t.estado === 'procesando' ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Play className="size-4" strokeWidth={2} />
                  )}
                  Transcribir con todos
                </button>
                <button
                  type="button"
                  onClick={() => quitar(t.id)}
                  className="p-2 rounded-md text-destructive hover:bg-destructive/10 cursor-pointer"
                  aria-label="Quitar toma"
                >
                  <Trash2 className="size-4" strokeWidth={1.75} />
                </button>
              </div>
              {t.estado === 'errorHttp' && (
                <p className="text-sm text-destructive">{t.errorHttp}</p>
              )}
              {lineaGanador(t.parakeet, t.whisper)}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                {columna('Parakeet · hotwords', t.parakeet, t.esperado)}
                {columna('Whisper · Groq', t.whisper, t.esperado)}
                {columna('TinyASR local', t.tinyasr, t.esperado)}
              </div>
            </section>
          ))}
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Borradores con audio ({borradores.length})
          </h2>
          {borradores.length > 0 && (
            <button
              type="button"
              onClick={transcribirTodos}
              disabled={procesandoTodos}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium shadow-sm hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {procesandoTodos ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Play className="size-4" strokeWidth={2} />
              )}
              Transcribir todos con todos los motores
            </button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Una sola pasada por borrador: usa el audio ya subido y lo compara con el diagnóstico actual
          (la referencia para el WER es ese texto). Si Parakeet no está instalado en el server de la API,
          esa columna muestra el error y el resto sigue igual.
        </p>
        {borradores.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin borradores con audio en tu ámbito.</p>
        ) : (
          borradores.map((b) => {
            const res = resultadosBor[b.id]
            const productor = b.idEmpresa != null ? nombresEmpresa[b.idEmpresa] : undefined
            return (
              <section key={b.id} className="bg-card border border-border rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <audio controls src={b.audioUrl} className="h-9" preload="none" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {productor ?? 'Productor'} · {b.lote ?? 'Lote por resolver'}
                      {b.cultivo ? ` · ${b.cultivo}` : ''}
                      {b.periodo ? ` · ${b.periodo}` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      #{b.id} · {b.fecha.slice(0, 10)} · {b.hora?.slice(0, 5)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => transcribirBorrador(b)}
                    disabled={res === 'procesando' || procesandoTodos}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium shadow-sm hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                  >
                    {res === 'procesando' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Play className="size-4" strokeWidth={2} />
                    )}
                    Transcribir con todos
                  </button>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  <span className="font-medium text-foreground">Diagnóstico actual:</span> {b.diagnostico}
                </p>
                {res === 'error' && (
                  <p className="text-sm text-destructive">No se pudo transcribir este audio.</p>
                )}
                {res && res !== 'procesando' && res !== 'error' && (
                  <>
                    {lineaGanador(res.parakeet, res.whisper)}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      {columna('Parakeet · hotwords', res.parakeet, b.diagnostico)}
                      {columna('Whisper · Groq', res.whisper, b.diagnostico)}
                      {columna('TinyASR local', res.tinyasr, b.diagnostico)}
                    </div>
                  </>
                )}
              </section>
            )
          })
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">
          Historial de mediciones ({historial.length})
        </h2>
        {historial.length > 0 && (
          <p className="text-xs text-muted-foreground">
            WER promedio — Parakeet: {promedio(historial.map((h) => h.werParakeet)) ?? '—'} · Whisper:{' '}
            {promedio(historial.map((h) => h.werWhisper)) ?? '—'} · TinyASR:{' '}
            {promedio(historial.map((h) => h.werTiny)) ?? '—'} · Resueltos — Parakeet:{' '}
            {pctResueltos('parakeetResuelto') ?? '—'} · Whisper: {pctResueltos('whisperResuelto') ?? '—'} ·
            TinyASR: {pctResueltos('tinyResuelto') ?? '—'} · Sugerencia ganadora — Parakeet: {ganaParakeet} ·
            Whisper: {ganaWhisper} · Empate: {empateSugerencia}
          </p>
        )}
        {historial.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todavía no hay mediciones guardadas. Cada transcripción desde esta vista queda registrada.
          </p>
        ) : (
          <div className="bg-card border border-border rounded-lg divide-y divide-border">
            {historial.slice(0, 30).map((h) => (
              <div key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-xs">
                <span className="tabular-nums text-muted-foreground">
                  {String(h.createdAt).slice(0, 16).replace('T', ' ')}
                </span>
                <span className="font-medium text-foreground">
                  {h.origen === 'borrador'
                    ? `Borrador #${h.idMonitoreo}`
                    : h.origen === 'produccion'
                      ? `Producción #${h.idMonitoreo}`
                      : 'Toma'}
                </span>
                <span className="tabular-nums">
                  WER P: {h.werParakeet != null ? `${(Number(h.werParakeet) * 100).toFixed(1)}%` : '—'} · W:{' '}
                  {h.werWhisper != null ? `${(Number(h.werWhisper) * 100).toFixed(1)}%` : '—'} · T:{' '}
                  {h.werTiny != null ? `${(Number(h.werTiny) * 100).toFixed(1)}%` : '—'}
                </span>
                <span>
                  Resuelto P: {h.parakeetResuelto ? 'sí' : 'no'} · W: {h.whisperResuelto ? 'sí' : 'no'} · T:{' '}
                  {h.tinyResuelto ? 'sí' : 'no'}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {h.parakeetMs != null ? `${h.parakeetMs} ms` : '—'} /{' '}
                  {h.whisperMs != null ? `${h.whisperMs} ms` : '—'} /{' '}
                  {h.tinyMs != null ? `${h.tinyMs} ms` : '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
