// Modelo del Resumen financiero de PettGo.
//
// IMPORTANTE: todavía no se cobra ningún plan, así que NO hay datos financieros reales. Todo sale de una
// simulación diaria de 182 días (con semilla fija: siempre las mismas cifras) construida a partir de los
// supuestos de abajo. Cuando existan cobros reales, esta es la parte que se reemplaza por datos de verdad.
//
// Modelo: usuarios registrados con plan gratis; una parte convierte a plan pagado (mensual o anual).
// Ingresos = cobros sin IVA (el plan anual se cobra completo al suscribirse; el "ingreso recurrente mensual"
// lo normaliza en 12 cuotas). Egresos = infraestructura por usuario, marketing, otros costos fijos y la
// comisión de la pasarela. Los egresos se tratan sin IVA (el IVA de las compras es crédito fiscal).

export type PeriodoFin = "diario" | "semanal" | "mensual"
export type Comparacion = "semana" | "ayer"

export interface Supuestos {
  usuariosIniciales: number
  altasDia: number
  crecimientoPct: number
  conversionPct: number
  pctAnual: number
  precioMensual: number
  precioAnual: number
  cancelacionPct: number
  costoInfraUsuario: number
  presupuestoMarketing: number
  otrosCostosFijos: number
  comisionPasarelaPct: number
  anomaliaMes: string // "none" o índice 0–5 del bloque de 30 días
  anomaliaMultiplicador: number
}

export const IVA = 1.19
export const DAYS = 182
export const MONTH_OFFSET = DAYS - 6 * 30 // los 6 bloques de 30 días terminan HOY
export const EGR = ["Infraestructura y soporte", "Marketing digital", "Otros costos fijos", "Comisión pasarela"] as const
export const MEDIOS_PAGO = [
  { nombre: "Webpay (Transbank)", share: 0.55, color: "#1e3a8a" },
  { nombre: "Mercado Pago", share: 0.3, color: "#e08a3f" },
  { nombre: "Flow", share: 0.15, color: "#2f6f5e" },
]
export const PASARELAS = [
  { nombre: "Flow", detalle: "2,89% – 3,19% + IVA por cobro" },
  { nombre: "Mercado Pago", detalle: "3,19% + IVA por cobro" },
  { nombre: "Rebill", detalle: "2,80% – 3,50% + IVA · cobros recurrentes, PCI DSS nivel 1" },
  { nombre: "Webpay (Transbank)", detalle: "Tarifa según contrato · Oneclick para cobros recurrentes" },
]

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
const DIAS3 = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const WEEKDAY_FACTOR = [1.05, 1.0, 0.95, 0.95, 1.0, 1.05, 1.1] // Dom..Sáb (registros nuevos)

export const DEFAULTS: Supuestos = {
  usuariosIniciales: 2000,
  altasDia: 20,
  crecimientoPct: 8,
  conversionPct: 3,
  pctAnual: 25,
  precioMensual: 2990,
  precioAnual: 29900,
  cancelacionPct: 6,
  costoInfraUsuario: 12,
  presupuestoMarketing: 90000,
  otrosCostosFijos: 60000,
  comisionPasarelaPct: 3.2,
  anomaliaMes: "3",
  anomaliaMultiplicador: 2.5,
}

export type EscenarioId = "pesimista" | "base" | "optimista"
export const ESCENARIOS: Record<EscenarioId, Supuestos> = {
  base: DEFAULTS,
  optimista: { ...DEFAULTS, altasDia: 24, crecimientoPct: 12, conversionPct: 5, cancelacionPct: 4, anomaliaMes: "none" },
  pesimista: { ...DEFAULTS, altasDia: 14, crecimientoPct: 2, conversionPct: 1, cancelacionPct: 9, anomaliaMultiplicador: 3 },
}
export const NOMBRE_ESCENARIO: Record<EscenarioId, string> = { pesimista: "Pesimista", base: "Base", optimista: "Optimista" }

