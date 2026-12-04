// Lector mínimo de Markdown para los informes que genera el agente (títulos, párrafos, listas, tablas,
// citas, código y énfasis). No produce HTML: devuelve una estructura que la pantalla pinta con React y
// que el PDF dibuja con jsPDF, así un texto de terceros nunca se inserta como HTML.

export type Inline =
  | { t: "text"; text: string }
  | { t: "b"; text: string }
  | { t: "i"; text: string }
  | { t: "code"; text: string }
  | { t: "a"; text: string; href: string }

export type Bloque =
  | { t: "h"; nivel: number; texto: Inline[] }
  | { t: "p"; texto: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; items: Inline[][] }
  | { t: "tabla"; cabecera: Inline[][]; filas: Inline[][][] }
  | { t: "cita"; texto: Inline[] }
  | { t: "codigo"; lineas: string[] }
  | { t: "hr" }

const PATRON_INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])|(?<![\w])_([^_\s][^_]*?)_(?![\w])/g

export function parseInline(texto: string): Inline[] {
  const salida: Inline[] = []
  let ultimo = 0
  for (const m of texto.matchAll(PATRON_INLINE)) {
    const inicio = m.index ?? 0
    if (inicio > ultimo) salida.push({ t: "text", text: texto.slice(ultimo, inicio) })
    if (m[1] !== undefined) salida.push({ t: "b", text: m[1].replace(/`/g, "") })
    else if (m[2] !== undefined) salida.push({ t: "code", text: m[2] })
    else if (m[3] !== undefined) salida.push({ t: "a", text: m[3], href: m[4] })
    else salida.push({ t: "i", text: (m[5] ?? m[6]).replace(/`/g, "") })
    ultimo = inicio + m[0].length
  }
  if (ultimo < texto.length) salida.push({ t: "text", text: texto.slice(ultimo) })
  return salida
}

function celdas(linea: string): string[] {
  let l = linea.trim()
  if (l.startsWith("|")) l = l.slice(1)
  if (l.endsWith("|")) l = l.slice(0, -1)
  return l.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim())
}

const esSeparadorTabla = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l)

export function parseMarkdown(md: string): Bloque[] {
  const lineas = md.replace(/\r\n?/g, "\n").split("\n")
  const bloques: Bloque[] = []
  let i = 0
  while (i < lineas.length) {
    const l = lineas[i]
    if (!l.trim()) {
      i++
      continue
    }
    if (l.trim().startsWith("```")) {
      const codigo: string[] = []
      i++
      while (i < lineas.length && !lineas[i].trim().startsWith("```")) codigo.push(lineas[i++])
      i++
      bloques.push({ t: "codigo", lineas: codigo })
      continue
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(l)
    if (h) {
      bloques.push({ t: "h", nivel: h[1].length, texto: parseInline(h[2].trim()) })
      i++
      continue
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(l)) {
      bloques.push({ t: "hr" })
      i++
      continue
    }
    if (l.includes("|") && i + 1 < lineas.length && esSeparadorTabla(lineas[i + 1])) {
      const cabecera = celdas(l).map(parseInline)
      i += 2
      const filas: Inline[][][] = []
      while (i < lineas.length && lineas[i].includes("|") && lineas[i].trim()) filas.push(celdas(lineas[i++]).map(parseInline))
      bloques.push({ t: "tabla", cabecera, filas })
      continue
    }
    if (/^\s*>/.test(l)) {
      const partes: string[] = []
      while (i < lineas.length && /^\s*>/.test(lineas[i])) partes.push(lineas[i++].replace(/^\s*>\s?/, ""))
      bloques.push({ t: "cita", texto: parseInline(partes.join(" ")) })
      continue
    }
    const esUl = (x: string) => /^\s*[-*+]\s+/.test(x)
    const esOl = (x: string) => /^\s*\d+[.)]\s+/.test(x)
    if (esUl(l) || esOl(l)) {
      const ordenada = esOl(l)
      const items: Inline[][] = []
      while (i < lineas.length && (ordenada ? esOl(lineas[i]) : esUl(lineas[i]))) {
        let texto = lineas[i++].replace(ordenada ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/, "")
        // línea de continuación con sangría
        while (i < lineas.length && /^\s{2,}\S/.test(lineas[i]) && !esUl(lineas[i]) && !esOl(lineas[i])) texto += " " + lineas[i++].trim()
        items.push(parseInline(texto.trim()))
      }
      bloques.push({ t: ordenada ? "ol" : "ul", items })
      continue
    }
    const partes: string[] = []
    while (
      i < lineas.length &&
      lineas[i].trim() &&
      !/^(#{1,6}\s|```|\s*>|\s*[-*+]\s+|\s*\d+[.)]\s+)/.test(lineas[i]) &&
      !/^\s*([-*_])\1{2,}\s*$/.test(lineas[i]) &&
      !(lineas[i].includes("|") && i + 1 < lineas.length && esSeparadorTabla(lineas[i + 1]))
    )
      partes.push(lineas[i++].trim())
    if (partes.length) bloques.push({ t: "p", texto: parseInline(partes.join(" ")) })
    else i++
  }
  return bloques
}

export function textoPlano(partes: Inline[]): string {
  return partes.map((p) => p.text).join("")
}

// Para el PDF: la fuente estándar de jsPDF no trae emojis ni flechas. Se reemplazan por palabras y se
// descarta lo que no se pueda dibujar.
const REEMPLAZOS: [RegExp, string][] = [
  [/🟢|✅/g, "[OK]"],
  [/🟡|⚠️?/g, "[Aviso]"],
  [/🔴|❌/g, "[Crítico]"],
  [/ℹ️?/g, "[Info]"],
  [/→/g, "->"],
  [/←/g, "<-"],
  [/−/g, "-"],
  [/[‐‑‒]/g, "-"],
  [/…/g, "..."],
]

export function textoParaPdf(texto: string): string {
  let t = texto
  for (const [patron, reemplazo] of REEMPLAZOS) t = t.replace(patron, reemplazo)
  // Conserva Latin-1 (acentos, ñ, ¿, ·) y la puntuación tipográfica que la fuente sí dibuja.
  t = t.replace(/[^\u0009\u000A -~ -ÿ–—‘’“”•]/g, "")
  return t.replace(/[ \t]{2,}/g, " ").trim()
}
