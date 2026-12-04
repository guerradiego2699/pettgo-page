import { useMemo, useState, type ReactNode } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Acciones, BOTON_SECUNDARIO, descargarBlob, type InformeListo } from "../../components/AccionesInforme"
import { construirExpedienteFinanciero } from "../../lib/finanzasPdf"
import {
  analisisFinanciero,
  calcularResumen,
  CAMPOS,
  clp,
  clpCorto,
  coma,
  csvDiario,
  DEFAULTS,
  descripcionEscenario,
  entero,
  ESCENARIOS,
  etiquetaMesDesviacion,
  fechaBase,
  MEDIOS_PAGO,
  NOMBRE_ESCENARIO,
  normalizarSupuestos,
  PASARELAS,
  pct,
  pctConSigno,
  pp,
  resumenDeEscenario,
  sensibilidad,
  type Comparacion,
  type EscenarioId,
  type PeriodoFin,
  type Supuestos,
} from "../../lib/finanzasModelo"

const PERIODOS: { id: PeriodoFin; label: string }[] = [
  { id: "diario", label: "Diario" },
  { id: "semanal", label: "Semanal" },
  { id: "mensual", label: "Mensual" },
]
const ESCENARIO_IDS: EscenarioId[] = ["pesimista", "base", "optimista"]
const COLOR = { ingreso: "#2f6f5e", egreso: "#5c2a22", marca: "#c96f2c", baja: "#d32f2f", claro: "#f0aa66" }

const chip = (activo: boolean) =>
  `rounded-full px-4 py-1.5 text-sm font-semibold transition ${activo ? "bg-brand-500 text-white" : "bg-brand-100 text-brand-700 hover:bg-brand-200"}`

function Variacion({ valor, etiqueta, texto }: { valor: number; etiqueta: string; texto?: string }) {
  const mostrado = texto ?? pct(Math.abs(valor))
  if (/^0,0/.test(mostrado)) return <div className="mt-1 text-xs font-semibold text-ink-400">→ sin variación {etiqueta}</div>
  const sube = valor >= 0
  return (
    <div className={`mt-1 text-xs font-semibold ${sube ? "text-emerald-600" : "text-red-600"}`}>
      {sube ? "↑" : "↓"} {mostrado} {etiqueta}
    </div>
  )
}

function Tarjeta({ titulo, sub, children }: { titulo: string; sub?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-brand-100 bg-white p-5">
      <h3 className="font-heading text-base font-bold text-ink-900">{titulo}</h3>
      {sub && <p className="mt-0.5 text-xs text-ink-500">{sub}</p>}
      <div className="mt-3">{children}</div>
    </div>
  )
}

function Fila({ nombre, valor, color, extra }: { nombre: string; valor: string; color?: string; extra?: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-brand-50 py-1.5 text-sm last:border-0">
      {color && <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />}
      <span className="flex-1 text-ink-700">{nombre}</span>
      <span className="font-semibold text-ink-900">{valor}</span>
      {extra && <span className="w-14 text-right text-xs text-ink-500">{extra}</span>}
    </div>
  )
}

const ejeK = (v: number) => clpCorto(v).replace("$", "")

