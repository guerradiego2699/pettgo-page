import type { VercelRequest, VercelResponse } from "@vercel/node"
import { requireAdmin } from "../_lib/auth.js"
import { esEmailValido, textoValido } from "../_lib/validation.js"
import { enviarInforme, TIPOS_INFORME } from "../_lib/resend.js"

const MAX_PDF_BASE64 = 8_000_000 // ~6 MB de PDF, de sobra para estos informes

// Envía por correo un informe en PDF (generado en el navegador) a cualquier destinatario.
// Sirve para los tres tipos de la sección Informes: tendencias, control de calidad y mantenimiento.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido." })
  }

  const auth = await requireAdmin(req)
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error })

  const { destinatario, tipo, titulo, descripcion, nombreArchivo, pdfBase64 } = req.body ?? {}

  if (!esEmailValido(destinatario)) {
    return res.status(400).json({ error: "El correo de destino no es válido." })
  }
  if (typeof tipo !== "string" || !(TIPOS_INFORME as readonly string[]).includes(tipo)) {
    return res.status(400).json({ error: "El tipo de informe no es válido." })
  }
  if (!textoValido(titulo, { maxLength: 160, requerido: true })) {
    return res.status(400).json({ error: "Falta el título del informe." })
  }
  if (!textoValido(descripcion, { maxLength: 300, requerido: true })) {
    return res.status(400).json({ error: "Falta la descripción del informe." })
  }
  if (typeof nombreArchivo !== "string" || !/^[A-Za-z0-9_.-]{1,100}\.pdf$/.test(nombreArchivo)) {
    return res.status(400).json({ error: "El nombre del archivo no es válido." })
  }
  if (typeof pdfBase64 !== "string" || pdfBase64.length === 0) {
    return res.status(400).json({ error: "Falta el PDF a enviar." })
  }
  if (pdfBase64.length > MAX_PDF_BASE64) {
    return res.status(413).json({ error: "El informe es demasiado grande para enviarlo por correo." })
  }

  try {
    await enviarInforme({ destinatario, tipo: tipo as (typeof TIPOS_INFORME)[number], titulo, descripcion, nombreArchivo, pdfBase64 })
    return res.status(200).json({ ok: true })
  } catch (error) {
    console.error("Error al enviar el informe:", error)
    return res.status(500).json({ error: "No se pudo enviar el informe por correo." })
  }
}
