// Acceso de solo lectura a los informes que los agentes guardan en GitHub (rama registro-mantenimiento):
//   informes/AAAA-MM-DD.md                      chequeo semanal de mantenimiento
//   informes/AAAA-MM-DD-revision-profunda.md    revisión profunda
//   calidad/AAAA-MM-DD_HHMM/{resumen.md,reporte.html}   agente de control de calidad
// El repositorio es público, así que se lee sin credenciales. La API sin autenticar permite 60 consultas
// por hora por IP; por eso la lista y cada documento se guardan unos minutos en sessionStorage.

const REPO = ((import.meta.env.VITE_INFORMES_REPO as string | undefined) ?? "guerradiego2699/pettgo-page").trim()
const RAMA = ((import.meta.env.VITE_INFORMES_RAMA as string | undefined) ?? "registro-mantenimiento").trim()
const CACHE_MS = 10 * 60_000

export interface InformeCalidad {
  id: string // 2026-12-01_0026
  fecha: string // 2026-12-01
  hora: string // 00:26
  rutaResumen: string
  rutaHtml: string | null
}

export interface InformeMantenimiento {
  nombre: string // 2026-12-01-revision-profunda.md
  fecha: string
  tipo: "semanal" | "profunda"
  ruta: string
}

export interface ListaInformes {
  calidad: InformeCalidad[] // más reciente primero
  mantenimiento: InformeMantenimiento[] // más reciente primero
}

const RUTA_PERMITIDA = /^(informes\/\d{4}-\d{2}-\d{2}(-revision-profunda)?\.md|calidad\/\d{4}-\d{2}-\d{2}_\d{4}\/(resumen\.md|reporte\.html))$/

function leerCache<T>(clave: string): T | null {
  try {
    const crudo = sessionStorage.getItem(clave)
    if (!crudo) return null
    const { t, v } = JSON.parse(crudo) as { t: number; v: T }
    return Date.now() - t < CACHE_MS ? v : null
  } catch {
    return null
  }
}

function guardarCache(clave: string, valor: unknown) {
  try {
    sessionStorage.setItem(clave, JSON.stringify({ t: Date.now(), v: valor }))
  } catch {
    /* sin espacio: se sigue sin caché */
  }
}

function errorDeRed(status: number): Error {
  if (status === 403 || status === 429) return new Error("GitHub limitó las consultas por un rato. Reintenta en unos minutos.")
  if (status === 404) return new Error("No se encontró el informe en GitHub.")
  return new Error(`GitHub respondió con un error (${status}).`)
}

export async function listarInformes(forzar = false): Promise<ListaInformes> {
  const clave = `informes:lista:${REPO}:${RAMA}`
  if (!forzar) {
    const guardada = leerCache<ListaInformes>(clave)
    if (guardada) return guardada
  }
  const res = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${encodeURIComponent(RAMA)}?recursive=1`, {
    headers: { Accept: "application/vnd.github+json" },
  })
  if (!res.ok) throw errorDeRed(res.status)
  const cuerpo = (await res.json()) as { tree?: { path: string; type: string }[] }
  const rutas = new Set((cuerpo.tree ?? []).filter((n) => n.type === "blob").map((n) => n.path))

  const calidad: InformeCalidad[] = []
  const mantenimiento: InformeMantenimiento[] = []
  for (const ruta of rutas) {
    const c = /^calidad\/((\d{4}-\d{2}-\d{2})_(\d{2})(\d{2}))\/resumen\.md$/.exec(ruta)
    if (c) {
      const html = `calidad/${c[1]}/reporte.html`
      calidad.push({ id: c[1], fecha: c[2], hora: `${c[3]}:${c[4]}`, rutaResumen: ruta, rutaHtml: rutas.has(html) ? html : null })
      continue
    }
    const m = /^informes\/((\d{4}-\d{2}-\d{2})(-revision-profunda)?\.md)$/.exec(ruta)
    if (m) mantenimiento.push({ nombre: m[1], fecha: m[2], tipo: m[3] ? "profunda" : "semanal", ruta })
  }
  calidad.sort((a, b) => b.id.localeCompare(a.id))
  mantenimiento.sort((a, b) => b.nombre.localeCompare(a.nombre))
  const lista = { calidad, mantenimiento }
  guardarCache(clave, lista)
  return lista
}

export async function leerDocumento(ruta: string): Promise<string> {
  if (!RUTA_PERMITIDA.test(ruta)) throw new Error("Ruta de informe no permitida.")
  const clave = `informes:doc:${REPO}:${RAMA}:${ruta}`
  const guardado = leerCache<string>(clave)
  if (guardado !== null) return guardado
  const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${encodeURIComponent(RAMA)}/${ruta}`)
  if (!res.ok) throw errorDeRed(res.status)
  const texto = await res.text()
  guardarCache(clave, texto)
  return texto
}

export function urlEnGithub(ruta: string): string {
  return `https://github.com/${REPO}/blob/${RAMA}/${ruta}`
}

export function fechaLegible(iso: string): string {
  const [a, m, d] = iso.split("-")
  return `${d}-${m}-${a}`
}
