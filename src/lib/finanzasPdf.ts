import { jsPDF } from "jspdf"
import { textoParaPdf } from "./markdownLite"
import { clp, entero, MEDIOS_PAGO, pct, pctConSigno, pp, ppConSigno, type Resumen } from "./finanzasModelo"

type Color = [number, number, number]
const C = {
  navy: [11, 42, 91] as Color,
  blue: [31, 78, 158] as Color,
  mid: [91, 141, 239] as Color,
  pale: [157, 184, 230] as Color,
  light: [232, 240, 251] as Color,
  line: [214, 224, 240] as Color,
  ink: [30, 41, 59] as Color,
  soft: [100, 116, 139] as Color,
  up: [31, 138, 76] as Color,
  down: [211, 47, 47] as Color,
  white: [255, 255, 255] as Color,
}

function compacto(n: number): string {
  const a = Math.abs(n)
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace(".", ",") + " M"
  if (a >= 1e3) return Math.round(n / 1e3) + " k"
  return String(Math.round(n))
}
function maximoRedondo(v: number): number {
  if (v <= 0) return 1
  const e = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / e
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e
}

// Expediente financiero en PDF (formato ejecutivo). Todas las cifras son simuladas y el documento lo dice.
export function construirExpedienteFinanciero(r: Resumen, escenario: string, analisis: string): jsPDF {
  const W = 210
  const M = 14
  const CW = W - 2 * M
  const BOTTOM = 283
  const doc = new jsPDF({ unit: "mm", format: "a4" })
  const T = (t: string) => textoParaPdf(t)
  const relleno = (c: Color) => doc.setFillColor(c[0], c[1], c[2])
  const tinta = (c: Color) => doc.setTextColor(c[0], c[1], c[2])
  const trazo = (c: Color) => doc.setDrawColor(c[0], c[1], c[2])
  const fuente = (size: number, estilo: "normal" | "bold" = "normal") => {
    doc.setFont("helvetica", estilo)
    doc.setFontSize(size)
  }
  const texto = (t: string, x: number, y: number, opts?: { align?: "left" | "right" | "center" }) => doc.text(T(t), x, y, opts)
  const cadencia = r.periodo
  const k = r.kpi
  doc.setProperties({ title: "Expediente Financiero — PettGo", author: "PettGo" })

  // --- Encabezado ---
  relleno(C.navy)
  doc.rect(0, 0, W, 40, "F")
  relleno(C.mid)
  doc.rect(0, 40, W, 1.6, "F")
  fuente(10, "bold")
  tinta(C.pale)
  texto("PettGo  ·  Finanzas", M, 13)
  fuente(23, "bold")
  tinta(C.white)
  texto("Expediente Financiero", M, 26)
  fuente(9)
  tinta(C.pale)
  texto("Resumen de suscripciones, ingresos, egresos y proyección  ·  Datos simulados (aún no se cobra ningún plan)", M, 33.5)
  fuente(12, "bold")
  tinta(C.white)
  texto("Reporte " + cadencia, W - M, 13, { align: "right" })
  fuente(9)
  tinta(C.pale)
  texto("Período: " + r.periodoLargo, W - M, 19.5, { align: "right" })
  texto("Escenario: " + escenario + "  ·  Generado: " + new Date().toLocaleString("es-CL"), W - M, 25, { align: "right" })
  let y = 49

  const titulo = (t: string, x: number, top: number) => {
    relleno(C.blue)
    doc.rect(x, top, 1.1, 4.6, "F")
    fuente(10.5, "bold")
    tinta(C.navy)
    texto(t, x + 3, top + 3.6)
    return top + 8
  }
  const panel = (x: number, yy: number, w: number, h: number) => {
    relleno(C.white)
    trazo(C.line)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, yy, w, h, 2.5, 2.5, "FD")
  }
  const asegurar = (h: number) => {
    if (y + h > BOTTOM) {
      doc.addPage()
      y = 20
    }
  }
  const sinVariacion = (v: string) => /^0,0/.test(v)
  const deltaTxt = (d: number): { t: string; c: Color } =>
    sinVariacion(pct(Math.abs(d))) ? { t: "sin variación " + r.prevLabel, c: C.soft } : { t: pctConSigno(d) + " " + r.prevLabel, c: d >= 0 ? C.up : C.down }
  const ppDelta = (d: number): { t: string; c: Color } =>
    sinVariacion(pp(d)) ? { t: "sin variación " + r.prevLabel, c: C.soft } : { t: ppConSigno(d) + " " + r.prevLabel, c: d >= 0 ? C.up : C.down }

  // --- KPIs (2 filas x 4) ---
  const kw = (CW - 12) / 4
  const kh = 22
  const kpis: [string, string, { t: string; c: Color }][] = [
    ["Ingresos (sin IVA)", clp(k.totalIngresos), deltaTxt(r.deltas.ingresos)],
    ["Egresos", clp(k.totalEgresos), deltaTxt(r.deltas.egresos)],
    ["Balance", clp(k.balance), deltaTxt(r.deltas.balance)],
    ["Ingresos recurrentes mens.", clp(k.mrr), deltaTxt(r.deltas.mrr)],
    ["Usuarios registrados", entero(k.usuarios), deltaTxt(r.deltas.usuarios)],
    ["Suscriptores (plan pagado)", entero(k.subs), deltaTxt(r.deltas.subs)],
    ["Conversión a plan pagado", pct(k.conv), ppDelta(r.deltas.conv)],
    ["Registros nuevos", entero(k.registros), deltaTxt(r.deltas.registros)],
  ]
  kpis.forEach((kp, i) => {
    const cx = M + (i % 4) * (kw + 4)
    const cy = y + Math.floor(i / 4) * (kh + 3)
    relleno(C.light)
    doc.roundedRect(cx, cy, kw, kh, 2.5, 2.5, "F")
    relleno(C.blue)
    doc.rect(cx, cy + 3, 1.2, kh - 6, "F")
    fuente(7)
    tinta(C.soft)
    texto(kp[0], cx + 4.5, cy + 6)
    fuente(12.5, "bold")
    tinta(C.navy)
    texto(kp[1], cx + 4.5, cy + 13.5)
    fuente(6.5, "bold")
    tinta(kp[2].c)
    texto(kp[2].t, cx + 4.5, cy + 19)
  })
  y += kh * 2 + 3 + 7

  // --- Gráfico de barras (agrupado o apilado) ---
  const barras = (tit: string, etiquetas: string[], series: number[][], apilado: boolean, leyenda: [string, Color][]) => {
    asegurar(62)
    y = titulo(tit, M, y)
    const ch = 54
    panel(M, y, CW, ch)
    let lx = M + 5
    leyenda.forEach(([nombre, col]) => {
      relleno(col)
      doc.rect(lx, y + 4, 2.6, 2.6, "F")
      fuente(7.5)
      tinta(C.soft)
      texto(nombre, lx + 4, y + 6.2)
      lx += 6 + doc.getTextWidth(T(nombre)) + 6
    })
    const totales = etiquetas.map((_, i) => (apilado ? series.reduce((t, s) => t + s[i], 0) : Math.max(...series.map((s) => s[i]))))
    const mx = maximoRedondo(Math.max(...totales))
    const px = M + 17
    const pw = CW - 17 - 5
    const py = y + 11
    const ph = ch - 11 - 9
    trazo(C.line)
    doc.setLineWidth(0.15)
    fuente(6.5)
    for (let g = 0; g <= 4; g++) {
      const gy = py + ph - (ph * g) / 4
      doc.line(px, gy, px + pw, gy)
      tinta(C.soft)
      texto(compacto((mx * g) / 4), px - 2, gy + 0.8, { align: "right" })
    }
    const n = etiquetas.length
    const gw = pw / n
    etiquetas.forEach((lb, i) => {
      const gx = px + gw * i
      if (apilado) {
        const bw = gw * 0.56
        let base = py + ph
        series.forEach((sv, si) => {
          const h = (ph * sv[i]) / mx
          relleno(leyenda[si][1])
          doc.rect(gx + gw * 0.22, base - h, bw, h, "F")
          base -= h
        })
      } else {
        const bw = gw * 0.32
        series.forEach((sv, si) => {
          const h = (ph * sv[i]) / mx
          relleno(leyenda[si][1])
          doc.rect(gx + gw * 0.14 + si * (bw + 0.5), py + ph - h, bw, h, "F")
        })
      }
      tinta(C.soft)
      fuente(6.5)
      texto(lb, gx + gw / 2, py + ph + 4.5, { align: "center" })
    })
    y += ch + 7
  }
  barras("Ingresos vs. egresos · vista " + cadencia, r.etiquetas, [r.ingresos, r.egresos], false, [["Ingresos", C.blue], ["Egresos", C.pale]])
  barras("Suscriptores con plan pagado · " + r.ventanaTexto.toLowerCase(), r.etiquetas, [r.subM, r.subA], true, [["Plan mensual", C.blue], ["Plan anual", C.pale]])

  // --- Ingresos por plan | Medios de pago ---
  const mitad = (CW - 4) / 2
  asegurar(58)
  titulo("Ingresos por plan", M, y)
  titulo("Medios de pago", M + mitad + 4, y)
  const py2 = y + 8
  const ph2 = 3 * 11 + 6
  panel(M, py2, mitad, ph2)
  panel(M + mitad + 4, py2, mitad, ph2)
  const tonos = [C.navy, C.blue, C.mid, C.pale]
  const hbars = (x0: number, y0: number, w: number, filas: { label: string; right: string; frac: number; color: Color }[]) =>
    filas.forEach((f, i) => {
      const ry = y0 + i * 11
      fuente(8.5)
      tinta(C.ink)
      texto(f.label, x0, ry + 3.5)
      fuente(8.5, "bold")
      tinta(C.navy)
      texto(f.right, x0 + w, ry + 3.5, { align: "right" })
      relleno(C.light)
      doc.roundedRect(x0, ry + 5.4, w, 2.6, 1.3, 1.3, "F")
      relleno(f.color)
      doc.roundedRect(x0, ry + 5.4, Math.max(2, w * f.frac), 2.6, 1.3, 1.3, "F")
    })
  const planTot = k.ingresosM + k.ingresosA || 1
  const planMax = Math.max(1, k.ingresosM, k.ingresosA)
  const gratis = k.usuarios - k.subs
  hbars(M + 5, py2 + 5, mitad - 10, [
    { label: "Plan mensual", right: clp(k.ingresosM) + "  ·  " + pct(k.ingresosM / planTot), frac: k.ingresosM / planMax, color: tonos[0] },
    { label: "Plan anual", right: clp(k.ingresosA) + "  ·  " + pct(k.ingresosA / planTot), frac: k.ingresosA / planMax, color: tonos[1] },
    { label: "Plan gratis · " + entero(gratis) + " usuarios", right: "$0  ·  " + pct(k.usuarios > 0 ? gratis / k.usuarios : 0) + " de usuarios", frac: k.usuarios > 0 ? gratis / k.usuarios : 0, color: tonos[3] },
  ])
  const mpMax = Math.max(...MEDIOS_PAGO.map((m) => m.share))
  hbars(
    M + mitad + 9,
    py2 + 5,
    mitad - 10,
    MEDIOS_PAGO.map((m, i) => ({ label: m.nombre, right: clp(m.share * k.cobros) + "  ·  " + pct(m.share), frac: m.share / mpMax, color: tonos[i % 4] })),
  )
  y = py2 + ph2 + 7

  // --- IVA | Proyección ---
  asegurar(42)
  titulo("IVA (débito fiscal)", M, y)
  titulo("Proyección de flujo de caja", M + mitad + 4, y)
  const p3 = y + 8
  const h3 = 34
  panel(M, p3, mitad, h3)
  panel(M + mitad + 4, p3, mitad, h3)
  ;([["Cobrado (bruto)", r.iva.bruto], ["Ingreso neto (sin IVA)", r.iva.neto], ["IVA débito fiscal (19%)", r.iva.monto]] as [string, number][]).forEach(([l, v], i) => {
    const ry = p3 + 6 + i * 9
    fuente(8.5)
    tinta(C.ink)
    texto(l, M + 5, ry + 2)
    fuente(9, "bold")
    tinta(i === 2 ? C.blue : C.navy)
    texto(clp(v), M + mitad - 5, ry + 2, { align: "right" })
    if (i < 2) {
      trazo(C.line)
      doc.setLineWidth(0.15)
      doc.line(M + 5, ry + 5, M + mitad - 5, ry + 5)
    }
  })
  const bx = M + mitad + 4
  const bw3 = (mitad - 10 - 6) / 3
  ;([["+30 días", r.proyeccion[30]], ["+60 días", r.proyeccion[60]], ["+90 días", r.proyeccion[90]]] as [string, number][]).forEach(([l, v], i) => {
    const bx0 = bx + 5 + i * (bw3 + 3)
    relleno(C.light)
    doc.roundedRect(bx0, p3 + 5, bw3, 17, 2, 2, "F")
    fuente(7.5)
    tinta(C.soft)
    texto(l, bx0 + bw3 / 2, p3 + 10.5, { align: "center" })
    fuente(9, "bold")
    tinta(C.navy)
    texto(clp(v), bx0 + bw3 / 2, p3 + 17.5, { align: "center" })
  })
  fuente(6.8)
  tinta(C.soft)
  texto("Acumulado neto, manteniendo la tendencia actual", bx + 5, p3 + 28.5)
  y = p3 + h3 + 7

  // --- Punto de equilibrio ---
  asegurar(36)
  y = titulo("Punto de equilibrio", M, y)
  {
    const be = r.eq
    const bh = 24
    panel(M, y, CW, bh)
    const bw = (CW - 10 - 8) / 3
    ;([
      ["Suscriptores necesarios", Number.isFinite(be.subsReq) ? entero(be.subsReq) : "—", "hoy: " + entero(k.subs)],
      ["Conversión mínima", Number.isFinite(be.convMin) ? pct(be.convMin) : "—", "hoy: " + pct(k.conv)],
      ["Ingreso mensual necesario", Number.isFinite(be.ingresoReq) ? clp(be.ingresoReq) : "—", "sin IVA"],
    ] as [string, string, string][]).forEach(([l, v, sub], i) => {
      const bx0 = M + 5 + i * (bw + 4)
      relleno(C.light)
      doc.roundedRect(bx0, y + 3, bw, bh - 6, 2, 2, "F")
      fuente(7.5)
      tinta(C.soft)
      texto(l, bx0 + 4, y + 8.5)
      fuente(12, "bold")
      tinta(C.navy)
      texto(v, bx0 + 4, y + 14.5)
      fuente(7)
      tinta(C.soft)
      texto(sub, bx0 + 4, y + 18.3)
    })
    y += bh + 7
  }

  // --- Riesgos ---
  {
    const hay = r.riesgos.length > 0
    const filas = hay ? r.riesgos.map((x) => x.titulo) : ["Sin desviaciones relevantes en la ventana analizada."]
    fuente(8.5)
    const partidas = filas.map((t) => doc.splitTextToSize(T(t), CW - 16) as string[])
    const rh = 5 + partidas.reduce((a, l) => a + l.length * 3.6 + 2.4, 0)
    asegurar(rh + 8)
    y = titulo("Riesgos detectados · " + r.ventanaTexto.toLowerCase(), M, y)
    panel(M, y, CW, rh)
    let ry = y + 6
    partidas.forEach((l) => {
      relleno(hay ? C.down : C.up)
      doc.circle(M + 6, ry - 1, 1, "F")
      fuente(8.5)
      tinta(C.ink)
      doc.text(l, M + 10, ry)
      ry += l.length * 3.6 + 2.4
    })
    y += rh + 7
  }

  // --- Análisis ---
  if (analisis) {
    fuente(9)
    const lineas = doc.splitTextToSize(T(analisis), CW - 12) as string[]
    const rh2 = 9 + lineas.length * 3.8
    asegurar(rh2 + 8)
    y = titulo("Análisis automático", M, y)
    relleno(C.light)
    doc.roundedRect(M, y, CW, rh2, 2.5, 2.5, "F")
    relleno(C.blue)
    doc.rect(M, y + 3, 1.2, rh2 - 6, "F")
    fuente(9)
    tinta(C.ink)
    doc.text(lineas, M + 6, y + 7)
    y += rh2 + 7
  }

  // --- Nota y pie ---
  fuente(7.5)
  const nota = doc.splitTextToSize(
    T(
      "Nota: cifras simuladas a partir de los supuestos del escenario " +
        escenario +
        ". Ingresos y balance sin IVA; los precios de los planes incluyen IVA (19%). Los egresos se consideran sin IVA: el IVA por pagar real es el débito fiscal menos el crédito de las compras.",
    ),
    CW,
  ) as string[]
  asegurar(nota.length * 3.3 + 4)
  tinta(C.soft)
  doc.text(nota, M, y + 2)

  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    if (p > 1) {
      relleno(C.navy)
      doc.rect(0, 0, W, 5, "F")
    }
    trazo(C.line)
    doc.setLineWidth(0.3)
    doc.line(M, 286, W - M, 286)
    fuente(7.5)
    tinta(C.soft)
    texto("PettGo  ·  Finanzas — Reporte " + cadencia, M, 291)
    texto("Página " + p + " de " + total, W - M, 291, { align: "right" })
  }
  return doc
}
