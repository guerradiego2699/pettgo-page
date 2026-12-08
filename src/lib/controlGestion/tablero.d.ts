import type { AlmacenGestion } from "./almacen"

export interface DependenciasTablero {
  store: AlmacenGestion
  jsPDF: unknown
  XLSX: unknown
  demo?: boolean
}

export function montarTablero(root: ShadowRoot, deps: DependenciasTablero): { toast(mensaje: string): void; destroy(): void }
