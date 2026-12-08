// Traducción entre el objeto del tablero (DB) y las filas de las tablas cg_*. Sin dependencias del cliente
// de Supabase para poder probarla aparte.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Fila = Record<string, any>
export type DatosGestion = Record<string, any>


const formatoFecha = (iso: string) => new Date(iso).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" })

const hoyISO = () => new Date().toISOString().slice(0, 10)
const nulo = (v: unknown) => (v === "" || v === undefined ? null : v)
const num = (v: unknown) => (v === "" || v == null ? null : Number(v))

/* ---------- Colecciones: DB del tablero <-> filas ---------- */

export interface Coleccion {
  tabla: string
  pk: string[]
  // filas que representan hoy el DB del tablero
  filas(db: DatosGestion): Fila[]
  // solo se insertan, nunca se modifican ni se borran (historial)
  soloAgregar?: boolean
}

export const claveDe = (c: Coleccion, f: Fila) => c.pk.map((k) => String(f[k])).join("|")

export const COLECCIONES: Coleccion[] = [
  {
    tabla: "cg_config",
    pk: ["id"],
    filas: (db) => {
      const c = db.config
      return [
        {
          id: 1,
          inicio_operacion: c.startDate,
          semanas_linea_base: Number(c.baselineWeeks),
          umbral_amarillo_pct: Number(c.yellowPct),
          precio_plan: Number(c.precioPlan || 0),
          pasarela: c.pasarela ?? null,
          umbral_gasto_estrategico: num(c.gastoUmbral),
          dia_reunion: Number(c.meetingDay),
          hora_reunion: c.meetingTime,
          plazo_reportes: c.areaDeadline,
          responsables: c.resp,
          funcionalidades: c.features,
        },
      ]
    },
  },
  {
    tabla: "cg_metas",
    pk: ["kpi_id"],
    filas: (db) => Object.entries(db.metas).map(([kpi_id, meta]) => ({ kpi_id, meta: num(meta) })),
  },
  {
    tabla: "cg_plantillas_informe",
    pk: ["id"],
    filas: (db) => db.templates.map((t: Fila) => ({ id: t.id, nombre: t.name, configuracion: t.cfg })),
  },
  {
    tabla: "cg_programacion_informe",
    pk: ["id"],
    filas: (db) => {
      const s = db.config.schedule
      const plantilla = s.mode === "tpl" && db.templates.some((t: Fila) => t.id === s.template) ? s.template : null
      return [
        {
          id: 1,
          activo: !!s.active,
          dia: Number(s.day),
          hora: s.time || "09:00",
          zona_horaria: s.tz || "America/Santiago",
          destinatarios: s.recipients,
          plantilla_id: plantilla,
          entrega: s.delivery,
          dias_enlace: Number(s.linkDays || 7),
        },
      ]
    },
  },
  {
    tabla: "cg_datos_semana",
    pk: ["semana", "variable"],
    filas: (db) => {
      const out: Fila[] = []
      for (const [semana, vars] of Object.entries<Fila>(db.data)) {
        for (const [variable, valor] of Object.entries(vars)) {
          if (valor == null || valor === "") continue
          out.push({ semana, variable, valor: Number(valor), origen: db.origen?.[semana]?.[variable] === "automatico" ? "automatico" : "manual" })
        }
      }
      return out
    },
  },
  {
    tabla: "cg_controles",
    pk: ["semana", "proceso_id", "item"],
    filas: (db) => {
      const out: Fila[] = []
      for (const [semana, procesos] of Object.entries<Fila>(db.checks)) {
        for (const [proceso_id, items] of Object.entries<boolean[]>(procesos)) {
          items.forEach((cumplido, item) => out.push({ semana, proceso_id, item, cumplido: !!cumplido }))
        }
      }
      return out
    },
  },
  {
    tabla: "cg_reportes_area",
    pk: ["semana", "area"],
    filas: (db) => {
      const out: Fila[] = []
      for (const [semana, areas] of Object.entries<Fila>(db.reports)) {
        for (const [area, r] of Object.entries<Fila>(areas)) {
          out.push({
            semana,
            area,
            logros: nulo(r.wins),
            problemas: nulo(r.problems),
            acciones: nulo(r.actions),
            apoyo: nulo(r.help),
            autoevaluacion: ["good", "warn", "bad"].includes(r.self) ? r.self : "warn",
            enviado_en: r.at || hoyISO(),
          })
        }
      }
      return out
    },
  },
  {
    tabla: "cg_incidentes",
    pk: ["id"],
    filas: (db) =>
      db.incidents.map((i: Fila) => ({
        id: i.id, fecha: i.date, proceso: i.process, area: i.area, descripcion: i.text, critico: !!i.critical, cerrado: !!i.closed,
      })),
  },
  {
    tabla: "cg_tareas",
    pk: ["id"],
    filas: (db) =>
      db.tasks.map((t: Fila) => ({
        id: t.id, titulo: t.title, area: t.area, responsable: nulo(t.owner), prioridad: t.priority, origen: t.origin,
        vence: nulo(t.due), estado: t.status, criterio_cierre: nulo(t.criteria), resultado: nulo(t.result),
        creada: t.created || hoyISO(), cerrada: nulo(t.closedAt),
      })),
  },
  {
    tabla: "cg_decisiones",
    pk: ["id"],
    filas: (db) =>
      db.decisions.map((d: Fila) => ({
        id: d.id, fecha: d.date, decision: d.text, nivel: d.level, kpi_id: nulo(d.kpi), motivo: nulo(d.reason),
        responsable: nulo(d.owner), revisar_el: nulo(d.review),
      })),
  },
  {
    tabla: "cg_actas",
    pk: ["id"],
    filas: (db) =>
      db.actas.map((a: Fila) => ({ id: a.id, fecha: a.date, tipo: a.type, asistentes: a.attendees ?? [], notas: nulo(a.notes) })),
  },
  {
    tabla: "cg_envios",
    pk: ["id"],
    soloAgregar: true,
    filas: (db) =>
      db.reportLog
        .filter((r: Fila) => r.id && r.from && r.to)
        .map((r: Fila) => ({
          id: r.id, tipo: "manual", periodo_inicio: r.from, periodo_fin: r.to, estado: "enviado",
          modo: r.mode, periodo_texto: r.period,
        })),
  },
]

