-- =====================================================================
-- Control de gestión PettGo (panel /admin/control-gestion)
-- Basado en esquema_control_gestion_v2.sql (Gestión de Proyectos), ajustado a las tablas reales:
--   · tutores        = profiles.role = 'persona'
--   · prestadores    = vets + specialists aprobados
--   · pymes          = productos_pyme (se identifican por pyme_email / pyme_nombre)
--   · visitas y clics = eventos_producto ('vista' y 'clic_tienda')
-- Todo es solo para administradores (public.is_admin()). Lo que aún no existe en la plataforma
-- (reservas, encuesta, agentes, cobros) queda como carga manual o "No operativo" en el tablero.
-- =====================================================================

-- ---------------------------------------------------------------------
-- A. Tablas del tablero
-- ---------------------------------------------------------------------

create table if not exists public.cg_config (
  id smallint primary key default 1 check (id = 1),
  inicio_operacion date not null,
  semanas_linea_base int not null default 4,
  umbral_amarillo_pct numeric not null default 10,
  precio_plan numeric not null default 0,
  pasarela text,
  umbral_gasto_estrategico numeric,
  dia_reunion smallint not null default 2 check (dia_reunion between 0 and 6),
  hora_reunion text not null default '10:00',
  plazo_reportes text not null default 'Domingo, 20:00',
  responsables jsonb not null default '{}'::jsonb,
  funcionalidades jsonb not null default '{"cobro": false, "encuesta": false, "agentes": false}'::jsonb,
  actualizado_en timestamptz not null default now()
);

create table if not exists public.cg_metas (
  kpi_id text primary key,
  meta numeric,
  actualizado_en timestamptz not null default now()
);

create table if not exists public.cg_datos_semana (
  semana date not null check (extract(isodow from semana) = 1),
  variable text not null check (variable in (
    'visitas','clics','pymesInc','pymesAct','pymesBaja',
    'mau','registrados','nuevos',
    'resAg','resCan','resCum','prestInc','prestAct','evalN','evalSum',
    'subsAct','subsNew','subsCan','cobInt','cobRech','pagos','boletas','iva',
    'agEj','agRes','aprobN','aprobH')),
  valor numeric not null check (valor >= 0),
  origen text not null default 'manual' check (origen in ('manual','automatico')),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid default auth.uid(),
  primary key (semana, variable)
);

create table if not exists public.cg_correcciones (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  semana date not null,
  variable text not null,
  valor_anterior numeric,
  valor_nuevo numeric,
  usuario uuid default auth.uid()
);

-- Solo se registran las correcciones manuales a semanas ya cerradas (igual que la pantalla "Datos").
create or replace function public.cg_registrar_correccion() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  lunes_actual date := (date_trunc('week', now() at time zone 'America/Santiago'))::date;
begin
  if old.semana >= lunes_actual or old.origen <> 'manual' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.valor is distinct from old.valor then
    insert into public.cg_correcciones (semana, variable, valor_anterior, valor_nuevo)
    values (old.semana, old.variable, old.valor, new.valor);
  elsif tg_op = 'DELETE' then
    insert into public.cg_correcciones (semana, variable, valor_anterior, valor_nuevo)
    values (old.semana, old.variable, old.valor, null);
  end if;
  return coalesce(new, old);
end $$;

-- La función del disparador no se llama por RPC
revoke all on function public.cg_registrar_correccion() from public, anon, authenticated;

drop trigger if exists cg_datos_semana_correccion on public.cg_datos_semana;
create trigger cg_datos_semana_correccion
  after update or delete on public.cg_datos_semana
  for each row execute function public.cg_registrar_correccion();

create table if not exists public.cg_controles (
  semana date not null,
  proceso_id text not null,
  item smallint not null,
  cumplido boolean not null default false,
  primary key (semana, proceso_id, item)
);

create table if not exists public.cg_incidentes (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  proceso text not null,
  area text not null,
  descripcion text not null,
  critico boolean not null default false,
  cerrado boolean not null default false
);

