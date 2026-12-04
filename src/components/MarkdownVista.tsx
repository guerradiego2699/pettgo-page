import type { ReactNode } from "react"
import { parseMarkdown, type Bloque, type Inline } from "../lib/markdownLite"

// Pinta un informe en Markdown con elementos de React (nunca como HTML crudo), así el texto que viene de
// GitHub no puede inyectar código en el panel. Los enlaces solo se aceptan si son http(s).

function Inlines({ partes }: { partes: Inline[] }) {
  return (
    <>
      {partes.map((p, i) => {
        switch (p.t) {
          case "b":
            return <strong key={i}>{p.text}</strong>
          case "i":
            return <em key={i}>{p.text}</em>
          case "code":
            return (
              <code key={i} className="rounded bg-ink-100 px-1 py-0.5 text-[0.85em] text-ink-700">
                {p.text}
              </code>
            )
          case "a":
            return (
              <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline">
                {p.text}
              </a>
            )
          default:
            return <span key={i}>{p.text}</span>
        }
      })}
    </>
  )
}

function BloqueVista({ b }: { b: Bloque }): ReactNode {
  switch (b.t) {
    case "h": {
      const clases =
        b.nivel === 1
          ? "mt-6 font-heading text-2xl font-bold text-ink-900"
          : b.nivel === 2
            ? "mt-6 border-b border-brand-100 pb-1 font-heading text-xl font-bold text-ink-900"
            : "mt-5 font-heading text-base font-bold text-ink-800"
      return <p className={clases} role="heading" aria-level={b.nivel}><Inlines partes={b.texto} /></p>
    }
    case "p":
      return (
        <p className="mt-3 text-sm leading-relaxed text-ink-700">
          <Inlines partes={b.texto} />
        </p>
      )
    case "cita":
      return (
        <blockquote className="mt-3 border-l-4 border-brand-200 pl-3 text-sm italic text-ink-500">
          <Inlines partes={b.texto} />
        </blockquote>
      )
    case "ul":
      return (
        <ul className="mt-3 list-disc space-y-1 pl-6 text-sm leading-relaxed text-ink-700">
          {b.items.map((it, i) => (
            <li key={i}>
              <Inlines partes={it} />
            </li>
          ))}
        </ul>
      )
    case "ol":
      return (
        <ol className="mt-3 list-decimal space-y-1 pl-6 text-sm leading-relaxed text-ink-700">
          {b.items.map((it, i) => (
            <li key={i}>
              <Inlines partes={it} />
            </li>
          ))}
        </ol>
      )
    case "tabla":
      return (
        <div className="mt-3 overflow-x-auto rounded-xl border border-brand-100">
          <table className="w-full text-left text-xs text-ink-700">
            <thead className="bg-brand-50 text-ink-900">
              <tr>
                {b.cabecera.map((c, i) => (
                  <th key={i} className="px-3 py-2 font-semibold">
                    <Inlines partes={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.filas.map((f, i) => (
                <tr key={i} className="border-t border-brand-50 align-top">
                  {b.cabecera.map((_, k) => (
                    <td key={k} className="px-3 py-2">
                      <Inlines partes={f[k] ?? []} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case "codigo":
      return <pre className="mt-3 overflow-x-auto rounded-xl bg-ink-900 p-3 text-xs text-white">{b.lineas.join("\n")}</pre>
    case "hr":
      return <hr className="my-5 border-brand-100" />
  }
}

function MarkdownVista({ markdown }: { markdown: string }) {
  return (
    <div>
      {parseMarkdown(markdown).map((b, i) => (
        <BloqueVista key={i} b={b} />
      ))}
    </div>
  )
}

export default MarkdownVista
