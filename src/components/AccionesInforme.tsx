import { useState, type ReactNode } from "react"
import type { jsPDF } from "jspdf"
import { useAuth } from "../context/AuthContext"

export const BOTON_PRIMARIO =
  "rounded-full bg-gradient-to-br from-brand-400 to-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-500/25 transition hover:shadow-lg disabled:opacity-60"
export const BOTON_SECUNDARIO = "rounded-full border border-ink-900/15 px-5 py-2.5 text-sm font-medium text-ink-600 hover:bg-brand-50 disabled:opacity-50"

export function descargarBlob(contenido: BlobPart, tipo: string, nombre: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }))
  const a = document.createElement("a")
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

export type TipoInforme = "tendencias" | "calidad" | "mantenimiento" | "finanzas"

export interface InformeListo {
  tipo: TipoInforme
  titulo: string
  descripcion: string
  nombreArchivo: string
  pdf: () => jsPDF
}

// Barra común a los tres tipos: descargar el PDF y enviarlo por correo.
export function Acciones({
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