create table if not exists public.cg_tareas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  area text not null,
  responsable text,
  prioridad text not null check (prioridad in ('Crítica','Alta','Media','Baja')),
  origen text not null,
  vence date,
  estado text not null check (estado in ('Pendiente','En curso','Bloqueada','Terminada','Verificada')),
  criterio_cierre text,
  resultado text,
  creada date not null default current_date,
  cerrada date
);

create table if not exists public.cg_decisiones (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  decision text not null,
  nivel text not null check (nivel in ('Operativo','Táctico','Estratégico')),
  kpi_id text,
  motivo text,
  responsable text,
  revisar_el date
);

create table if not exists public.cg_actas (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  tipo text not null,
  asistentes text[] not null default '{}',
  notas text
);

create table if not exists public.cg_reportes_area (
  semana date not null,
  area text not null,
  logros text, problemas text, acciones text, apoyo text,
  autoevaluacion text not null check (autoevaluacion in ('good','warn','bad')),
  enviado_en date not null default current_date,
  primary key (semana, area)
);

create table if not exists public.cg_plantillas_informe (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  configuracion jsonb not null,
  creada_en timestamptz not null default now()
);

create table if not exists public.cg_programacion_informe (
  id smallint primary key default 1 check (id = 1),
  activo boolean not null default false,
  dia smallint not null default 1 check (dia between 0 and 6),
  hora time not null default '09:00',
  zona_horaria text not null default 'America/Santiago',
  destinatarios text[] not null default '{}',
  plantilla_id uuid references public.cg_plantillas_informe(id) on delete set null,
  entrega text not null default 'pdf' check (entrega in ('pdf','link')),
  dias_enlace smallint not null default 7,
  actualizado_en timestamptz not null default now()
);

-- Informes generados a mano ('manual', con modo y período) y envíos automáticos ('automatico').
create table if not exists public.cg_envios (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('automatico','manual')),
  periodo_inicio date not null,
  periodo_fin date not null,
  destinatarios text[] not null default '{}',
  estado text not null default 'pendiente' check (estado in ('pendiente','enviado','error')),
  error text,
  archivo text,
  intentos smallint not null default 0,
  creado_en timestamptz not null default now(),
  enviado_en timestamptz,
  modo text,
  periodo_texto text
);
create unique index if not exists cg_envios_auto_unico
  on public.cg_envios (periodo_inicio) where tipo = 'automatico';

-- ---------------------------------------------------------------------
-- B. Ingresos de tutores (para "Usuarios activos mensuales")
-- Supabase Auth guarda solo el último ingreso; aquí queda una fila por tutor y día.
-- La app la llena al iniciar sesión (src/context/AuthContext.tsx).
-- ---------------------------------------------------------------------
create table if not exists public.registro_ingresos (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null default (now() at time zone 'America/Santiago')::date,
  primary key (user_id, dia)
);

-- ---------------------------------------------------------------------
-- C. Seguridad: solo administradores
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['cg_config','cg_metas','cg_datos_semana','cg_correcciones','cg_controles',
    'cg_incidentes','cg_tareas','cg_decisiones','cg_actas','cg_reportes_area',
    'cg_plantillas_informe','cg_programacion_informe','cg_envios']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_admin', t);
  end loop;
end $$;

alter table public.registro_ingresos enable row level security;
drop policy if exists registro_ingresos_propio on public.registro_ingresos;
create policy registro_ingresos_propio on public.registro_ingresos
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists registro_ingresos_admin on public.registro_ingresos;
create policy registro_ingresos_admin on public.registro_ingresos
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- D. Cálculo semanal con las tablas reales
-- Un valor cargado a mano no se pisa: manda lo que corrigió una persona.
-- ---------------------------------------------------------------------
create or replace function public.cg_guardar(p_semana date, p_variable text, p_valor numeric)
returns void language sql security definer set search_path = public as $$
  insert into public.cg_datos_semana (semana, variable, valor, origen, actualizado_por)
  values (p_semana, p_variable, coalesce(p_valor, 0), 'automatico', null)
  on conflict (semana, variable) do update
    set valor = excluded.valor, actualizado_en = now(), actualizado_por = null
    where public.cg_datos_semana.origen = 'automatico';
