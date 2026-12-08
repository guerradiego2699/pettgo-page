import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { crearAlmacenEjemplo, crearAlmacenSupabase } from "../../lib/controlGestion/almacen"

// El tablero (indicadores, semáforo por área, seguimiento, informes en PDF) es el motor de
// src/lib/controlGestion/tablero.js, que dibuja dentro de un shadow root: así sus estilos no chocan con
// los del sitio. Los datos se leen y escriben en las tablas cg_* de Supabase (solo administradores).

function AdminControlGestion() {
  const anfitrion = useRef<HTMLDivElement>(null)
  const [ejemplo, setEjemplo] = useState(false)
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando")
  const [mensaje, setMensaje] = useState("")

  useEffect(() => {
    const host = anfitrion.current
    if (!host) return
    let vigente = true
    let vaciar: (() => Promise<void>) | null = null
    let silenciar: (() => void) | null = null
    const root = host.shadowRoot ?? host.attachShadow({ mode: "open" })
    root.innerHTML = ""
    setEstado("cargando")

    ;(async () => {
      try {
        const [{ jsPDF }, { applyPlugin }, XLSX, motor, css, cuerpo] = await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
          import("xlsx"),
          import("../../lib/controlGestion/tablero.js"),
          import("../../lib/controlGestion/tablero.css?inline"),
          import("../../lib/controlGestion/cuerpo.html?raw"),
        ])
        applyPlugin(jsPDF)
        const store = ejemplo ? crearAlmacenEjemplo() : (await crearAlmacenSupabase()).almacen
        if (!vigente) return
        root.innerHTML = `<style>${css.default}</style><div class="cgroot">${cuerpo.default}</div>`
        const tablero = motor.montarTablero(root, { store, jsPDF, XLSX, demo: ejemplo })
        store.alError((m) => tablero.toast(m))
        vaciar = () => store.flush()
        silenciar = () => store.alError(() => {})
        setEstado("listo")
      } catch (err) {
        if (!vigente) return
        setMensaje(err instanceof Error ? err.message : "No se pudo cargar el tablero.")
        setEstado("error")
      }
    })()

    return () => {
      vigente = false
      // guarda lo que haya quedado pendiente antes de salir de la página
      if (vaciar) void vaciar()
      silenciar?.()
      root.innerHTML = ""
    }
  }, [ejemplo])

  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <Link to="/admin" className="text-sm font-semibold text-brand-700 hover:underline">
        ← Panel de administrador
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-ink-500">
          Indicadores, semáforo por área y seguimiento del equipo. Los datos se guardan en la base de datos y los ven todos los administradores.
        </p>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-700">
          <input type="checkbox" checked={ejemplo} onChange={(e) => setEjemplo(e.target.checked)} className="h-4 w-4 accent-brand-600" />
          Ver con datos de ejemplo (no se guardan)
        </label>
      </div>

      {estado === "cargando" && (
        <p role="status" className="mt-8 text-sm text-ink-500">
          Cargando el tablero…
        </p>
      )}
      {estado === "error" && (
        <p role="alert" className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          No se pudo cargar el tablero: {mensaje}
        </p>
      )}
      <div ref={anfitrion} className="mt-4" />
    </div>
  )
}

export default AdminControlGestion
