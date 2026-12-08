// Capa de datos del tablero de control de gestión.
// El tablero trabaja con un objeto en memoria (DB) y llama a save() después de cada cambio. Aquí se
// traduce ese objeto a las tablas cg_* de Supabase y se guardan SOLO las filas que cambiaron, así dos
// administradores que editan filas distintas no se pisan.
import { supabase } from "../supabase"

import type { DatosGestion } from "./mapeo"
import { COLECCIONES, armarDB, claveDe, type Fila } from "./mapeo"

export type { DatosGestion }

export interface AlmacenGestion {
  load(): DatosGestion | null
  save(db: DatosGestion): boolean
  recalcular?(): Promise<{ data: DatosGestion; origen: DatosGestion; audit: unknown[] }>
  flush(): Promise<void>
  alError(fn: (mensaje: string) => void): void
}

const PAGINA = 1000

async function leerTodo(tabla: string, orden?: string): Promise<Fila[]> {
  const filas: Fila[] = []
  for (let desde = 0; ; desde += PAGINA) {
    let q = supabase.from(tabla).select("*").range(desde, desde + PAGINA - 1)
    if (orden) q = q.order(orden, { ascending: true })
    const { data, error } = await q
    if (error) throw new Error(`${tabla}: ${error.message}`)
    filas.push(...(data ?? []))
    if (!data || data.length < PAGINA) break
  }
  return filas
}

const TABLAS_LECTURA: [string, string?][] = [
  ["cg_config"], ["cg_programacion_informe"], ["cg_metas"], ["cg_datos_semana", "semana"], ["cg_controles", "semana"],
  ["cg_reportes_area", "semana"], ["cg_incidentes", "fecha"], ["cg_tareas", "creada"], ["cg_decisiones", "fecha"],
  ["cg_actas", "fecha"], ["cg_plantillas_informe", "creada_en"], ["cg_envios", "creado_en"], ["cg_correcciones", "fecha"],
]

async function leerTablas(): Promise<DatosGestion> {
  const resultados = await Promise.all(TABLAS_LECTURA.map(([tabla, orden]) => leerTodo(tabla, orden)))
  const t: Record<string, Fila[]> = {}
  TABLAS_LECTURA.forEach(([tabla], i) => (t[tabla] = resultados[i]))
  return armarDB(t)
}

/* ---------- Almacén ---------- */

function instantanea(db: DatosGestion): Map<string, Map<string, string>> {
  const snap = new Map<string, Map<string, string>>()
  for (const c of COLECCIONES) {
    const m = new Map<string, string>()
    try {
      for (const f of c.filas(db)) m.set(claveDe(c, f), JSON.stringify(f))
    } catch {
      /* falta configuración o programación: se creará con el primer guardado */
    }
    snap.set(c.tabla, m)
  }
  return snap
}

