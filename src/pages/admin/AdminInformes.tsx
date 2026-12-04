import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import type { jsPDF } from "jspdf"
import { useAuth } from "../../context/AuthContext"
import MarkdownVista from "../../components/MarkdownVista"
import { construirInformePdf } from "../../lib/informePdf"
import { construirInformeExcel } from "../../lib/informeExcel"
import { construirPdfDeMarkdown } from "../../lib/informePdfMarkdown"
import { analisisLocal } from "../../lib/tendenciasAnalisis"
import {
  fechaLegible,
  leerDocumento,
  listarInformes,
  urlEnGithub,
  type InformeCalidad,
  type InformeMantenimiento,
  type ListaInformes,
} from "../../lib/informesGithub"
import type { PeriodoTendencias, TendenciasResponse } from "../../types/tendencias"

type Seccion = "tendencias" | "calidad" | "mantenimiento"
type TipoInforme = Seccion

const SECCIONES: { id: Seccion; label: string; ayuda: string }[] = [
  { id: "tendencias", label: "Tendencias", ayuda: "Desempeño del catálogo e indicadores de la plataforma." },
  { id: "calidad", label: "Control de calidad", ayuda: "Revisión de productos, datos y enlaces del agente de calidad." },
  { id: "mantenimiento", label: "Mantenimiento", ayuda: "Errores generales del sitio: chequeos semanales y revisiones profundas." },
]

const PERIODOS: { id: PeriodoTendencias; label: string }[] = [
  { id: "diario", label: "Diario" },
  { id: "semanal", label: "Semanal" },
  { id: "mensual", label: "Mensual" },
]

const BOTON_PRIMARIO =
  "rounded-full bg-gradient-to-br from-brand-400 to-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-500/25 transition hover:shadow-lg disabled:opacity-60"
const BOTON_SECUNDARIO = "rounded-full border border-ink-900/15 px-5 py-2.5 text-sm font-medium text-ink-600 hover:bg-brand-50 disabled:opacity-50"

function descargarBlob(contenido: BlobPart, tipo: string, nombre: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }))
  const a = document.createElement("a")
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

interface InformeListo {
  tipo: TipoInforme
  titulo: string
  descripcion: string
  nombreArchivo: string
  pdf: () => jsPDF
}

// Barra común a los tres tipos: descargar el PDF y enviarlo por correo.
function Acciones({
  informe,
  extras,
  deshabilitado,
}: {
  informe: InformeListo | null
  extras?: ReactNode
  deshabilitado?: boolean
}) {
  const { session } = useAuth()
  const [destinatario, setDestinatario] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [nota, setNota] = useState<string | null>(null)

  function descargar() {
    if (!informe) return
    informe.pdf().save(informe.nombreArchivo)
    setNota("Informe descargado.")
  }

  async function enviar() {
    if (!session || !informe) return
    setEnviando(true)
    setNota(null)
    try {
      const pdfBase64 = informe.pdf().output("datauristring").split(",")[1]
      const res = await fetch("/api/admin/informes", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          destinatario,
          tipo: informe.tipo,
          titulo: informe.titulo,
          descripcion: informe.descripcion,
          nombreArchivo: informe.nombreArchivo,
          pdfBase64,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || "No se pudo enviar el informe.")
      setNota(`Informe enviado a ${destinatario}.`)
    } catch (err) {
      setNota(err instanceof Error ? err.message : "No se pudo enviar el informe.")
    } finally {
      setEnviando(false)
    }
  }

  const sinInforme = !informe || deshabilitado
  return (
    <div className="rounded-2xl border border-brand-100 bg-white p-5">
      <h2 className="font-heading text-lg font-bold text-ink-900">Descargar o enviar</h2>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" onClick={descargar} disabled={sinInforme} className={BOTON_PRIMARIO}>
          Descargar informe PDF
        </button>
        {extras}
      </div>
      <div className="mt-5 border-t border-brand-50 pt-4">
        <h3 className="text-sm font-semibold text-ink-700">Enviar por correo</h3>
        <form
          className="mt-2 flex flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void enviar()
          }}
        >
          <input
            type="email"
            required
            placeholder="correo@ejemplo.com"
            value={destinatario}
            onChange={(e) => setDestinatario(e.target.value)}
            className="w-64 rounded-lg border border-ink-900/15 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <button type="submit" disabled={enviando || !destinatario || sinInforme} className={BOTON_SECUNDARIO}>
            {enviando ? "Enviando…" : "Enviar el PDF por correo"}
          </button>
        </form>
      </div>
      {nota && (
        <p className="mt-3 text-sm text-ink-600" role="status">
          {nota}
        </p>
      )}
    </div>
  )
}

