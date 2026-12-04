import { jsPDF } from "jspdf"
import { parseMarkdown, textoParaPdf, textoPlano, type Bloque, type Inline } from "./markdownLite"

type Color = [number, number, number]
const C = {
  navy: [11, 42, 91] as Color,
  ink: [30, 41, 59] as Color,
  soft: [100, 116, 139] as Color,
  line: [214, 224, 240] as Color,
  light: [232, 240, 251] as Color,
  white: [255, 255, 255] as Color,
  rojo: [185, 28, 28] as Color,
  ambar: [180, 83, 9] as Color,
}

const M = 40 // margen
const limpiar = (partes: Inline[]) => textoParaPdf(textoPlano(partes))

// PDF de un informe escrito en Markdown (los de mantenimiento y control de calidad que guardan los agentes).
export function construirPdfDeMarkdown(opciones: { titulo: string; subtitulo: string; markdown: string }): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const ancho = W - M * 2
  let y = 0

  function banda() {
    doc.setFillColor(...C.navy)
    doc.rect(0, 0, W, 64, "F")
    doc.setTextColor(...C.white)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(16)
    doc.text(textoParaPdf(opciones.titulo), M, 30)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    doc.text(textoParaPdf(opciones.subtitulo), M, 48)
    y = 88
  }

  function asegurar(alto: number) {
    if (y + alto > H - M) {
      doc.addPage()
      y = M
    }
  }

  function parrafo(texto: string, tam: number, estilo: "normal" | "bold", color: Color, sangria = 0, separacion = 6, marca?: string) {
    if (!texto) return
    doc.setFont("helvetica", estilo)
    doc.setFontSize(tam)
    doc.setTextColor(...color)
    const lineas = doc.splitTextToSize(texto, ancho - sangria) as string[]
    const alto = tam * 1.35
    lineas.forEach((l, k) => {
      asegurar(alto)
      doc.text(l, M + sangria, y + tam)
      if (marca && k === 0) doc.text(marca, M + 2, y + tam) // la marca de la lista va con la primera línea
      y += alto
    })
    y += separacion
  }

  function tabla(cabecera: Inline[][], filas: Inline[][][]) {
    const n = cabecera.length
    const textos = [cabecera, ...filas].map((f) => Array.from({ length: n }, (_, k) => limpiar(f[k] ?? [])))
    // Ancho de cada columna según cuánto texto lleva, con un mínimo para que nunca queden ilegibles.
    const pesos = Array.from({ length: n }, (_, k) => Math.min(60, Math.max(8, ...textos.map((f) => f[k].length))))
    const total = pesos.reduce((a, b) => a + b, 0)
    const anchos = pesos.map((p) => Math.max(62, (p / total) * ancho))
    const suma = anchos.reduce((a, b) => a + b, 0)
    const escala = ancho / suma
    const cols = anchos.map((a) => a * escala)

    const tam = 8
    const alto = tam * 1.3
    const pad = 4
    textos.forEach((fila, idx) => {
      const cab = idx === 0
      doc.setFont("helvetica", cab ? "bold" : "normal")
      doc.setFontSize(tam)
      const lineas = fila.map((t, k) => doc.splitTextToSize(t, cols[k] - pad * 2) as string[])
      const filaAlto = Math.max(...lineas.map((l) => l.length), 1) * alto + pad * 2
      asegurar(filaAlto)
      let x = M
      if (cab) {
        doc.setFillColor(...C.light)
        doc.rect(M, y, ancho, filaAlto, "F")
      }
      fila.forEach((t, k) => {
        doc.setDrawColor(...C.line)
        doc.rect(x, y, cols[k], filaAlto)
        doc.setFont("helvetica", cab ? "bold" : "normal")
        doc.setFontSize(tam)
        const color = !cab && /^(\[Crítico\]|Crítico)/.test(t) ? C.rojo : !cab && /^(\[Aviso\]|Advertencia)/.test(t) ? C.ambar : C.ink
        doc.setTextColor(...color)
        lineas[k].forEach((l, j) => doc.text(l, x + pad, y + pad + tam + j * alto - 1))
        x += cols[k]
      })
      y += filaAlto
    })
    y += 10
  }

  function dibujar(b: Bloque) {
    switch (b.t) {
      case "h": {
        const tam = b.nivel === 1 ? 15 : b.nivel === 2 ? 13 : 11
        y += b.nivel <= 2 ? 6 : 2
        asegurar(tam * 2.4)
        parrafo(limpiar(b.texto), tam, "bold", C.navy, 0, 4)
        if (b.nivel <= 2) {
          doc.setDrawColor(...C.line)
          doc.line(M, y - 2, M + ancho, y - 2)
          y += 4
        }
        break
      }
      case "p":
        parrafo(limpiar(b.texto), 9.5, "normal", C.ink)
        break
      case "cita":
        parrafo(limpiar(b.texto), 9.5, "normal", C.soft, 12)
        break
      case "ul":
      case "ol":
        b.items.forEach((item, k) => {
          const marca = b.t === "ol" ? `${k + 1}.` : "-"
          parrafo(limpiar(item), 9.5, "normal", C.ink, 14, 2, marca)
        })
        y += 4
        break
      case "tabla":
        tabla(b.cabecera, b.filas)
        break
      case "codigo":
        b.lineas.forEach((l) => parrafo(textoParaPdf(l), 8, "normal", C.soft, 8, 0))
        y += 6
        break
      case "hr":
        asegurar(12)
        doc.setDrawColor(...C.line)
        doc.line(M, y + 4, M + ancho, y + 4)
        y += 12
        break
    }
  }

  banda()
  for (const b of parseMarkdown(opciones.markdown)) dibujar(b)

  // Pie con número de página
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(...C.soft)
    doc.text(`PettGo · Página ${p} de ${paginas}`, W - M, H - 18, { align: "right" })
  }
  return doc
}