/* ---------- Lectura ---------- */

export function armarDB(t: Record<string, Fila[]>): DatosGestion {
  const db: DatosGestion = { data: {}, origen: {}, checks: {}, reports: {}, metas: {} }

  const cfg = t.cg_config[0]
  const prog = t.cg_programacion_informe[0]
  if (cfg) {
    db.config = {
      startDate: cfg.inicio_operacion,
      baselineWeeks: cfg.semanas_linea_base,
      yellowPct: Number(cfg.umbral_amarillo_pct),
      precioPlan: Number(cfg.precio_plan),
      pasarela: cfg.pasarela ?? "",
      gastoUmbral: cfg.umbral_gasto_estrategico ?? "",
      meetingDay: cfg.dia_reunion,
      meetingTime: cfg.hora_reunion,
      areaDeadline: cfg.plazo_reportes,
      resp: cfg.responsables,
      features: cfg.funcionalidades,
    }
  }
  if (prog) {
    db.config = db.config ?? {}
    db.config.schedule = {
      active: prog.activo,
      day: prog.dia,
      time: String(prog.hora).slice(0, 5),
      tz: prog.zona_horaria,
      recipients: prog.destinatarios ?? [],
      mode: prog.plantilla_id ? "tpl" : "general",
      template: prog.plantilla_id ?? "",
      delivery: prog.entrega,
      linkDays: prog.dias_enlace,
    }
  }
  for (const m of t.cg_metas) db.metas[m.kpi_id] = m.meta == null ? null : Number(m.meta)
  for (const d of t.cg_datos_semana) {
    ;(db.data[d.semana] ??= {})[d.variable] = Number(d.valor)
    ;(db.origen[d.semana] ??= {})[d.variable] = d.origen
  }
  for (const c of t.cg_controles) {
    const proceso = ((db.checks[c.semana] ??= {})[c.proceso_id] ??= [])
    proceso[c.item] = !!c.cumplido
  }
  for (const r of t.cg_reportes_area) {
    ;(db.reports[r.semana] ??= {})[r.area] = {
      wins: r.logros ?? "", problems: r.problemas ?? "", actions: r.acciones ?? "", help: r.apoyo ?? "", self: r.autoevaluacion, at: r.enviado_en,
    }
  }
  db.incidents = t.cg_incidentes.map((i) => ({
    id: i.id, date: i.fecha, process: i.proceso, area: i.area, text: i.descripcion, critical: i.critico, closed: i.cerrado,
  }))
  db.tasks = t.cg_tareas.map((x) => ({
    id: x.id, title: x.titulo, area: x.area, owner: x.responsable ?? "", priority: x.prioridad, origin: x.origen,
    due: x.vence ?? "", status: x.estado, criteria: x.criterio_cierre ?? "", result: x.resultado ?? "",
    created: x.creada, closedAt: x.cerrada ?? null,
  }))
  db.decisions = t.cg_decisiones.map((d) => ({
    id: d.id, date: d.fecha, text: d.decision, level: d.nivel, kpi: d.kpi_id ?? "", reason: d.motivo ?? "",
    owner: d.responsable ?? "", review: d.revisar_el ?? "",
  }))
  db.actas = t.cg_actas.map((a) => ({ id: a.id, date: a.fecha, type: a.tipo, attendees: a.asistentes ?? [], notes: a.notas ?? "" }))
  db.templates = t.cg_plantillas_informe.map((p) => ({ id: p.id, name: p.nombre, cfg: p.configuracion }))
  db.reportLog = t.cg_envios
    .filter((e) => e.tipo === "manual")
    .map((e) => ({ id: e.id, at: formatoFecha(e.creado_en), mode: e.modo ?? "General", period: e.periodo_texto ?? "", from: e.periodo_inicio, to: e.periodo_fin }))
  db.sendLog = t.cg_envios
    .filter((e) => e.tipo === "automatico")
    .map((e) => ({
      at: formatoFecha(e.creado_en), period: `${e.periodo_inicio} al ${e.periodo_fin}`, to: (e.destinatarios ?? []).join(", "),
      status: e.estado === "enviado" ? "Enviado" : e.estado === "error" ? "Error" : "Pendiente", error: e.error ?? "",
    }))
  db.audit = t.cg_correcciones.map((c) => ({
    at: formatoFecha(c.fecha), week: c.semana, field: c.variable,
    from: c.valor_anterior == null ? null : Number(c.valor_anterior), to: c.valor_nuevo == null ? null : Number(c.valor_nuevo),
  }))
  return db
}