// ---------- Tendencias ----------

function TendenciasInformes() {
  const { session } = useAuth()
  const [periodo, setPeriodo] = useState<PeriodoTendencias>("diario")
  const [data, setData] = useState<TendenciasResponse | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!session) return
    let vigente = true
    setCargando(true)
    setError(null)
    fetch(`/api/admin/tendencias?periodo=${periodo}`, { headers: { Authorization: `Bearer ${session.access_token}` } })
      .then(async (res) => {
        const body = await res.json()
        if (!res.ok) throw new Error(body.error || "No se pudieron cargar las tendencias.")
        if (vigente) setData(body)
      })
      .catch((err) => vigente && setError(err instanceof Error ? err.message : "No se pudieron cargar las tendencias."))
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [session, periodo])

  const texto = useMemo(() => (data ? analisisLocal(data.resumen) : ""), [data])

  const informe: InformeListo | null = data
    ? {
        tipo: "tendencias",
        titulo: `Período ${data.resumen.periodo}`,
        descripcion: data.resumen.rangoTexto,
        nombreArchivo: `informe-tendencias-pettgo-${data.resumen.periodo}.pdf`,
        pdf: () => construirInformePdf(data.resumen, data.plataforma, texto),
      }
    : null

  function descargarExcel() {
    if (!data) return
    descargarBlob(
      construirInformeExcel(data.resumen, data.plataforma),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `datos-tendencias-pettgo-${data.resumen.periodo}.xlsx`,
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-brand-100 bg-white p-5">
        <h2 className="font-heading text-lg font-bold text-ink-900">Período del informe</h2>
        <p className="text-xs text-ink-500">Diario, semanal o mensual. El detalle con gráficos está en la sección Tendencias.</p>
        <div className="mt-3 flex gap-2">
          {PERIODOS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriodo(p.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                periodo === p.id ? "bg-brand-500 text-white" : "bg-brand-100 text-brand-700 hover:bg-brand-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {cargando ? (
        <p className="text-ink-500">Cargando tendencias…</p>
      ) : data ? (
        <div className="rounded-2xl border border-brand-100 bg-white p-5">
          <h2 className="font-heading text-lg font-bold text-ink-900">Análisis del período</h2>
          <p className="text-xs text-ink-500">{data.resumen.rangoTexto} · Análisis automático, calculado con los datos del panel.</p>
          <p className="mt-3 rounded-xl bg-brand-50 p-4 text-sm leading-relaxed text-ink-700">{texto}</p>
          <p className="mt-3 text-xs text-ink-500">
            El PDF incluye indicadores, el paso de interés a tienda, rankings, pymes y este análisis. El Excel trae los datos para trabajarlos.
          </p>
        </div>
      ) : null}

      <Acciones
        informe={informe}
        extras={
          <button type="button" onClick={descargarExcel} disabled={!data} className={BOTON_SECUNDARIO}>
            Descargar datos (Excel)
          </button>
        }
      />
    </div>
  )
}

// ---------- Informes guardados en GitHub (calidad y mantenimiento) ----------

type Elemento = {
  clave: string
  etiqueta: string
  detalle: string
  ruta: string
  rutaHtml?: string | null
}

function elementosCalidad(lista: InformeCalidad[]): Elemento[] {
  return lista.map((c) => ({
    clave: c.id,
    etiqueta: `${fechaLegible(c.fecha)} ${c.hora}`,
    detalle: "Control de calidad",
    ruta: c.rutaResumen,
    rutaHtml: c.rutaHtml,
  }))
}

