# Control de gestión PettGo v2 · Datos que la plataforma debe registrar

Para: Gestión Tecnológica (Diego Guerra). Preparado por Gestión de Proyectos.
Acompaña a `gestion-operativa-v2.html`, `esquema_control_gestion_v2.sql` y `LEEME_integracion_v2.md`.

## Para qué sirve este documento

El tablero v2 no guarda porcentajes. Guarda **27 datos de origen por semana** (lunes a domingo) y calcula cada indicador con ellos, para cualquier período. Este documento lista esos datos, de dónde deberían salir y qué hay que confirmar o agregar en la plataforma.

Necesito que marques en la columna **Estado** de cada fila una de estas opciones:

- **Existe:** el dato ya se guarda y se puede consultar.
- **Falta campo:** la tabla existe, pero falta una columna o una fecha.
- **No existe:** hay que crear el registro.

Los nombres de tablas que aparecen aquí son supuestos (por ejemplo `reservas` o `pymes`). Corrígelos por los reales.

Tipo de dato:

- **Total semana:** se cuenta lo que ocurrió entre el lunes 00:00 y el domingo 23:59, hora de Chile.
- **Al cierre:** se toma el valor del domingo 23:59.

## 1. Vitrina de productos

| Código | Dato | Tipo | Fuente supuesta | Qué se necesita | Estado |
| --- | --- | --- | --- | --- | --- |
| `visitas` | Visitas a fichas de producto | Total semana | Agente de Tendencias | Que Tendencias guarde cada visita con fecha, o un total diario | |
| `clics` | Clics en "Ver en tienda" | Total semana | Agente de Tendencias | Ídem, para cada clic | |
| `pymesInc` | Pymes incorporadas | Al cierre | `pymes` | Fecha de alta y fecha de baja de cada pyme | |
| `pymesAct` | Pymes con al menos un producto publicado | Al cierre | `pymes` + `productos` | Estado "publicado" del producto y su fecha | |
| `pymesBaja` | Pymes que dejaron PettGo en la semana | Total semana | `pymes` | **Nuevo:** `fecha_baja` y `motivo_baja` (pedido por el profesor) | |

## 2. Tutores

| Código | Dato | Tipo | Fuente supuesta | Qué se necesita | Estado |
| --- | --- | --- | --- | --- | --- |
| `mau` | Tutores con al menos un ingreso en los últimos 30 días | Al cierre | `registro_ingresos` | **Clave.** Supabase Auth guarda solo el último ingreso (`last_sign_in_at`) y no sirve para contar semanas pasadas. Hace falta una tabla con una fila por tutor y día en que entra (ver el SQL) | |
| `registrados` | Tutores registrados | Al cierre | `profiles` | Rol "tutor" en `profiles.role` y fecha de creación. Excluir cuentas de prueba (¿hay una marca?) | |
| `nuevos` | Tutores nuevos en la semana | Total semana | `profiles` | Fecha de creación de la cuenta | |

## 3. Reservas y prestadores

| Código | Dato | Tipo | Fuente supuesta | Qué se necesita | Estado |
| --- | --- | --- | --- | --- | --- |
| `resAg` | Reservas creadas | Total semana | `reservas` | Fecha de creación de la reserva | |
| `resCan` | Reservas canceladas | Total semana | `reservas` | Estado "cancelada" y **fecha de cancelación** | |
| `resCum` | Citas con fecha en la semana y no canceladas | Total semana | `reservas` | Fecha de la cita y estado. La plataforma no registra si la atención se realizó; esta es la aproximación acordada | |
| `prestInc` | Prestadores incorporados | Al cierre | `profiles` o `prestadores` | Fecha de alta y de baja | |
| `prestAct` | Prestadores con horas disponibles en su agenda | Al cierre | `agenda` / disponibilidad | Bloques disponibles con fecha futura | |
| `evalN` | Encuestas respondidas | Total semana | Hoy Google Sheets (n8n) | **Nuevo:** que n8n escriba cada respuesta en `encuesta_respuestas` en Supabase | |
| `evalSum` | Suma de los puntajes (1 a 5) | Total semana | `encuesta_respuestas` | Ídem | |