export interface CampoSupuesto {
  id: keyof Supuestos
  label: string
  step: number
  min?: number
  max?: number
}
export const CAMPOS: CampoSupuesto[] = [
  { id: "usuariosIniciales", label: "Usuarios registrados al inicio", step: 100, min: 0 },
  { id: "altasDia", label: "Registros nuevos por día (al inicio)", step: 1, min: 0 },
  { id: "crecimientoPct", label: "Crecimiento mensual de registros (%)", step: 0.5, min: -50, max: 100 },
  { id: "conversionPct", label: "Conversión de registros nuevos a plan pagado (%)", step: 0.1, min: 0, max: 100 },
  { id: "pctAnual", label: "Suscriptores que eligen plan anual (%)", step: 1, min: 0, max: 100 },
  { id: "precioMensual", label: "Precio plan mensual (CLP, IVA incl.)", step: 10, min: 0 },
  { id: "precioAnual", label: "Precio plan anual (CLP, IVA incl.)", step: 100, min: 0 },
  { id: "cancelacionPct", label: "Cancelación mensual del plan mensual (%)", step: 0.5, min: 0, max: 100 },
  { id: "costoInfraUsuario", label: "Infraestructura por usuario al mes (CLP)", step: 1, min: 0 },
  { id: "presupuestoMarketing", label: "Presupuesto marketing mensual (CLP)", step: 5000, min: 0 },
  { id: "otrosCostosFijos", label: "Otros costos fijos mensuales (CLP)", step: 5000, min: 0 },
  { id: "comisionPasarelaPct", label: "Comisión pasarela (%)", step: 0.1, min: 0, max: 100 },
  { id: "anomaliaMultiplicador", label: "Multiplicador de la desviación de marketing (x)", step: 0.1, min: 0 },
]

// Deja cada supuesto dentro de su rango y reemplaza lo que no sea número por el valor base.
export function normalizarSupuestos(s: Supuestos): Supuestos {
  const salida: Supuestos = { ...s }
  for (const c of CAMPOS) {
    let v = Number(s[c.id])
    if (!Number.isFinite(v)) v = Number(DEFAULTS[c.id])
    if (c.min != null) v = Math.max(c.min, v)
    if (c.max != null) v = Math.min(c.max, v)
    ;(salida[c.id] as number) = v
  }
  if (!/^(none|[0-5])$/.test(String(s.anomaliaMes))) salida.anomaliaMes = DEFAULTS.anomaliaMes
  return salida
}

// ---------- Formato ----------
const _clp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 })
const _nf = new Intl.NumberFormat("es-CL")
export const clp = (n: number) => (Math.round(n) < 0 ? "−" : "") + _clp.format(Math.abs(Math.round(n)))
export const entero = (n: number) => _nf.format(Math.round(n))
export const pct = (n: number) => (n * 100).toFixed(1).replace(".", ",") + "%"
export const pctConSigno = (n: number) => (n >= 0 ? "+" : "−") + (Math.abs(n) * 100).toFixed(1).replace(".", ",") + "%"
export const pp = (n: number) => (Math.abs(n) * 100).toFixed(1).replace(".", ",") + " pp"
export const ppConSigno = (n: number) => (n >= 0 ? "+" : "−") + pp(n)
export const coma = (n: number) => String(n).replace(".", ",")
export function clpCorto(n: number): string {
  if (!Number.isFinite(n)) return "—"
  const a = Math.abs(n)
  const sg = n < 0 ? "−" : ""
  if (a >= 1e6) return sg + "$" + (a / 1e6).toFixed(2).replace(".", ",") + " M"
  if (a >= 1e3) return sg + "$" + (a < 1e5 ? String(Math.round(a / 100) / 10).replace(".", ",") : Math.round(a / 1e3)) + " k"
  return sg + "$" + Math.round(a)
}

// ---------- Fechas ----------
export function fechaBase(hoy: Date = new Date()): Date {
  return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
}
const fechaDelIndice = (ref: Date, i: number) => new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - (DAYS - 1 - i))
const fDia = (d: Date) => d.getDate() + " " + MESES[d.getMonth()]
const fRango = (a: Date, b: Date) => (a.getMonth() === b.getMonth() ? a.getDate() + "–" + b.getDate() + " " + MESES[b.getMonth()] : fDia(a) + "–" + fDia(b))
const fLargo = (d: Date) => DIAS3[d.getDay()] + " " + fDia(d)