function elementosMantenimiento(lista: InformeMantenimiento[]): Elemento[] {
  return lista.map((m) => ({
    clave: m.nombre,
    etiqueta: fechaLegible(m.fecha),
    detalle: m.tipo === "profunda" ? "Revisión profunda" : "Chequeo semanal",
    ruta: m.ruta,
  }))
}

function InformesGuardados({ tipo }: { tipo: "calidad" | "mantenimiento" }) {
  const [lista, setLista] = useState<ListaInformes | null>(null)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [markdown, setMarkdown] = useState<string | null>(null)
  const [errorDoc, setErrorDoc] = useState<string | null>(null)
  const [cargandoDoc, setCargandoDoc] = useState(false)
  const [verHtml, setVerHtml] = useState<string | null>(null)
  const [cargandoHtml, setCargandoHtml] = useState(false)

  const cargarLista = useCallback(async (forzar = false) => {
    setErrorLista(null)
    try {
      setLista(await listarInformes(forzar))
    } catch (err) {
      setErrorLista(err instanceof Error ? err.message : "No se pudo leer la lista de informes.")
    }
  }, [])

  useEffect(() => {
    void cargarLista()
  }, [cargarLista])

  const elementos = useMemo(
    () => (lista ? (tipo === "calidad" ? elementosCalidad(lista.calidad) : elementosMantenimiento(lista.mantenimiento)) : []),
    [lista, tipo],
  )

  // Al abrir la sección se elige el informe más reciente.
  useEffect(() => {
    if (!seleccion && elementos.length > 0) setSeleccion(elementos[0].clave)
  }, [elementos, seleccion])

  const actual = elementos.find((e) => e.clave === seleccion) ?? null

  useEffect(() => {
    setVerHtml(null)
    if (!actual) return
    let vigente = true
    setCargandoDoc(true)
    setErrorDoc(null)
    setMarkdown(null)
    leerDocumento(actual.ruta)
      .then((t) => vigente && setMarkdown(t))
      .catch((err) => vigente && setErrorDoc(err instanceof Error ? err.message : "No se pudo leer el informe."))
      .finally(() => vigente && setCargandoDoc(false))
    return () => {
      vigente = false
    }
  }, [actual])

  const titulo = tipo === "calidad" ? "Informe de control de calidad" : actual?.detalle === "Revisión profunda" ? "Revisión profunda del sitio" : "Informe de mantenimiento"
  const nombreBase = tipo === "calidad" ? `control-calidad-pettgo-${actual?.clave ?? ""}` : `mantenimiento-pettgo-${actual?.clave.replace(/\.md$/, "") ?? ""}`

  const informe: InformeListo | null =
    actual && markdown
      ? {
          tipo,
          titulo: `${titulo} — ${actual.etiqueta}`,
          descripcion: `${actual.detalle}, guardado por el agente en GitHub.`,
          nombreArchivo: `${nombreBase}.pdf`,
          pdf: () => construirPdfDeMarkdown({ titulo, subtitulo: `${actual.detalle} · ${actual.etiqueta} · PettGo`, markdown }),
        }
      : null

  async function mostrarHtml() {
    if (!actual?.rutaHtml) return
    if (verHtml) {
      setVerHtml(null)
      return
    }
    setCargandoHtml(true)
    try {
      setVerHtml(await leerDocumento(actual.rutaHtml))
    } catch (err) {
      setErrorDoc(err instanceof Error ? err.message : "No se pudo leer el reporte.")
    } finally {
      setCargandoHtml(false)
    }
  }

  async function descargarHtml() {
    if (!actual?.rutaHtml) return
    try {
      descargarBlob(await leerDocumento(actual.rutaHtml), "text/html;charset=utf-8", `reporte-calidad-pettgo-${actual.clave}.html`)
    } catch (err) {
      setErrorDoc(err instanceof Error ? err.message : "No se pudo descargar el reporte.")
    }
  }

  function descargarMd() {
    if (markdown && actual) descargarBlob(markdown, "text/markdown;charset=utf-8", `${nombreBase}.md`)
  }

  const extras = (
    <>
      <button type="button" onClick={descargarMd} disabled={!markdown} className={BOTON_SECUNDARIO}>
        Descargar texto (.md)
      </button>
      {tipo === "calidad" && actual?.rutaHtml && (
        <>
          <button type="button" onClick={() => void descargarHtml()} className={BOTON_SECUNDARIO}>
            Descargar reporte completo (.html)
          </button>
          <button type="button" onClick={() => void mostrarHtml()} disabled={cargandoHtml} className={BOTON_SECUNDARIO}>
            {verHtml ? "Ocultar reporte completo" : cargandoHtml ? "Cargando…" : "Ver reporte completo"}
          </button>
        </>
      )}
    </>
  )

  if (errorLista) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        <p>{errorLista}</p>
        <button type="button" onClick={() => void cargarLista(true)} className="mt-3 font-semibold underline">
          Reintentar
        </button>
      </div>
    )
  }
  if (!lista) return <p className="text-ink-500">Cargando informes desde GitHub…</p>
  if (elementos.length === 0) return <p className="text-ink-500">Todavía no hay informes guardados de este tipo.</p>

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-brand-100 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-bold text-ink-900">Informe a revisar</h2>
            <p className="text-xs text-ink-500">{elementos.length} informes guardados, del más reciente al más antiguo.</p>
          </div>
          <button type="button" onClick={() => void cargarLista(true)} className="text-xs font-semibold text-brand-700 hover:underline">
            Actualizar lista
          </button>
        </div>
        <select
          value={seleccion ?? ""}
          onChange={(e) => setSeleccion(e.target.value)}
          aria-label="Informe a revisar"
          className="mt-3 w-full max-w-md rounded-lg border border-ink-900/15 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        >
          {elementos.map((e) => (
            <option key={e.clave} value={e.clave}>
              {e.etiqueta} · {e.detalle}
            </option>
          ))}
        </select>
        {actual && (
          <a href={urlEnGithub(actual.ruta)} target="_blank" rel="noopener noreferrer" className="mt-3 block text-xs text-brand-700 hover:underline">
            Ver el archivo original en GitHub
          </a>
        )}
      </div>

      <Acciones informe={informe} extras={extras} />

      {errorDoc && <p className="text-sm text-red-600">{errorDoc}</p>}

      {verHtml && (
        <div className="overflow-hidden rounded-2xl border border-brand-100 bg-white">
          {/* sandbox vacío: el HTML generado por el agente no puede ejecutar scripts ni tocar el panel */}
          <iframe title="Reporte completo de calidad" sandbox="" srcDoc={verHtml} className="h-[70vh] w-full" />
        </div>
      )}

      <div className="rounded-2xl border border-brand-100 bg-white p-5">
        {cargandoDoc ? <p className="text-ink-500">Cargando informe…</p> : markdown ? <MarkdownVista markdown={markdown} /> : null}
      </div>
    </div>
  )
}

function AdminInformes() {
  const [seccion, setSeccion] = useState<Seccion>("tendencias")
  const actual = SECCIONES.find((s) => s.id === seccion)!

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <Link to="/admin" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Panel de administrador
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold text-ink-900">Informes</h1>
      <p className="mt-1 text-sm text-ink-500">
        Descarga o envía por correo los informes de tendencias y los que guardan los agentes de calidad y de mantenimiento.
      </p>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Tipo de informe">
        {SECCIONES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSeccion(s.id)}
            aria-pressed={seccion === s.id}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              seccion === s.id ? "bg-ink-900 text-white" : "border border-brand-100 bg-white text-ink-600 hover:bg-brand-50"
            }`}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <p className="mt-2 text-xs text-ink-500">{actual.ayuda}</p>

      <div className="mt-6">
        {seccion === "tendencias" && <TendenciasInformes />}
        {seccion === "calidad" && <InformesGuardados key="calidad" tipo="calidad" />}
        {seccion === "mantenimiento" && <InformesGuardados key="mantenimiento" tipo="mantenimiento" />}
      </div>
    </div>
  )
}

export default AdminInformes