## 4. Plan pagado y cobros

Hoy no hay cobro. Estos datos se activan cuando exista la pasarela. Mientras tanto, el tablero los muestra como "No operativo".

| Código | Dato | Tipo | Fuente supuesta | Qué se necesita | Estado |
| --- | --- | --- | --- | --- | --- |
| `subsAct` | Suscripciones pagadas activas | Al cierre | `suscripciones` | Estado y fechas de inicio y término de cada suscripción | |
| `subsNew` | Tutores que pasaron de gratuito a pagado | Total semana | `suscripciones` | Fecha de inicio de la suscripción pagada | |
| `subsCan` | Suscripciones canceladas | Total semana | `suscripciones` | Fecha de cancelación | |
| `cobInt` | Cobros intentados | Total semana | Webhook de la pasarela → `pagos` | Una fila por intento con su resultado | |
| `cobRech` | Cobros rechazados | Total semana | `pagos` | Ídem | |
| `pagos` | Pagos recibidos | Total semana | `pagos` | Ídem | |
| `boletas` | Boletas emitidas | Total semana | Carga manual (Finanzas) | Sigue manual hasta tener un proveedor con API | |
| `iva` | IVA débito del período | Total semana | Carga manual (Finanzas) | Manual | |

## 5. Operación interna

| Código | Dato | Tipo | Fuente supuesta | Qué se necesita | Estado |
| --- | --- | --- | --- | --- | --- |
| `agEj` | Ejecuciones de los agentes de n8n | Total semana | `registro_agentes` | Nodo final en cada flujo (Agenda, Recomendador, Evaluador) que escriba una fila | |
| `agRes` | Ejecuciones resueltas sin intervención | Total semana | `registro_agentes` | Campo `resultado = 'resuelto'` | |
| `aprobN` | Altas y productos aprobados | Total semana | `pymes`, `prestadores`, `productos` | Fecha de envío y **fecha de aprobación** | |
| `aprobH` | Horas totales entre envío y aprobación | Total semana | Ídem | Ídem | |

## 6. Cómo se usan estos datos

| KPI o indicador | Fórmula con los códigos |
| --- | --- |
| **Interés comercial en la vitrina** (KPI 1) | Σ`clics` ÷ Σ`visitas` × 100 |
| Pymes que dejan PettGo | Σ`pymesBaja` ÷ `pymesInc` de la semana anterior al período × 100 |
| **Usuarios activos mensuales** (KPI 2) | `mau` al cierre |
| Satisfacción con prestadores | Σ`evalSum` ÷ Σ`evalN` |
| **Ingreso recurrente mensual** (KPI 3) | `subsAct` al cierre × precio del plan |
| Conversión al plan pagado | Σ`subsNew` ÷ (`mau` − `subsAct` de la semana anterior al período) × 100 |

En estas fórmulas, Σ es la suma de las semanas del período. El detalle de todos los indicadores está en cada ficha de la pestaña Indicadores del HTML y en la hoja "Catalogo" de la exportación a Excel.

## 7. Preguntas para Diego

1. ¿Cuáles son los nombres reales de las tablas de reservas, pymes, productos, prestadores y agenda?
2. ¿Se guarda la fecha en que se cancela una reserva, o solo el estado?
3. ¿Hay forma de distinguir las cuentas de prueba de las reales?
4. ¿Tendencias guarda cada visita y cada clic con fecha, o solo los totales acumulados?
5. ¿El flujo de n8n de la encuesta puede escribir también en Supabase, además de Google Sheets?
6. ¿`registro_agentes` ya está implementado en los flujos de n8n, o solo existe en la propuesta anterior?
7. ¿Se aplicó en Supabase el esquema anterior (`esquema_gestion_operativa.sql`, tablas `go_*`)? Si no se aplicó, no hace falta: lo reemplaza el v2.
