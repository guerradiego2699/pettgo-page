# Revisión profunda — 2026-12-01

**Estado general: 🟡 Amarillo.** El sitio funciona, sin errores en producción y con los correos entregándose al 100 %. Hay una dependencia con vulnerabilidad alta que ya tiene arreglo, una vez más el margen de funciones es cero, y los pendientes de la revisión anterior (reportes del foro, vista sin migración) siguen abiertos.

Tercera revisión profunda (anterior: 2026-11-02). Hecha por un agente de IA conectado a Vercel, Supabase y Resend, en modo solo lectura.

| Área | Estado | Hallazgo principal |
|---|---|---|
| Despliegues | 🟢 | Los 10 despliegues recientes están en verde (READY). Sin `ERROR`. |
| Errores en producción | 🟢 | Cero errores en 7 días (antes solo había una advertencia de librería). |
| Límite de funciones | 🟡 | **12 de 12** funciones serverless (antes 11). Sin margen. |
| Seguridad de la base | 🟡 | Mismos avisos que en noviembre; sigue pendiente una vista sin migración, una vista legada y la protección de contraseñas. |
| Rendimiento de la base | 🟢 | Mismos avisos menores (20 políticas RLS, 10 FK sin índice, 1 índice sin uso). |
| Correos | 🟢 | 27 enviados y 27 entregados en el mes; sin rebotes, quejas ni bloqueos. |
| Dependencias | 🟡 | **Nuevo:** `react-router` (alta) y `react-router-dom` (moderada), con arreglo disponible. `xlsx` sigue aceptada. |
| Datos del sitio | 🟡 | 23 productos publicados (antes 3). 3 reportes del foro sin resolver, 2 con más de 30 días. |
| Avisos de moderación | 🟢 | Sin fallos: 1 respuesta HTTP 200 registrada, ninguna con error. |

## Detalle

### Despliegues (Vercel)
- Últimos 10 despliegues: todos `READY`. Producción actual: commit `fd16639` (24-nov).
- Las ramas `integracion-agendamiento` e `integracion-moderacion-automatica` generan vistas previas, también en verde.
- No hubo ningún `ERROR` en el período.

### Errores en producción
- `get_runtime_errors` con ventana de 7 días: **sin errores**. Desapareció incluso el ruido `DEP0169` de la revisión anterior.

### Límite de funciones
- 12 archivos `.ts` en `api/` sin prefijo `_`: `admin/metricas`, `admin/moderar-reporte` (nueva), `admin/producto/[id]`, `admin/proponer`, `admin/proyecto`, `admin/tendencias`, `admin/tendencias/informe`, `evento`, `foro/aviso`, `ir/[id]`, `propuesta/index`, `propuesta/responder`.
- Límite del plan Hobby: 12. Cualquier endpoint nuevo exige fusionar uno existente o cambiar de plan. El chequeo semanal ya lo marca en amarillo desde el 23-nov.

### Seguridad de la base (Supabase)
- **Vistas SECURITY DEFINER (5):** `productos_pyme_publicos`, `productos_pyme_destacados`, `public_profiles`, `public_suppliers`, `public_pets`. Las tres primeras exponen solo campos públicos de forma deliberada; `productos_pyme_destacados` aún no tiene migración en el repositorio; `public_suppliers` es legado.
- **`is_admin()`** ejecutable por `anon` y `authenticated`: intencional, las políticas RLS la usan.
- **Protección contra contraseñas filtradas:** sigue desactivada.
- **7 tablas con RLS y sin políticas (INFO):** diseño deliberado, se accede solo vía `/api`.
- No apareció ningún hallazgo nuevo.

### Rendimiento de la base
- 20 políticas con `auth.uid()` reevaluado por fila, 10 claves foráneas sin índice y 1 índice sin uso (`productos_pyme_categoria_idx`). Sin efecto real con el volumen actual.

### Correos (Resend)
- 2-nov a 1-dic: 27 enviados, 27 entregados, 0 rebotes, 0 quejas, 0 fallos. Tasa de entrega 100 %.
- Lista de bloqueos: **vacía**.
- Los últimos 20 correos están todos en estado `delivered` (propuestas a pymes, confirmaciones de stock y avisos).
- Aperturas y clics en 0: el seguimiento parece desactivado; no es un problema.

