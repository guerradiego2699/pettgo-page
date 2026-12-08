# Control de gestión (`/admin/control-gestion`)

Entregado por Gestión de Proyectos como `gestion-operativa-v2.html` (ver `docs/control-gestion/`).

- `tablero.js`: el motor del tablero (indicadores, semáforo por área, seguimiento, informes PDF/Excel), generado desde
  el HTML original con pocos cambios: recibe `store`, `jsPDF`, `XLSX` por parámetro y dibuja dentro de un shadow root.
  Los cálculos (`VARS`, `KPIS`, `rangeOf`, `areaEval`) siguen siendo los del original.
- `tablero.css` / `cuerpo.html`: estilos y estructura del tablero (aislados del resto del sitio por el shadow root).
- `mapeo.ts`: traducción entre el objeto del tablero y las tablas `cg_*` (sin dependencias, fácil de probar).
- `almacen.ts`: lee y escribe en Supabase, guardando solo las filas que cambiaron. Al abrir la página llama a
  `cg_actualizar` para calcular los datos que PettGo ya registra.
- Migración: `supabase/migrations/0019_control_gestion.sql` (tablas, RLS solo admin, cálculo semanal con las tablas reales).

## Datos que se calculan solos
visitas y clics (`eventos_producto`), pymes incorporadas/activas (`productos_pyme`), tutores registrados y nuevos
(`profiles`, rol `persona`), prestadores (`vets` + `specialists` aprobados) y usuarios activos (`registro_ingresos`,
que se llena al iniciar sesión desde `AuthContext`; hasta que haya historial queda "Sin dato").

## Pendiente
Reservas, encuesta, agentes de n8n, cobros, bajas de pymes y aprobaciones: se cargan a mano en la pestaña Datos.
El envío automático semanal del informe (pg_cron + función Edge + Resend) aún no está implementado.