function FinanzasInformes() {
  const ref = useMemo(() => fechaBase(), [])
  const [supuestos, setSupuestos] = useState<Supuestos>(DEFAULTS)
  const [periodo, setPeriodo] = useState<PeriodoFin>("mensual")
  const [comparar, setComparar] = useState<Comparacion>("semana")

  const s = useMemo(() => normalizarSupuestos(supuestos), [supuestos])
  const r = useMemo(() => calcularResumen(s, periodo, comparar, ref), [s, periodo, comparar, ref])
  const texto = useMemo(() => analisisFinanciero(r), [r])
  const sens = useMemo(() => sensibilidad(s, r.kpi.usuarios), [s, r.kpi.usuarios])
  const tablaEscenarios = useMemo(() => Object.fromEntries(ESCENARIO_IDS.map((id) => [id, resumenDeEscenario(ESCENARIOS[id], ref)])) as Record<EscenarioId, ReturnType<typeof resumenDeEscenario>>, [ref])

  const activo = ESCENARIO_IDS.find((id) => (Object.keys(DEFAULTS) as (keyof Supuestos)[]).every((k) => String(s[k]) === String(ESCENARIOS[id][k]))) ?? null
  const nombreEscenario = activo ? NOMBRE_ESCENARIO[activo] : "Personalizado"
  const k = r.kpi

  const datos = r.etiquetas.map((e, i) => ({
    e,
    titulo: r.titulos[i],
    ingresos: r.ingresos[i],
    egresos: r.egresos[i],
    presupuesto: r.presupuesto[i],
    nuevos: r.nuevos[i],
    bajas: -r.bajas[i],
    total: r.subTotal[i],
  }))
  const tituloTip = (_: unknown, payload: readonly { payload?: { titulo?: string } }[]) => payload?.[0]?.payload?.titulo ?? ""
  const tipClp = (v: unknown) => clp(Number(v))

  const informe: InformeListo = {
    tipo: "finanzas",
    titulo: `Reporte ${periodo} · escenario ${nombreEscenario}`,
    descripcion: `${r.periodoLargo}. Datos simulados: todavía no se cobra ningún plan.`,
    nombreArchivo: `expediente-financiero-pettgo-${periodo}.pdf`,
    pdf: () => construirExpedienteFinanciero(r, nombreEscenario, texto),
  }

  const hayAlerta = r.riesgos.length > 0 || r.deltas.ingresos < 0
  const estado = r.riesgos.length > 0 ? `Atención: ${r.riesgos.length} ${r.riesgos.length === 1 ? "riesgo" : "riesgos"}` : r.deltas.ingresos < 0 ? "Ingresos a la baja" : "Operación saludable"

  function cambiar(id: keyof Supuestos, valor: string) {
    setSupuestos((prev) => ({ ...prev, [id]: id === "anomaliaMes" ? valor : valor === "" ? 0 : Number(valor) }))
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <strong>Datos simulados.</strong> PettGo todavía no cobra ningún plan, así que no hay datos financieros reales. Estas cifras salen de los
        supuestos de más abajo (precio del plan, conversión, costos…) y siempre dan el mismo resultado. Cuando existan cobros reales, esta sección
        se conecta a ellos.
      </div>

      <div className="rounded-2xl border border-brand-100 bg-white p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div>
            <p className="text-xs font-semibold text-ink-500">Período</p>
            <div className="mt-1 flex gap-2">
              {PERIODOS.map((p) => (
                <button key={p.id} type="button" onClick={() => setPeriodo(p.id)} aria-pressed={periodo === p.id} className={chip(periodo === p.id)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          {periodo === "diario" && (
            <div>
              <p className="text-xs font-semibold text-ink-500">Comparar con</p>
              <div className="mt-1 flex gap-2">
                {([["semana", "Hace 7 días"], ["ayer", "Ayer"]] as const).map(([id, label]) => (
                  <button key={id} type="button" onClick={() => setComparar(id)} aria-pressed={comparar === id} className={chip(comparar === id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-xs font-semibold text-ink-500">Escenario</p>
            <div className="mt-1 flex gap-2">
              {ESCENARIO_IDS.map((id) => (
                <button key={id} type="button" onClick={() => setSupuestos(ESCENARIOS[id])} aria-pressed={activo === id} className={chip(activo === id)}>
                  {NOMBRE_ESCENARIO[id]}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-ink-500">{r.rangoTexto}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-brand-50 px-3 py-1 font-semibold text-ink-700">Escenario: {nombreEscenario}</span>
          <span className={`rounded-full px-3 py-1 font-semibold ${hayAlerta ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{estado}</span>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Indicadores">
        {(
          [
            [`Ingresos (${r.kpiLabel})`, clp(k.totalIngresos), "text-emerald-700", <Variacion key="a" valor={r.deltas.ingresos} etiqueta={r.prevLabel} />],
            [`Egresos (${r.kpiLabel})`, clp(k.totalEgresos), "text-red-700", <Variacion key="b" valor={r.deltas.egresos} etiqueta={r.prevLabel} />],
            [`Balance (${r.kpiLabel})`, clp(k.balance), k.balance >= 0 ? "text-emerald-700" : "text-red-700", <Variacion key="c" valor={r.deltas.balance} etiqueta={r.prevLabel} />],
            ["Ingresos recurrentes mensuales", clp(k.mrr), "text-brand-700", <Variacion key="d" valor={r.deltas.mrr} etiqueta={r.prevLabel} />],
            ["Usuarios registrados", entero(k.usuarios), "text-brand-700", <Variacion key="e" valor={r.deltas.usuarios} etiqueta={r.prevLabel} />],
            ["Suscriptores (plan pagado)", entero(k.subs), "text-brand-700", <Variacion key="f" valor={r.deltas.subs} etiqueta={r.prevLabel} />],
            ["Conversión a plan pagado", pct(k.conv), "text-brand-700", <Variacion key="g" valor={r.deltas.conv} etiqueta={r.prevLabel} texto={pp(r.deltas.conv)} />],
            [`Registros nuevos (${r.kpiLabel})`, entero(k.registros), "text-brand-700", <Variacion key="h" valor={r.deltas.registros} etiqueta={r.prevLabel} />],
          ] as const
        ).map(([label, valor, color, variacion]) => (
          <div key={label} className="rounded-2xl border border-brand-100 bg-white p-4">
            <div className="text-xs text-ink-500">{label}</div>
            <div className={`mt-1 font-heading text-xl font-bold ${color}`}>{valor}</div>
            {variacion}
          </div>
        ))}
      </section>
      <p className="-mt-3 text-xs text-ink-400">Ingresos y balance sin IVA. Los precios de los planes incluyen IVA (19%).</p>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Ingresos vs. egresos" sub={r.subGrafico}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datos}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="e" tick={{ fontSize: 10 }} interval={0} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={ejeK} width={48} />
                <Tooltip labelFormatter={tituloTip} formatter={tipClp} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="ingresos" name="Ingresos" fill={COLOR.ingreso} />
                <Bar dataKey="egresos" name="Egresos" fill={COLOR.egreso} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Tarjeta>

        <Tarjeta
          titulo="Suscriptores con plan pagado"
          sub={`${r.ventanaTexto}: +${entero(r.ventana.registros)} registros · +${entero(r.ventana.nuevos)} suscriptores · −${entero(r.ventana.bajas)} cancelaciones`}
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={datos} stackOffset="sign">
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="e" tick={{ fontSize: 10 }} interval={0} />
                <YAxis yAxisId="mov" tick={{ fontSize: 10 }} allowDecimals={false} width={36} />
                <YAxis yAxisId="tot" orientation="right" tick={{ fontSize: 10 }} allowDecimals={false} width={36} />
                <Tooltip labelFormatter={tituloTip} formatter={(v, n) => [entero(Math.abs(Number(v))), String(n)]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="mov" dataKey="nuevos" name="Suscriptores nuevos" stackId="mov" fill={COLOR.ingreso} />
                <Bar yAxisId="mov" dataKey="bajas" name="Cancelaciones" stackId="mov" fill={COLOR.baja} />
                <Line yAxisId="tot" dataKey="total" name="Total (eje derecho)" stroke={COLOR.marca} strokeWidth={2.5} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Ingresos por plan" sub={`Período: ${r.periodoLargo}`}>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={[{ n: "Plan mensual", v: k.ingresosM }, { n: "Plan anual", v: k.ingresosA }]} dataKey="v" nameKey="n" innerRadius={40} outerRadius={70}>
                  <Cell fill={COLOR.marca} />
                  <Cell fill={COLOR.ingreso} />
                </Pie>
                <Tooltip formatter={tipClp} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {(() => {
            const tot = k.ingresosM + k.ingresosA
            const gratis = k.usuarios - k.subs
            return (
              <>
                <Fila nombre="Plan mensual" valor={clp(k.ingresosM)} color={COLOR.marca} extra={pct(tot > 0 ? k.ingresosM / tot : 0)} />
                <Fila nombre="Plan anual" valor={clp(k.ingresosA)} color={COLOR.ingreso} extra={pct(tot > 0 ? k.ingresosA / tot : 0)} />
                <p className="mt-2 text-xs text-ink-500">
                  Plan gratis: {entero(gratis)} usuarios ({pct(k.usuarios > 0 ? gratis / k.usuarios : 0)}) · Plan pagado: {entero(k.subs)} ({pct(k.conv)})
                </p>
              </>
            )
          })()}
        </Tarjeta>

        <Tarjeta titulo="Medios de pago" sub={`Período: ${r.periodoLargo}`}>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={MEDIOS_PAGO.map((m) => ({ n: m.nombre, v: m.share * k.cobros, color: m.color }))}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={ejeK} />
                <YAxis type="category" dataKey="n" tick={{ fontSize: 11 }} width={110} />
                <Tooltip formatter={tipClp} />
                <Bar dataKey="v" name="Cobrado">
                  {MEDIOS_PAGO.map((m) => (
                    <Cell key={m.nombre} fill={m.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {MEDIOS_PAGO.map((m) => (
            <Fila key={m.nombre} nombre={m.nombre} valor={clp(m.share * k.cobros)} color={m.color} extra={pct(m.share)} />
          ))}
        </Tarjeta>
      </section>

      {(() => {
        const real = r.egresos.reduce((a, b) => a + b, 0)
        const presu = r.presupuesto.reduce((a, b) => a + b, 0)
        const dev = presu > 0 ? (real - presu) / presu : 0
        return (
          <Tarjeta titulo="Presupuesto vs. real — Egresos totales" sub={`Real ${clp(real)} vs. presupuesto ${clp(presu)} (${pctConSigno(dev)})`}>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={datos}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="e" tick={{ fontSize: 10 }} interval={0} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={ejeK} width={48} />
                  <Tooltip labelFormatter={tituloTip} formatter={tipClp} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="egresos" name="Real" fill={COLOR.marca} />
                  <Line dataKey="presupuesto" name="Presupuesto" stroke={COLOR.egreso} strokeWidth={2} dot={{ r: 2 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Tarjeta>
        )
      })()}

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Tarjeta titulo={`Riesgos detectados (${r.riesgos.length})`} sub={`Ventana revisada: ${r.ventanaTexto.toLowerCase()}`}>
          {r.riesgos.length === 0 ? (
            <p className="text-sm text-ink-600">Sin desviaciones en esta ventana.</p>
          ) : (
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-700">
              {r.riesgos.map((x) => (
                <li key={x.titulo}>{x.titulo}</li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <Tarjeta titulo="Punto de equilibrio" sub="Para cubrir todos los costos con el nivel de usuarios de hoy">
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <div className="text-xs text-ink-500">Suscriptores necesarios</div>
              <div className="font-heading text-lg font-bold text-brand-700">{Number.isFinite(r.eq.subsReq) ? entero(r.eq.subsReq) : "—"}</div>
              <div className="text-xs text-ink-400">hoy: {entero(k.subs)}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Conversión mínima</div>
              <div className="font-heading text-lg font-bold text-brand-700">{Number.isFinite(r.eq.convMin) ? pct(r.eq.convMin) : "—"}</div>
              <div className="text-xs text-ink-400">hoy: {pct(k.conv)}</div>
            </div>
            <div>
              <div className="text-xs text-ink-500">Ingreso mensual necesario</div>
              <div className="font-heading text-lg font-bold text-brand-700">{Number.isFinite(r.eq.ingresoReq) ? clp(r.eq.ingresoReq) : "—"}</div>
              <div className="text-xs text-ink-400">sin IVA</div>
            </div>
          </div>
        </Tarjeta>
        <Tarjeta titulo="IVA (débito fiscal)" sub="Cobros con IVA incluido — 19%">
          <Fila nombre="Cobrado (bruto)" valor={clp(r.iva.bruto)} />
          <Fila nombre="Ingreso neto (sin IVA)" valor={clp(r.iva.neto)} />
          <Fila nombre="IVA débito fiscal" valor={clp(r.iva.monto)} />
          <p className="mt-2 text-xs text-ink-400">El IVA por pagar real es el débito menos el crédito de las compras, que aquí no se modela.</p>
        </Tarjeta>
        <Tarjeta titulo="Proyección de flujo de caja" sub="Balance neto acumulado, manteniendo la tendencia actual">
          <div className="grid grid-cols-3 gap-3 text-sm">
            {([30, 60, 90] as const).map((d) => (
              <div key={d}>
                <div className="text-xs text-ink-500">+{d} días</div>
                <div className={`font-heading text-lg font-bold ${r.proyeccion[d] >= 0 ? "text-emerald-700" : "text-red-700"}`}>{clp(r.proyeccion[d])}</div>
              </div>
            ))}
          </div>
        </Tarjeta>
      </section>

      <Tarjeta titulo="Análisis automático" sub="Redactado con reglas a partir de las cifras de arriba; no usa IA.">
        <p className="rounded-xl bg-brand-50 p-4 text-sm leading-relaxed text-ink-700">{texto}</p>
      </Tarjeta>

      <Acciones
        informe={informe}
        extras={
          <button type="button" onClick={() => descargarBlob(csvDiario(s, ref), "text/csv;charset=utf-8", `datos-diarios-pettgo-${nombreEscenario.toLowerCase()}.csv`)} className={BOTON_SECUNDARIO}>
            Descargar datos (CSV)
          </button>
        }
      />

      <details className="rounded-2xl border border-brand-100 bg-white p-5">
        <summary className="cursor-pointer font-heading text-lg font-bold text-ink-900">Supuestos, escenarios y sensibilidad</summary>
        <div className="mt-4 flex flex-col gap-6">
          <div>
            <h3 className="text-sm font-semibold text-ink-800">Escenarios</h3>
            <p className="text-xs text-ink-500">{activo ? descripcionEscenario(activo) : "Personalizado: cambiaste algún supuesto a mano."}</p>
            <div className="mt-3 overflow-x-auto rounded-xl border border-brand-100">
              <table className="w-full text-left text-xs text-ink-700">
                <thead className="bg-brand-50 text-ink-900">
                  <tr>
                    <th className="px-3 py-2" />
                    {ESCENARIO_IDS.map((id) => (
                      <th key={id} className={`px-3 py-2 ${activo === id ? "bg-brand-100" : ""}`}>
                        {NOMBRE_ESCENARIO[id]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ["Registros nuevos por día", (id: EscenarioId) => String(ESCENARIOS[id].altasDia), null],
                      ["Crecimiento mensual", (id: EscenarioId) => coma(ESCENARIOS[id].crecimientoPct) + "%", null],
                      ["Conversión a plan pagado", (id: EscenarioId) => coma(ESCENARIOS[id].conversionPct) + "%", null],
                      ["Cancelación mensual", (id: EscenarioId) => coma(ESCENARIOS[id].cancelacionPct) + "%", null],
                      ["Desviación de marketing", (id: EscenarioId) => (ESCENARIOS[id].anomaliaMes === "none" ? "Ninguna" : "Mes " + (Number(ESCENARIOS[id].anomaliaMes) + 1) + " · ×" + coma(ESCENARIOS[id].anomaliaMultiplicador)), null],
                      ["Usuarios registrados hoy", (id: EscenarioId) => entero(tablaEscenarios[id].usuarios), "usuarios"],
                      ["Suscriptores hoy", (id: EscenarioId) => entero(tablaEscenarios[id].subs), "subs"],
                      ["Ingresos recurrentes mensuales", (id: EscenarioId) => clpCorto(tablaEscenarios[id].mrr), "mrr"],
                      ["Ingresos, últimos 30 días", (id: EscenarioId) => clpCorto(tablaEscenarios[id].ing30), "ing30"],
                      ["Balance, últimos 30 días", (id: EscenarioId) => clpCorto(tablaEscenarios[id].bal30), "bal30"],
                      ["Balance acumulado (180 días)", (id: EscenarioId) => clpCorto(tablaEscenarios[id].bal180), "bal180"],
                      ["Suscriptores para equilibrio", (id: EscenarioId) => (Number.isFinite(tablaEscenarios[id].subsReq) ? entero(tablaEscenarios[id].subsReq) : "—"), null],
                      ["Flujo proyectado a 90 días", (id: EscenarioId) => clpCorto(tablaEscenarios[id].proy90), "proy90"],
                    ] as [string, (id: EscenarioId) => string, keyof (typeof tablaEscenarios)["base"] | null][]
                  ).map(([label, celda, clave]) => (
                    <tr key={label} className="border-t border-brand-50">
                      <td className="px-3 py-2 font-medium">{label}</td>
                      {ESCENARIO_IDS.map((id) => {
                        const base = clave ? tablaEscenarios.base[clave] : 0
                        const d = clave && id !== "base" ? (base !== 0 ? (tablaEscenarios[id][clave] - base) / Math.abs(base) : 0) : null
                        return (
                          <td key={id} className={`px-3 py-2 ${activo === id ? "bg-brand-50" : ""}`}>
                            {celda(id)}
                            {d !== null && <div className={d >= 0 ? "text-emerald-600" : "text-red-600"}>{pctConSigno(d)}</div>}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-400">Los % de color comparan contra el escenario Base.</p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink-800">Sensibilidad del punto de equilibrio</h3>
            <p className="text-xs text-ink-500">
              Cambia un parámetro a la vez: cuántos suscriptores pagados se necesitan para cubrir los costos del mes con los {entero(r.kpi.usuarios)} usuarios de hoy.
            </p>
            <div className="mt-3 overflow-x-auto rounded-xl border border-brand-100">
              <table className="w-full text-left text-xs text-ink-700">
                <thead className="bg-brand-50 text-ink-900">
                  <tr>
                    <th className="px-3 py-2">Parámetro</th>
                    <th className="px-3 py-2">Bajo</th>
                    <th className="px-3 py-2">Actual</th>
                    <th className="px-3 py-2">Alto</th>
                  </tr>
                </thead>
                <tbody>
                  {sens.filas.map((f) => (
                    <tr key={f.nombre} className="border-t border-brand-50">
                      <td className="px-3 py-2 font-medium">{f.nombre}</td>
                      {f.valores.map((v, i) => (
                        <td key={i} className={`px-3 py-2 ${i === 1 ? "bg-brand-50" : ""}`}>
                          {Number.isFinite(v.subs) ? entero(v.subs) : "—"}
                          <div className="text-ink-400">{v.texto}</div>
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="border-t border-brand-50">
                    <td className="px-3 py-2 font-medium">Balance del mes según la conversión</td>
                    {sens.balances.map((b) => (
                      <td key={b.conv} className={`px-3 py-2 ${b.conv === 3 ? "bg-brand-50" : ""}`}>
                        {clpCorto(b.balance)}
                        <div className="text-ink-400">
                          {b.conv}% · {entero(b.subs)} subs.
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            {Number.isFinite(sens.base.convMin) && (
              <p className="mt-2 text-xs text-ink-500">
                Con los supuestos actuales el equilibrio exige {entero(Math.ceil(sens.base.subsReq))} suscriptores (conversión mínima {pct(sens.base.convMin)}). Cada suscriptor aporta{" "}
                {clp(sens.base.aporte)} al mes, sin IVA y descontada la comisión.
              </p>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink-800">Ajustar supuestos</h3>
              <button type="button" onClick={() => setSupuestos(DEFAULTS)} className="text-xs font-semibold text-brand-700 hover:underline">
                Restablecer (escenario Base)
              </button>
            </div>
            <p className="text-xs text-ink-500">Los campos en naranja difieren del escenario Base. Todo se recalcula mientras escribes.</p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CAMPOS.map((c) => {
                const cambiado = String(s[c.id]) !== String(DEFAULTS[c.id])
                return (
                  <label key={c.id} className={`block rounded-xl border p-3 text-xs ${cambiado ? "border-brand-400 bg-brand-50" : "border-brand-100"}`}>
                    <span className="font-medium text-ink-700">{c.label}</span>
                    <input
                      type="number"
                      step={c.step}
                      min={c.min}
                      max={c.max}
                      value={Number(supuestos[c.id])}
                      onChange={(e) => cambiar(c.id, e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-ink-900/15 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                    />
                    {cambiado && <span className="text-ink-400">Base: {entero(Number(DEFAULTS[c.id]))}</span>}
                  </label>
                )
              })}
              <label className={`block rounded-xl border p-3 text-xs ${s.anomaliaMes !== DEFAULTS.anomaliaMes ? "border-brand-400 bg-brand-50" : "border-brand-100"}`}>
                <span className="font-medium text-ink-700">Mes con desviación de marketing</span>
                <select
                  value={s.anomaliaMes}
                  onChange={(e) => cambiar("anomaliaMes", e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-ink-900/15 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                >
                  <option value="none">Ninguna</option>
                  {[0, 1, 2, 3, 4, 5].map((m) => (
                    <option key={m} value={String(m)}>
                      {etiquetaMesDesviacion(ref, m)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink-800">Cómo se calculan los ingresos</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink-600">
              <li>Plan gratis: $0, todos los usuarios registrados.</li>
              <li>Plan pagado mensual: {clp(s.precioMensual)} al mes (IVA incl.).</li>
              <li>
                Plan pagado anual: {clp(s.precioAnual)} al año (IVA incl.), equivale a {clp(s.precioAnual / 12)} al mes.
              </li>
              <li>
                Los cobros mensuales se reparten parejo durante el mes. El plan anual se cobra completo al suscribirse, por eso los ingresos suben cuando entran suscriptores anuales; los
                ingresos recurrentes mensuales lo normalizan dividiendo el plan anual en 12 cuotas.
              </li>
            </ul>
            <h3 className="mt-4 text-sm font-semibold text-ink-800">Pasarelas de pago (referencia 2026)</h3>
            <ul className="mt-2 space-y-1 text-xs text-ink-600">
              {PASARELAS.map((p) => (
                <li key={p.nombre}>
                  <strong>{p.nombre}</strong> — {p.detalle}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-400">
              El modelo cobra una comisión única sobre el total cobrado y sin IVA adicional. Antes de contratar, confirma con cada proveedor las condiciones y que soporte cobros recurrentes.
            </p>
          </div>
        </div>
      </details>
    </div>
  )
}

export default FinanzasInformes
