# PettGo — API (funciones serverless de Vercel)

Todas las escrituras sobre `productos_pyme` y `eventos_producto` pasan por aquí, usando
`SUPABASE_SERVICE_ROLE_KEY` (nunca la clave anon). Ver `supabase/README.md` para las
migraciones y variables de entorno necesarias.

## Endpoints

- **`POST /api/admin/proponer`** — solo admin. Crea un producto nuevo y envía el correo
  de propuesta, o si el body trae `{ id }`, reenvía la propuesta de un producto
  existente con un token nuevo.
- **`GET /api/propuesta?token=...`** — público. Devuelve los datos del producto si el
  token existe, no está usado y no venció.
- **`POST /api/propuesta/responder`** — público (protegido por el token, no por sesión).
  Body `{ token, accion: "aceptar" | "rechazar", cambios?, motivo? }`. Marca el token
  como usado y avisa a `ADMIN_EMAIL`.
- **`POST /api/evento`** — público. Registra una vista desde la ficha de producto,
  deduplicada por visitante y día.
- **`GET /api/ir/[id]`** — público. Redirige 302 al link de la tienda (con UTM) y
  registra el clic. Solo funciona si el producto está `publicado`.
- **`GET /api/admin/metricas`** — solo admin. Devuelve la lista de productos con su
  estado y sus métricas (vistas/clics totales y únicos, tasa de clic), más una serie
  diaria agregada para el gráfico. Acepta `?desde=` (ISO) para filtrar el rango.
- **`GET /api/admin/producto/[id]`** (PATCH/DELETE) — solo admin. Corrige campos de un
  producto, lo elimina, o fuerza `estado` a `publicado`/`rechazado` sin pasar por el
  token de la pyme.
- **`GET /api/admin/tendencias`** — solo admin. Calcula desempeño de productos/pymes,
  indicadores de usuarios/mascotas/veterinarias/especialistas/comunidad y origen de
  visitas, todo desde las tablas reales. Acepta `?periodo=diario|semanal|mensual`.
- **`POST /api/admin/informes`** — solo admin. Envía por correo (con el PDF adjunto, generado
  en el navegador) un informe de la sección Informes (`tipo`: `tendencias`, `calidad`,
  `mantenimiento` o `finanzas`) a cualquier destinatario.

### Gestión de Proyecto (`/api/admin/proyecto`, un solo endpoint, todo solo admin)

Herramienta interna (actividades, hitos, riesgos, propuestas, reportes de área y
auditoría) — no la ven los usuarios de PettGo. Importante: las reglas de cálculo
(puntaje de riesgo, ruta crítica, prioridad sugerida) están en
`api/_lib/proyectoCalculos.ts` y son un diseño propio para este proyecto, pensado para
ser transparente y fácil de ajustar — no la réplica de ningún sistema externo.

Todo el módulo vive en un único archivo (`api/admin/proyecto.ts`) que rutea
internamente por `?seccion=`, en vez de un archivo por recurso: el plan Hobby de Vercel
tope a 12 Funciones Serverless por deploy, y 9 archivos separados para este módulo por
sí solo excedían ese límite. El ruteo interno usa query params (no segmentos de carpeta
tipo `[codigo].ts`) porque este proyecto es una Vite SPA, no Next.js, y no depende de
convenciones de ruteo dinámico específicas de un framework.

- **`GET /api/admin/proyecto`** — calcula y devuelve todo: resumen, actividades con sus
  métricas, hitos, alertas, ruta crítica, ciclos y el grafo de dependencias.
  `?registrar=analisis|reporte` además guarda una entrada en la auditoría.
- **`POST /api/admin/proyecto?seccion=actividades`** — crea una actividad.
- **`PATCH/DELETE /api/admin/proyecto?seccion=actividades&codigo=...`** — edita o elimina.
  Tocar un campo sensible (actividad, responsable, fechas, prioridad, dependencias) o
  eliminar devuelve 409 pidiendo `{ aprobado_por, confirmar_cambio_sensible: true }` — es
  el mismo flujo de aprobación en actividades y hitos.
- **`POST /api/admin/proyecto?seccion=hitos`** / **`PATCH/DELETE ...&codigo=...`** — igual
  que actividades.