function lunesHaceSemanas(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// Actualiza los datos calculados desde la plataforma (cg_actualizar) y devuelve lo que quedó guardado.
async function actualizarDesdePlataforma(desde: string) {
  const { error } = await supabase.rpc("cg_actualizar", { p_desde: desde })
  if (error) throw new Error(error.message)
}

export async function crearAlmacenSupabase(): Promise<{ db: DatosGestion; almacen: AlmacenGestion }> {
  let db = await leerTablas()
  // Calcula los datos que la plataforma ya registra, desde el inicio de la operación (o 8 semanas atrás la primera vez).
  let inicio: string = db.config?.startDate ?? lunesHaceSemanas(8)
  try {
    await actualizarDesdePlataforma(inicio)
    db = await leerTablas()
  } catch {
    /* el tablero funciona igual con lo que ya está guardado */
  }
  const guardado = instantanea(db)
  let actual: DatosGestion | null = null
  let temporizador: ReturnType<typeof setTimeout> | null = null
  let cola: Promise<void> = Promise.resolve()
  let avisar: (m: string) => void = () => {}

  async function persistir(snapshotDB: DatosGestion) {
    const ahora = instantanea(snapshotDB)
    // Se respeta el orden por las claves foráneas: plantillas -> programación; los borrados al final.
    for (const c of COLECCIONES) {
      const previo = guardado.get(c.tabla) ?? new Map<string, string>()
      const nuevo = ahora.get(c.tabla)!
      const filas = c.filas(snapshotDB)
      const cambiadas = filas.filter((f) => previo.get(claveDe(c, f)) !== nuevo.get(claveDe(c, f)))
      const marca = new Date().toISOString()
      for (let i = 0; i < cambiadas.length; i += 200) {
        const lote = cambiadas.slice(i, i + 200).map((f) =>
          c.tabla === "cg_datos_semana" || c.tabla === "cg_config" || c.tabla === "cg_metas" || c.tabla === "cg_programacion_informe"
            ? { ...f, actualizado_en: marca }
            : f,
        )
        const { error } = await supabase.from(c.tabla).upsert(lote, { onConflict: c.pk.join(","), ignoreDuplicates: c.soloAgregar })
        if (error) throw new Error(`${c.tabla}: ${error.message}`)
      }
      // lo que se guardó bien pasa a ser el estado de referencia
      const confirmado = new Map(previo)
      for (const f of cambiadas) confirmado.set(claveDe(c, f), nuevo.get(claveDe(c, f))!)
      guardado.set(c.tabla, confirmado)
    }
    for (const c of COLECCIONES) {
      if (c.soloAgregar) continue
      const previo = guardado.get(c.tabla)!
      const nuevo = ahora.get(c.tabla)!
      const borrar = [...previo.keys()].filter((k) => !nuevo.has(k))
      for (const k of borrar) {
        const partes = k.split("|")
        let q = supabase.from(c.tabla).delete()
        c.pk.forEach((col, i) => (q = q.eq(col, partes[i])))
        const { error } = await q
        if (error) throw new Error(`${c.tabla}: ${error.message}`)
        previo.delete(k)
      }
    }
  }

  function programar() {
    if (temporizador) clearTimeout(temporizador)
    temporizador = setTimeout(() => void vaciar(), 400)
  }

  function vaciar(): Promise<void> {
    if (temporizador) {
      clearTimeout(temporizador)
      temporizador = null
    }
    if (!actual) return cola
    const copia = JSON.parse(JSON.stringify(actual)) as DatosGestion
    actual = null
    cola = cola
      .then(() => persistir(copia))
      .catch((err) => {
        avisar(`No se pudo guardar en la base de datos: ${err instanceof Error ? err.message : "error desconocido"}`)
        // se reintenta con el próximo cambio: lo no confirmado sigue distinto del estado guardado
        actual = actual ?? copia
      })
    return cola
  }

  const almacen: AlmacenGestion = {
    load: () => db,
    save(nuevo) {
      actual = nuevo
      if (nuevo.config?.startDate) inicio = nuevo.config.startDate
      programar()
      return true
    },
    async recalcular() {
      await vaciar()
      await actualizarDesdePlataforma(inicio)
      const fresco = await leerTablas()
      // Solo se reemplazan los datos semanales y las correcciones; el resto sigue como lo tiene el tablero.
      const snap = guardado.get("cg_datos_semana") ?? new Map<string, string>()
      snap.clear()
      for (const f of COLECCIONES.find((c) => c.tabla === "cg_datos_semana")!.filas(fresco)) {
        snap.set(claveDe(COLECCIONES.find((c) => c.tabla === "cg_datos_semana")!, f), JSON.stringify(f))
      }
      guardado.set("cg_datos_semana", snap)
      return { data: fresco.data, origen: fresco.origen, audit: fresco.audit }
    },
    flush: () => vaciar(),
    alError(fn) {
      avisar = fn
    },
  }
  return { db, almacen }
}

// Almacén de ejemplo: todo en memoria, nada se escribe en Supabase.
export function crearAlmacenEjemplo(): AlmacenGestion {
  return {
    load: () => null,
    save: () => true,
    flush: () => Promise.resolve(),
    alError: () => {},
  }
}
