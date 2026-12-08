# Control de gestión PettGo v2 · Guía de integración a pettgo.cl

Para: Gestión Tecnológica (Diego Guerra). Preparado por Gestión de Proyectos.
Esta guía reemplaza a `LEEME_integracion.md` y `esquema_gestion_operativa.sql`, que corresponden a la versión anterior (10 KPI en un solo nivel, porcentajes cargados a mano).

## Qué se entrega

| Archivo | Para qué |
| --- | --- |
| `gestion-operativa-v2.html` | Tablero completo en un solo archivo. Hoy guarda los datos en el navegador (`localStorage`, clave `pettgo-control-gestion-v2`). |
| `esquema_control_gestion_v2.sql` | Tablas, seguridad por filas, cálculo semanal automático (plantilla), informes automáticos y tareas programadas. Probado en PostgreSQL 16 con funciones de prueba en lugar de las de Supabase. |
| `datos_requeridos_v2.md` | Los 27 datos semanales que necesita el tablero, de dónde salen y qué falta registrar. **Empezar por este archivo.** |
| `LEEME_integracion_v2.md` | Esta guía. |

## Qué cambió respecto de la versión anterior

- **3 KPI primarios:** interés comercial en la vitrina, usuarios activos mensuales e ingreso recurrente mensual. Cada uno tiene KPI secundarios que lo explican, más 3 indicadores de gestión de área. Son 19 indicadores en total.
- **Se guardan datos de origen, no porcentajes.** Cada indicador se calcula en el momento para el período elegido (semana, mes, trimestre, año o rango). Así no se promedian porcentajes.
- **Semáforo por área con reglas objetivas.** La autoevaluación del reporte no cambia el color.
- **Informes general y personalizado**, con plantillas y una programación del envío semanal.
- **Funcionalidades no operativas.** Si la plataforma todavía no tiene cobro, encuesta o registro de agentes, sus indicadores aparecen como "No operativo" en lugar de un número inventado.

## Cómo está organizado el HTML

Pestañas: **Tablero · Indicadores · Áreas · Seguimiento · Informes · Datos · Configuración.**

Dentro del `<script>`:

| Bloque | Qué contiene |
| --- | --- |
| `Store` | La única capa de lectura y escritura. Es lo que hay que reemplazar para conectar Supabase |
| `VARS` | Los 27 datos semanales (código, tipo `flow` o `stock`, fuente) |
| `KPIS` | Catálogo de indicadores: definición, numerador, denominador, universo y función `calc(semanas)` |
| `FEATURES` | Funcionalidades que activan o desactivan indicadores (`cobro`, `encuesta`, `agentes`) |
| `rangeOf`, `prevPeriod` | Los períodos se arman con semanas completas. Una semana pertenece al mes o año donde cae su jueves (criterio ISO 8601) |
| `areaEval` | Reglas del semáforo por área |
| `buildReport` | Arma el PDF (jsPDF 2.5.1 y jsPDF-AutoTable 3.8.2 desde cdnjs) |

Correspondencia entre los datos del navegador y las tablas:

| En el HTML (`DB.…`) | Tabla |
| --- | --- |
| `config` | `cg_config` (programación en `cg_programacion_informe`) |
| `metas` | `cg_metas` |
| `data[semana][variable]` | `cg_datos_semana` (una fila por semana y variable) |
| `audit` | `cg_correcciones` (la llena un disparador) |
| `checks`, `incidents`, `tasks`, `decisions`, `actas`, `reports` | `cg_controles`, `cg_incidentes`, `cg_tareas`, `cg_decisiones`, `cg_actas`, `cg_reportes_area` |
| `templates` | `cg_plantillas_informe` |
| `reportLog`, `sendLog` | `cg_envios` |

## Pasos para integrarlo

1. **Revisar `datos_requeridos_v2.md`** y responder qué datos existen. Lo más importante:
   - el registro diario de ingresos de los tutores (sin él no se puede medir el KPI 2);
   - la fecha y el motivo de baja de las pymes;
   - la fecha de cancelación de las reservas;
   - las respuestas de la encuesta en Supabase.