- **`GET/POST /api/admin/proyecto?seccion=propuestas`** — lista o genera una propuesta de
  reprogramación (calcula el desplazamiento y qué actividades dependientes se verían
  afectadas). Nunca mueve fechas sola.
- **`POST /api/admin/proyecto?seccion=propuestas&id=...`** — aprueba o rechaza una
  propuesta (`{ aprobado, responsable, comentario? }`).
- **`GET/POST /api/admin/proyecto?seccion=reportes-area`** — reportes de avance de cada
  agente de área, con la diferencia contra el avance real registrado en la actividad.
- **`GET /api/admin/proyecto?seccion=auditoria`** — últimas 150 entradas.

## Consulta de stock y archivado de productos

Sin funciones nuevas (el plan Hobby permite 12): se agregó a las que ya existían.

- **`POST /api/admin/producto/[id]`** con `{ accion }` — solo admin.
  - `consultar_stock`: envía a la pyme un correo con dos botones ("Sí, sigue disponible" / "No, está
    agotado"). El botón del admin queda bloqueado hasta que la pyme responda o pasen **4 días**
    (también lo exige el servidor, `_lib/stock.ts`). Solo para productos publicados.
  - `archivar` / `reactivar`: sacan o devuelven el producto al sitio sin perder su historial.
- **`GET /api/propuesta?stock=<token>`** — público, solo lectura: lo que muestra la página `/stock/:token`.
- **`POST /api/propuesta/responder`** con `{ stock_token, respuesta: "disponible" | "agotado" }` — público
  (lo protege el token de un solo uso, válido 7 días). Si responde `agotado`, el producto queda
  `archivado` (motivo `sin_stock`) y se avisa al admin por correo.

Los botones del correo **no responden por sí solos**: abren `/stock/:token` y la pyme confirma con un
clic. Así los filtros de correo que abren los enlaces automáticamente no pueden archivar un producto
por error. Un enlace nuevo reemplaza al anterior.

## Avisos de moderación del foro

- **`POST /api/foro/aviso`** — lo llaman los triggers de Supabase (migración `0014`), no el
  navegador. Cada vez que se inserta un tema en `forum_threads` o un reporte en `reports`,
  manda un correo a `seguridad@pettgo.cl` (plantillas en `_lib/avisosForoPlantilla.ts`).
  Se autentica con el header `x-webhook-secret`; del cuerpo solo usa la tabla y el id, y el
  resto lo lee de la base con la service role. Un fallo de correo no afecta al foro.

Variables de entorno (Vercel): `FORO_WEBHOOK_SECRET` (obligatoria; el mismo valor que el
secreto `foro_webhook_secret` guardado en el Vault de Supabase), `SEGURIDAD_EMAIL`
(opcional, por defecto `seguridad@pettgo.cl`), más `RESEND_API_KEY` y `SITE_URL`.

El trigger llama a `https://www.pettgo.cl/api/foro/aviso` (con `www`: el dominio sin `www`
responde 308 y una llamada de base de datos no debe depender de seguir redirecciones).
Para rotar el secreto hay que cambiarlo a la vez en Vercel (y redesplegar) y en el Vault
(`vault.update_secret`).

## Autenticación de admin (`_lib/auth.ts`)

El frontend manda el `access_token` de la sesión de Supabase Auth en
`Authorization: Bearer <token>`. El servidor valida ese JWT contra Supabase y luego
revisa que `profiles.role` de esa cuenta sea `'admin'` — el mismo criterio que usa el
resto del sitio (`is_admin()`, `ProtectedRoute`). No depende de `ADMIN_EMAIL`: cualquier
cuenta con rol admin puede usar estas rutas.

## Hash de visitantes (`_lib/hash.ts`)

Para "vistas únicas" / "clics únicos" sin guardar IPs: se hashea (SHA-256)
`IP + user agent + día + un salt` derivado del propio `SUPABASE_SERVICE_ROLE_KEY` (no se
agregó una variable de entorno nueva solo para esto). El hash cambia todos los días, así
que no permite rastrear a una persona entre visitas de distintos días.

## Desarrollo local

`vite dev` no sirve estas funciones. Usa `vercel dev` (instrucciones en
`supabase/README.md`, sección "Probar en local").