### Dependencias (`npm audit --omit=dev`)
- **0 críticas, 2 altas, 1 moderada** (3 en total).
- **`react-router` (alta, indirecta, 7.0.0–7.18.4):** denegación de servicio en renderizado SSR, contaminación de prototipo en un deserializador y XSS en meta refresh. Existe versión corregida. Por ser un sitio SPA es probable que el vector SSR no aplique, pero conviene actualizar.
- **`react-router-dom` (moderada, directa):** misma familia; arreglo disponible.
- **`xlsx` (alta, directa):** sin versión corregida en npm. Riesgo aceptado: solo se generan archivos.
- Chequeo automático (`scripts/mantenimiento.mjs`) ejecutado hoy: 🔴 por las dos observaciones de `react-router`; endpoints, exposición pública, repositorio en verde. La comprobación de despliegues se omite localmente por no haber `GITHUB_TOKEN`.

### Datos del sitio
| Indicador | 02-nov | 01-dic |
|---|---|---|
| Usuarios (`profiles`) | 11 | 11 |
| Mascotas | 10 | 11 |
| Productos publicados | 3 | **23** |
| Propuestas pendientes | 2 | 0 |
| Publicados sin categoría | 0 | 0 |
| Propuestas con token vencido | 0 | 0 |
| Reportes del foro sin resolver | 3 | 3 (2 con más de 30 días) |
| Temas con más de 3 días sin respuesta | 0 | 0 |
| Temas `[PRUEBA]` olvidados | 0 | 0 |
| Veterinarias | 1 aprobada | 1 aprobada |
| Especialistas | 0 | 0 |

### Avisos de moderación
- `net._http_response`: 1 fila, status 200. Sin respuestas con error. (Las filas antiguas se purgan solas.)

## Cambios desde la revisión anterior

- **Corregido:** las 2 propuestas pendientes ya no existen; hoy hay 23 productos publicados, sin pendientes ni vencidas.
- **Corregido:** desapareció la advertencia `DEP0169`; 0 errores en producción.
- **Nuevo:** vulnerabilidades en `react-router` / `react-router-dom` (con arreglo).
- **Nuevo:** endpoint `admin/moderar-reporte`, que lleva las funciones a 12 de 12.
- **Sin cambios:** 11 usuarios, 3 reportes del foro sin resolver, avisos de seguridad y rendimiento de la base, `xlsx`.
- **Correos:** de 8 enviados a 27 en el período, todos entregados.

## Pendientes ordenados por prioridad

1. Resolver los **3 reportes del foro** en `/admin/reportes` (2 llevan más de un mes). *(responsable: Diego)*
2. **Actualizar `react-router` y `react-router-dom`** a una versión corregida y probar el sitio antes de desplegar. *(agente propone, Diego aprueba)*
3. **Versionar la vista `productos_pyme_destacados`** en una migración y decidir si `clics` es público o se renombra a `vistas`. *(agente propone, Diego aprueba)*
4. Mantener el margen de funciones: fusionar endpoints antes de agregar otro, o evaluar el plan Pro. *(a futuro)*
5. Decidir qué hacer con la vista legada `public_suppliers`. *(Diego)*
6. Activar la protección contra contraseñas filtradas si el plan lo permite. *(Diego)*
7. Evaluar reemplazo de `xlsx`. *(a futuro)*
8. Optimizar políticas RLS e índices cuando crezca el número de usuarios. *(a futuro)*

## Método

Revisión **solo de lectura**: listado de despliegues y errores de Vercel, avisos de seguridad y rendimiento de Supabase, consultas `SELECT` sobre el proyecto de producción, métricas y listados de Resend, `npm audit --omit=dev` y el script de chequeo semanal con salida a una carpeta temporal. No se cambió configuración, datos, código ni variables de entorno, y no se enviaron correos. Las cifras son agregadas y no incluyen datos personales.