2. **Aplicar el esquema** `esquema_control_gestion_v2.sql` como migración. Verificar que `public.is_admin()` sea la función que protege el panel. Si se aplicó el esquema anterior (`go_*`), se puede borrar: el v2 no lo usa.
3. **Completar la función `cg_calcular_semana`** (parte C del SQL) con los nombres reales de las tablas y descomentar cada línea a medida que exista el dato. Las variables sin cálculo automático se siguen cargando en la pestaña Datos.
4. **Llevar el tablero al panel.** El sitio es React + Vite + TypeScript. Lo más simple es portar el archivo como un componente de la ruta `/admin/control-gestion`, junto a "Gestión de Proyecto". Basta con reemplazar `Store.load()` y `Store.save()` por consultas con el cliente de Supabase y la sesión del administrador.
5. **Una sola fuente de cálculo.** Mover `VARS`, `KPIS`, `rangeOf` y `areaEval` a un módulo TypeScript compartido, por ejemplo `control-gestion/calculo.ts`. Ese mismo módulo lo usan la página y la función del informe automático, para que el tablero y el correo muestren exactamente los mismos números.
6. **Activar las tareas programadas** (parte E del SQL) cuando la función Edge esté lista.

## Informe semanal automático

Debe funcionar aunque nadie tenga abierto el tablero.

| Pieza | Qué hace |
| --- | --- |
| `pg_cron` diario | Ejecuta `cg_calcular_semana` para la semana en curso y la anterior |
| `pg_cron` cada hora | Llama a la función Edge `informe-semanal` con `pg_net`. La URL y la clave están en Vault |
| Función Edge `informe-semanal` | 1) Lee `cg_programacion_informe`. Si no está activa, o no es el día y la hora de Chile, termina. 2) Crea la fila en `cg_envios` para la semana anterior. El índice único evita los envíos duplicados. 3) Calcula los indicadores con el módulo compartido. 4) Arma el PDF y lo sube al bucket privado `informes`. 5) Envía el correo con Resend: PDF adjunto, o enlace firmado que vence en `dias_enlace` días. 6) Actualiza `estado` a `enviado` o `error` con el detalle |
| Resend | Ya se usa en la notificación de moderación. Verificar el dominio de envío y los límites del plan |

¿Por qué llamar cada hora y no fijar la hora en `pg_cron`? `pg_cron` trabaja en UTC y Chile cambia entre UTC−3 y UTC−4. Si la función compara la hora de Chile, el envío no se desfasa con el cambio de horario.

Alternativa: un flujo de n8n con disparador programado y nodo de correo. Es más simple, pero depende de que n8n esté siempre encendido y deja la lógica de cálculo fuera del módulo compartido.

## Qué funciona solo con el HTML y qué necesita conexión

| Función | Solo HTML | Necesita conexión |
| --- | --- | --- |
| Tablero, indicadores, semáforo, alertas, gráficos | Sí | No |
| Carga de datos, tareas, decisiones, actas, reportes y controles | Sí, en un solo navegador | Supabase, para que las siete personas vean lo mismo |
| Informes en PDF, plantillas, Excel y respaldo JSON | Sí | No |
| Carga automática de los datos semanales | No | Supabase + `cg_calcular_semana` |
| Envío automático del informe y su registro | No | `pg_cron` + función Edge + Resend |
| Acceso solo para administradores | No | Supabase Auth + RLS |

## Seguridad

- El HTML no contiene claves y no deben agregarse.
- La clave de servicio y la de Resend van en los secretos de la función Edge o en Vault. n8n usa su propia credencial guardada en n8n.
- Todas las tablas `cg_*` tienen RLS solo para administradores. Cada tutor solo puede insertar su propio ingreso en `registro_ingresos`.
- Los PDF se guardan en un bucket privado y se comparten con enlaces firmados que vencen.
- Los informes contienen datos agregados, no datos personales de tutores. No agregar nombres ni correos de usuarios al PDF.

## Pendiente de confirmar

- Los nombres reales de las tablas (ver las preguntas en `datos_requeridos_v2.md`).
- Si el KPI 2 cuenta solo a los tutores que inician sesión, o también a los visitantes anónimos. Hoy la vitrina se puede ver sin cuenta.
- La pasarela de pago (Mercado Pago o Flow) y el precio del plan.
- El dominio y el remitente de los correos del informe.