$$;

create or replace function public.cg_calcular_semana(p_semana date)
returns void language plpgsql security definer set search_path = public as $$
declare
  ini timestamptz := (p_semana::timestamp) at time zone 'America/Santiago';        -- lunes 00:00 (Chile)
  fin timestamptz := ((p_semana + 7)::timestamp) at time zone 'America/Santiago';  -- lunes siguiente 00:00
  cierre date := p_semana + 6;                                                     -- domingo
begin
  -- Vitrina de productos (eventos_producto)
  perform public.cg_guardar(p_semana, 'visitas',
    (select count(*) from public.eventos_producto where tipo = 'vista' and creado_en >= ini and creado_en < fin));
  perform public.cg_guardar(p_semana, 'clics',
    (select count(*) from public.eventos_producto where tipo = 'clic_tienda' and creado_en >= ini and creado_en < fin));

  -- Pymes: se identifican por correo (o nombre si falta). El estado "publicado" es el de hoy:
  -- en semanas pasadas solo se puede aproximar con la fecha de archivado.
  perform public.cg_guardar(p_semana, 'pymesInc',
    (select count(distinct lower(coalesce(nullif(pyme_email, ''), pyme_nombre)))
       from public.productos_pyme where creado_en < fin));
  perform public.cg_guardar(p_semana, 'pymesAct',
    (select count(distinct lower(coalesce(nullif(pyme_email, ''), pyme_nombre)))
       from public.productos_pyme
      where estado = 'publicado' and creado_en < fin and (archivado_en is null or archivado_en >= fin)));

  -- Tutores (rol 'persona'; hoy no hay una marca para excluir cuentas de prueba)
  perform public.cg_guardar(p_semana, 'registrados',
    (select count(*) from public.profiles where role = 'persona' and created_at < fin));
  perform public.cg_guardar(p_semana, 'nuevos',
    (select count(*) from public.profiles where role = 'persona' and created_at >= ini and created_at < fin));

  -- Usuarios activos: solo desde que existe el registro de ingresos (si no, quedaría en 0 y engañaría)
  if exists (select 1 from public.registro_ingresos where dia <= cierre) then
    perform public.cg_guardar(p_semana, 'mau',
      (select count(distinct r.user_id)
         from public.registro_ingresos r join public.profiles p on p.id = r.user_id
        where p.role = 'persona' and r.dia between cierre - 29 and cierre));
  end if;

  -- Prestadores aprobados (veterinarias y especialistas)
  perform public.cg_guardar(p_semana, 'prestInc',
    (select (select count(*) from public.vets where status = 'approved' and created_at < fin)
          + (select count(*) from public.specialists where status = 'approved' and created_at < fin)));

  -- Sin fuente todavía (se cargan a mano o quedan sin dato): pymesBaja, reservas, agenda, encuesta,
  -- cobros, agentes y aprobaciones. Ver datos_requeridos_v2.md.
end $$;

revoke all on function public.cg_guardar(date, text, numeric) from public, anon, authenticated;
revoke all on function public.cg_calcular_semana(date) from public, anon, authenticated;

-- Punto de entrada para el panel: recalcula desde p_desde hasta la semana en curso (máx. 78 semanas).
create or replace function public.cg_actualizar(p_desde date)
returns integer language plpgsql security definer set search_path = public as $$
declare
  w date := date_trunc('week', p_desde::timestamp)::date;
  fin date := (date_trunc('week', now() at time zone 'America/Santiago'))::date;
  n integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  if w < fin - 7 * 77 then w := fin - 7 * 77; end if;
  while w <= fin loop
    perform public.cg_calcular_semana(w);
    w := w + 7;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.cg_actualizar(date) from public, anon;
grant execute on function public.cg_actualizar(date) to authenticated;