export function etiquetaMesDesviacion(ref: Date, m: number): string {
  return "Mes " + (m + 1) + " · " + fRango(fechaDelIndice(ref, MONTH_OFFSET + m * 30), fechaDelIndice(ref, MONTH_OFFSET + m * 30 + 29))
}

// ---------- Simulación diaria ----------
function mulberry32(seed: number) {
  let t = seed >>> 0
  return function () {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export interface Dia {
  i: number
  fecha: Date
  wd: number
  registros: number
  nuevos: number
  bajas: number
  U: number
  M: number
  A: number
  cobros: number
  ingresos: number
  ingresosM: number
  ingresosA: number
  egresos: Record<(typeof EGR)[number], number>
  totalEgresoDia: number
  mrr: number
}

// extra = días adicionales después de hoy (para la proyección)
export function simular(s: Supuestos, ref: Date, extra = 0): Dia[] {
  const N = DAYS + extra
  const rnd = mulberry32(20261103)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
  const poisson = (l: number) => {
    if (!(l > 0)) return 0
    if (l > 40) return Math.max(0, Math.round(l + Math.sqrt(l) * gauss()))
    const L = Math.exp(-l)
    let k = 0
    let p = 1
    do {
      k++
      p *= rnd()
    } while (p > L)
    return k - 1
  }
  const g = s.crecimientoPct / 100
  const c = s.conversionPct / 100
  const a = Math.min(1, Math.max(0, s.pctAnual / 100))
  const churnD = 1 - Math.pow(1 - s.cancelacionPct / 100, 1 / 30)
  const anomMonth = s.anomaliaMes === "none" ? -1 : Number(s.anomaliaMes)
  const anomStart = MONTH_OFFSET + anomMonth * 30 + 10
  const anomEnd = MONTH_OFFSET + anomMonth * 30 + 17
  const marketingDia = s.presupuestoMarketing / 30
  const fijosDia = s.otrosCostosFijos / 30
  let U = Math.round(s.usuariosIniciales)
  let M = Math.round(U * c * (1 - a))
  let A = Math.round(U * c * a)
  const dias: Dia[] = []
  for (let i = 0; i < N; i++) {
    const fecha = fechaDelIndice(ref, i)
    const wd = fecha.getDay()
    const registros = poisson(s.altasDia * Math.pow(1 + g, i / 30) * WEEKDAY_FACTOR[wd] * (1 + 0.08 * Math.sin(i / 5 + 1.3)))
    const nuevosA = poisson(registros * c * a)
    const nuevosM = poisson(registros * c * (1 - a))
    const nuevos = nuevosA + nuevosM
    const bajas = Math.min(M, poisson(M * churnD))
    M += nuevosM - bajas
    A += nuevosA
    U += registros
    const cobrosM = Math.round(poisson(M / 30) * s.precioMensual)
    const cobrosA = Math.round(nuevosA * s.precioAnual)
    const ingresosM = Math.round(cobrosM / IVA)
    const ingresosA = Math.round(cobrosA / IVA)
    const cobros = cobrosM + cobrosA
    const ingresos = ingresosM + ingresosA
    const marketing = i >= anomStart && i < anomEnd ? Math.round(marketingDia * s.anomaliaMultiplicador) : Math.round(marketingDia)
    const egresos = {
      "Infraestructura y soporte": Math.round((U * s.costoInfraUsuario) / 30),
      "Marketing digital": marketing,
      "Otros costos fijos": Math.round(fijosDia),
      "Comisión pasarela": Math.round((cobros * s.comisionPasarelaPct) / 100),
    }
    const totalEgresoDia = EGR.reduce((t, k) => t + egresos[k], 0)
    const mrr = Math.round((M * s.precioMensual + (A * s.precioAnual) / 12) / IVA)
    dias.push({ i, fecha, wd, registros, nuevos, bajas, U, M, A, cobros, ingresos, ingresosM, ingresosA, egresos, totalEgresoDia, mrr })
  }
  return dias
}

export function proyectarCaja(s: Supuestos, ref: Date, horizontes: number[]): Record<number, number> {
  const max = Math.max(...horizontes)
  const dias = simular(s, ref, max)
  let acum = 0
  const salida: Record<number, number> = {}
  for (let h = 1; h <= max; h++) {
    const d = dias[DAYS - 1 + h]
    acum += d.ingresos - d.totalEgresoDia
    if (horizontes.includes(h)) salida[h] = acum
  }
  return salida
}

export interface Rango {
  egresos: Record<(typeof EGR)[number], number>
  totalIngresos: number
  totalEgresos: number
  balance: number
  cobros: number
  ingresosM: number
  ingresosA: number
  registros: number
  nuevos: number
  bajas: number
  usuarios: number
  subM: number
  subA: number
  subs: number
  conv: number
  mrr: number
}

export function sumarRango(dias: Dia[], inicio: number, fin: number): Rango {
  const sl = dias.slice(Math.max(0, inicio), fin)
  const suma = (f: (d: Dia) => number) => sl.reduce((t, d) => t + f(d), 0)
  const egresos = Object.fromEntries(EGR.map((k) => [k, suma((d) => d.egresos[k])])) as Rango["egresos"]
  const totalIngresos = suma((d) => d.ingresos)
  const totalEgresos = EGR.reduce((t, k) => t + egresos[k], 0)
  const ult = sl[sl.length - 1]
  return {
    egresos,
    totalIngresos,
    totalEgresos,
    balance: totalIngresos - totalEgresos,
    cobros: suma((d) => d.cobros),
    ingresosM: suma((d) => d.ingresosM),
    ingresosA: suma((d) => d.ingresosA),
    registros: suma((d) => d.registros),
    nuevos: suma((d) => d.nuevos),
    bajas: suma((d) => d.bajas),
    usuarios: ult.U,
    subM: ult.M,
    subA: ult.A,
    subs: ult.M + ult.A,
    conv: (ult.M + ult.A) / ult.U,
    mrr: ult.mrr,
  }
}

export interface Equilibrio {
  subsReq: number
  convMin: number
  ingresoReq: number
  aporte: number // lo que aporta cada suscriptor al mes (sin IVA y descontada la comisión)
  fijos: number
}

// Suscriptores necesarios para cubrir todos los costos del mes con U usuarios registrados.
export function equilibrio(s: Supuestos, U: number): Equilibrio {
  const a = Math.min(1, Math.max(0, s.pctAnual / 100))
  const com = s.comisionPasarelaPct / 100
  const cm = s.precioMensual / IVA - s.precioMensual * com
  const ca = s.precioAnual / 12 / IVA - (s.precioAnual / 12) * com
  const aporte = (1 - a) * cm + a * ca
  const fijos = s.presupuestoMarketing + s.otrosCostosFijos + s.costoInfraUsuario * U
  if (aporte <= 0 || U <= 0) return { subsReq: NaN, convMin: NaN, ingresoReq: NaN, aporte, fijos }
  const subsReq = fijos / aporte
  const ingresoReq = subsReq * ((1 - a) * (s.precioMensual / IVA) + a * (s.precioAnual / 12 / IVA))
  return { subsReq, convMin: subsReq / U, ingresoReq, aporte, fijos }
}

export interface Riesgo {
  titulo: string
}

function detectarRiesgos(dias: Dia[], tam: number, etiqueta: (b: number) => string, s: Supuestos, ultimos: number, offset: number): Riesgo[] {
  const riesgos: Riesgo[] = []
  const nBloques = Math.floor((DAYS - offset) / tam)
  const presupuesto = (s.presupuestoMarketing / 30) * tam
  for (let b = Math.max(0, nBloques - ultimos); b < nBloques; b++) {
    const r = sumarRango(dias, offset + b * tam, offset + (b + 1) * tam)
    const gasto = r.egresos["Marketing digital"]
    const desv = presupuesto > 0 ? (gasto - presupuesto) / presupuesto : 0
    if (desv > 0.3) riesgos.push({ titulo: `${etiqueta(b)}: marketing ${pct(desv)} sobre presupuesto (presupuesto ${clp(presupuesto)}, gasto ${clp(gasto)})` })
  }
  return riesgos
}

const variacion = (actual: number, previo: number) => (previo !== 0 ? (actual - previo) / Math.abs(previo) : actual > 0 ? 1 : 0)

export interface Resumen {
  s: Supuestos
  periodo: PeriodoFin
  kpi: Rango
  kpiLabel: string
  periodoLargo: string
  periodoIntro: string
  etiquetas: string[]
  titulos: string[]
  subGrafico: string
  ingresos: number[]
  egresos: number[]
  subM: number[]
  subA: number[]
  nuevos: number[]
  bajas: number[]
  subTotal: number[]
  ventana: Rango
  ventanaTexto: string
  riesgos: Riesgo[]
  presupuesto: number[]
  prevLabel: string
  prevTexto: string
  rangoTexto: string
  eq: Equilibrio
  deltas: { ingresos: number; egresos: number; balance: number; mrr: number; usuarios: number; subs: number; conv: number; registros: number }
  iva: { bruto: number; neto: number; monto: number }
  proyeccion: Record<number, number>
}

export function calcularResumen(s: Supuestos, periodo: PeriodoFin, comparar: Comparacion, ref: Date): Resumen {
  const dias = simular(s, ref, 0)
  const diasPlan = simular({ ...s, anomaliaMes: "none" }, ref, 0) // plan: todo según lo presupuestado
  const hoy = dias[dias.length - 1].fecha
  const bloques = (tam: number, offset: number) => {
    const out: { a: number; b: number }[] = []
    for (let k = 0; offset + (k + 1) * tam <= dias.length; k++) out.push({ a: offset + k * tam, b: offset + (k + 1) * tam })
    return out
  }
  const ini = (x: { a: number }) => dias[x.a].fecha
  const fin = (x: { b: number }) => dias[x.b - 1].fecha
  const etiquetaFin = (x: { b: number }) => `${fin(x).getDate()} ${MESES[fin(x).getMonth()]}`
  const foto = (x: { b: number }) => dias[x.b - 1]

  let r: Omit<Resumen, "s" | "periodo" | "eq" | "deltas" | "iva" | "proyeccion">
  let prevRango: Rango

  if (periodo === "diario") {
    const dd = dias.slice(-14)
    const idxCmp = comparar === "ayer" ? dias.length - 2 : dias.length - 8
    prevRango = sumarRango(dias, idxCmp, idxCmp + 1)
    r = {
      kpi: sumarRango(dias, dias.length - 1, dias.length),
      kpiLabel: "Hoy",
      periodoLargo: "Hoy (" + fLargo(hoy) + ")",
      periodoIntro: "Hoy (" + fLargo(hoy) + ")",
      etiquetas: dd.map((d) => `${DIAS3[d.fecha.getDay()]} ${d.fecha.getDate()}`),
      titulos: dd.map((d) => fLargo(d.fecha)),
      subGrafico: "Últimos 14 días",
      ingresos: dd.map((d) => d.ingresos),
      egresos: dd.map((d) => d.totalEgresoDia),
      subM: dd.map((d) => d.M),
      subA: dd.map((d) => d.A),
      nuevos: dd.map((d) => d.nuevos),
      bajas: dd.map((d) => d.bajas),
      subTotal: dd.map((d) => d.M + d.A),
      ventana: sumarRango(dias, dias.length - 14, dias.length),
      ventanaTexto: "Últimos 14 días",
      riesgos: detectarRiesgos(
        dias,
        1,
        (b) => {
          const hace = dias.length - 1 - b
          return hace === 0 ? "Hoy" : hace === 1 ? "Ayer" : "Hace " + hace + " días"
        },
        s,
        14,
        0,
      ),
      presupuesto: diasPlan.slice(-14).map((d) => d.totalEgresoDia),
      prevLabel: comparar === "ayer" ? "vs. ayer" : "vs. hace 7 días",
      prevTexto: comparar === "ayer" ? "ayer" : "el mismo día de la semana anterior",
      rangoTexto: fLargo(hoy) + "  ·  comparado con " + fLargo(dias[idxCmp].fecha),
    }
  } else if (periodo === "semanal") {
    const bl = bloques(7, 0)
    const sem = bl.map((x) => sumarRango(dias, x.a, x.b))
    const ult = bl.slice(-12)
    const cur = bl[bl.length - 1]
    const prv = bl[bl.length - 2]
    const rango = fRango(ini(cur), fin(cur))
    prevRango = sem[sem.length - 2]
    r = {
      kpi: sem[sem.length - 1],
      kpiLabel: "7 días",
      periodoLargo: "Últimos 7 días (" + rango + ")",
      periodoIntro: "En los últimos 7 días (" + rango + ")",
      etiquetas: ult.map(etiquetaFin),
      titulos: ult.map((x) => fRango(ini(x), fin(x))),
      subGrafico: "Cada barra = 7 días, hasta la fecha indicada",
      ingresos: sem.slice(-12).map((w) => w.totalIngresos),
      egresos: sem.slice(-12).map((w) => w.totalEgresos),
      subM: ult.map((x) => foto(x).M),
      subA: ult.map((x) => foto(x).A),
      nuevos: ult.map((x) => sumarRango(dias, x.a, x.b).nuevos),
      bajas: ult.map((x) => sumarRango(dias, x.a, x.b).bajas),
      subTotal: ult.map((x) => foto(x).M + foto(x).A),
      ventana: sumarRango(dias, ult[0].a, dias.length),
      ventanaTexto: "Últimas 12 semanas",
      riesgos: detectarRiesgos(dias, 7, (b) => "Semana " + fRango(dias[b * 7].fecha, dias[b * 7 + 6].fecha), s, 12, 0),
      presupuesto: ult.map((x) => sumarRango(diasPlan, x.a, x.b).totalEgresos),
      prevLabel: "vs. semana anterior",
      prevTexto: "la semana anterior",
      rangoTexto: rango + "  ·  comparado con " + fRango(ini(prv), fin(prv)),
    }
  } else {
    const bl = bloques(30, MONTH_OFFSET)
    const meses = bl.map((x) => sumarRango(dias, x.a, x.b))
    const cur = bl[bl.length - 1]
    const prv = bl[bl.length - 2]
    const rango = fRango(ini(cur), fin(cur))
    prevRango = meses[meses.length - 2]
    r = {
      kpi: meses[meses.length - 1],
      kpiLabel: "30 días",
      periodoLargo: "Últimos 30 días (" + rango + ")",
      periodoIntro: "En los últimos 30 días (" + rango + ")",
      etiquetas: bl.map(etiquetaFin),
      titulos: bl.map((x) => fRango(ini(x), fin(x))),
      subGrafico: "Cada barra = 30 días, hasta la fecha indicada",
      ingresos: meses.map((m) => m.totalIngresos),
      egresos: meses.map((m) => m.totalEgresos),
      subM: bl.map((x) => foto(x).M),
      subA: bl.map((x) => foto(x).A),
      nuevos: bl.map((x) => sumarRango(dias, x.a, x.b).nuevos),
      bajas: bl.map((x) => sumarRango(dias, x.a, x.b).bajas),
      subTotal: bl.map((x) => foto(x).M + foto(x).A),
      ventana: sumarRango(dias, bl[0].a, dias.length),
      ventanaTexto: "Últimos 6 meses",
      riesgos: detectarRiesgos(
        dias,
        30,
        (b) => "Período " + fRango(dias[MONTH_OFFSET + b * 30].fecha, dias[MONTH_OFFSET + b * 30 + 29].fecha),
        s,
        6,
        MONTH_OFFSET,
      ),
      presupuesto: bl.map((x) => sumarRango(diasPlan, x.a, x.b).totalEgresos),
      prevLabel: "vs. mes anterior",
      prevTexto: "el mes anterior",
      rangoTexto: rango + "  ·  comparado con " + fRango(ini(prv), fin(prv)),
    }
  }

  const k = r.kpi
  const eq = equilibrio(s, k.usuarios)
  if (Number.isFinite(eq.convMin) && k.conv < eq.convMin) {
    r.riesgos.push({ titulo: `Conversión (${pct(k.conv)}) bajo el mínimo necesario (${pct(eq.convMin)}) para cubrir los costos` })
  }
  const deltas = {
    ingresos: variacion(k.totalIngresos, prevRango.totalIngresos),
    egresos: variacion(k.totalEgresos, prevRango.totalEgresos),
    balance: variacion(k.balance, prevRango.balance),
    mrr: variacion(k.mrr, prevRango.mrr),
    usuarios: variacion(k.usuarios, prevRango.usuarios),
    subs: variacion(k.subs, prevRango.subs),
    conv: k.conv - prevRango.conv, // en puntos porcentuales
    registros: variacion(k.registros, prevRango.registros),
  }
  const iva = { bruto: k.cobros, neto: k.totalIngresos, monto: k.cobros - k.totalIngresos }
  return { ...r, s, periodo, eq, deltas, iva, proyeccion: proyectarCaja(s, ref, [30, 60, 90]) }
}

// ---------- Escenarios y sensibilidad ----------
export interface ResumenEscenario {
  usuarios: number
  subs: number
  mrr: number
  ing30: number
  bal30: number
  bal180: number
  subsReq: number
  proy90: number
}

export function resumenDeEscenario(sc: Supuestos, ref: Date): ResumenEscenario {
  const dias = simular(sc, ref, 0)
  const ult30 = sumarRango(dias, MONTH_OFFSET + 150, MONTH_OFFSET + 180)
  const total = sumarRango(dias, MONTH_OFFSET, MONTH_OFFSET + 180)
  const eq = equilibrio(sc, ult30.usuarios)
  return {
    usuarios: ult30.usuarios,
    subs: ult30.subs,
    mrr: ult30.mrr,
    ing30: ult30.totalIngresos,
    bal30: ult30.balance,
    bal180: total.balance,
    subsReq: eq.subsReq,
    proy90: proyectarCaja(sc, ref, [90])[90],
  }
}

export function descripcionEscenario(id: EscenarioId): string {
  const sc = ESCENARIOS[id]
  if (id === "base") return "Caso de referencia del plan."
  const inicio = id === "optimista" ? "Más registros y mejor conversión" : "Pocos registros y baja conversión"
  const desv = sc.anomaliaMes === "none" ? "sin sobregasto de marketing" : "con un sobregasto fuerte de marketing (×" + coma(sc.anomaliaMultiplicador) + ")"
  return `${inicio}: ${coma(sc.conversionPct)} de cada 100 usuarios pasan al plan pagado, ${coma(sc.cancelacionPct)}% de cancelación mensual, ${sc.altasDia} registros por día al inicio y ${desv}.`
}

export interface FilaSensibilidad {
  nombre: string
  valores: { texto: string; subs: number }[]
}

// Un parámetro a la vez: cuántos suscriptores se necesitan para cubrir los costos del mes con U usuarios.
export function sensibilidad(s: Supuestos, U: number): { filas: FilaSensibilidad[]; balances: { conv: number; subs: number; balance: number }[]; base: Equilibrio } {
  const req = (sc: Supuestos) => {
    const b = equilibrio(sc, U)
    return Number.isFinite(b.subsReq) ? Math.ceil(b.subsReq) : NaN
  }
  const base = equilibrio(s, U)
  const conPrecio = (d: number): Supuestos => {
    const p = Math.max(0, s.precioMensual + d)
    return { ...s, precioMensual: p, precioAnual: s.precioMensual > 0 ? (s.precioAnual * p) / s.precioMensual : s.precioAnual }
  }
  const anualAlto = Math.min(100, s.pctAnual * 2 || 50)
  const filas: FilaSensibilidad[] = [
    { nombre: "Precio plan mensual", valores: [-500, 0, 500].map((d) => ({ texto: clp(Math.max(0, s.precioMensual + d)), subs: req(conPrecio(d)) })) },
    { nombre: "Presupuesto de marketing", valores: [0.8, 1, 1.5].map((f) => ({ texto: clp(s.presupuestoMarketing * f), subs: req({ ...s, presupuestoMarketing: s.presupuestoMarketing * f }) })) },
    { nombre: "Suscriptores en plan anual", valores: [0, s.pctAnual, anualAlto].map((v) => ({ texto: coma(v) + "%", subs: req({ ...s, pctAnual: v }) })) },
    { nombre: "Comisión pasarela", valores: [2.8, s.comisionPasarelaPct, 3.5].map((v) => ({ texto: coma(v) + "%", subs: req({ ...s, comisionPasarelaPct: v }) })) },
  ]
  const balances = [1, 3, 5].map((c) => {
    const subs = Math.round((c / 100) * U)
    return { conv: c, subs, balance: subs * base.aporte - base.fijos }
  })
  return { filas, balances, base }
}

// ---------- Análisis automático (sin IA): redacta el diagnóstico con reglas ----------
export function analisisFinanciero(r: Resumen): string {
  const k = r.kpi
  const d = r.deltas
  const margen = k.totalIngresos > 0 ? k.balance / k.totalIngresos : 0
  const p1 = `${r.periodoIntro} los ingresos ${d.ingresos >= 0 ? "crecieron" : "cayeron"} ${pct(Math.abs(d.ingresos))} en comparación con ${r.prevTexto}, hasta ${clp(k.totalIngresos)} (sin IVA). Los egresos fueron ${clp(k.totalEgresos)} (${pctConSigno(d.egresos)}) y el balance de ${clp(k.balance)} equivale a un margen de ${pct(margen)} sobre los ingresos.`
  const p1b = `Hay ${entero(k.usuarios)} usuarios registrados, ${entero(k.subs)} de ellos con plan pagado (${pct(k.conv)} de conversión), y los ingresos recurrentes mensuales llegan a ${clp(k.mrr)}.`
  const mk = r.riesgos.filter((x) => x.titulo.includes("marketing"))
  const cv = r.riesgos.filter((x) => x.titulo.startsWith("Conversión"))
  let p2: string
  let p3: string
  if (mk.length) {
    p2 = `El riesgo más relevante es una desviación del gasto en marketing: ${mk[mk.length - 1].titulo.toLowerCase()}.`
    p3 = "Se recomienda fijar un tope semanal de gasto publicitario y revisar cada semana cuántos registros y suscriptores nuevos genera antes de aumentar la inversión."
  } else if (cv.length) {
    p2 = `La conversión a plan pagado está bajo el mínimo necesario para cubrir los costos (${pct(r.eq.convMin)}), es decir, hacen falta unos ${entero(r.eq.subsReq)} suscriptores y hoy hay ${entero(k.subs)}.`
    p3 = "Conviene reforzar el paso del plan gratis al plan pagado y promover el plan anual, que adelanta caja, antes de invertir más en publicidad."
  } else if (d.ingresos < 0) {
    p2 = "No hay desviaciones de presupuesto, pero los ingresos van a la baja frente al período de comparación."
    p3 = "Conviene revisar las cancelaciones del plan mensual y la conversión desde el plan gratis antes de sumar costos."
  } else if (d.egresos > d.ingresos) {
    p2 = "No hay desviaciones de presupuesto, pero los egresos crecen más rápido que los ingresos y presionan el margen."
    p3 = "Conviene revisar el costo de infraestructura por usuario y la comisión de la pasarela de pago."
  } else {
    p2 = "No se detectan desviaciones de gasto relevantes en esta ventana."
    p3 = "Con esta tendencia conviene vigilar la cancelación del plan mensual y promover el plan anual antes de escalar la publicidad."
  }
  return `${p1} ${p1b} ${p2} ${p3} Si se mantiene la tendencia, el flujo neto proyectado a 90 días es de ${clp(r.proyeccion[90])}.`
}

// ---------- CSV con la serie diaria ----------
export function csvDiario(s: Supuestos, ref: Date): string {
  const dias = simular(s, ref, 0)
  const slug = (t: string) => t.replace(/\s+/g, "_")
  const iso = (d: Date) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
  const filas: (string | number)[][] = [
    [
      "fecha", "dia", "registros_nuevos", "suscriptores_nuevos", "cancelaciones", "usuarios_registrados", "suscriptores_mensual", "suscriptores_anual",
      "suscriptores_total", "cobros_brutos", "ingresos_plan_mensual", "ingresos_plan_anual", "ingresos_netos", ...EGR.map((c) => "egreso_" + slug(c)),
      "egreso_total", "balance", "ingresos_recurrentes_mensuales",
    ],
  ]
  for (const d of dias) {
    filas.push([
      iso(d.fecha), DIAS3[d.wd], d.registros, d.nuevos, d.bajas, d.U, d.M, d.A, d.M + d.A, d.cobros, d.ingresosM, d.ingresosA, d.ingresos,
      ...EGR.map((c) => d.egresos[c]), d.totalEgresoDia, d.ingresos - d.totalEgresoDia, d.mrr,
    ])
  }
  return "﻿" + filas.map((f) => f.join(";")).join("\r\n")
}
