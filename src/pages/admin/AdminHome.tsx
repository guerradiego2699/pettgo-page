import { Link } from "react-router-dom"

function AdminHome() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="font-heading text-3xl font-bold text-ink-900">Panel de administrador</h1>
      <p className="mt-2 text-ink-500">Gestiona el contenido publicado en PettGo.</p>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          to="/admin/veterinarias"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            🩺
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Veterinarias</h2>
          <p className="mt-1 text-sm text-ink-500">Crear, editar y aprobar fichas de veterinarias.</p>
        </Link>
        <Link
          to="/admin/especialistas"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            ✂️
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Especialistas</h2>
          <p className="mt-1 text-sm text-ink-500">Crear, editar y aprobar fichas de especialistas.</p>
        </Link>
        <Link
          to="/admin/productos"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            🛍️
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Productos de pymes</h2>
          <p className="mt-1 text-sm text-ink-500">Proponer productos por correo y ver métricas de vistas y clics.</p>
        </Link>
        <Link
          to="/admin/tendencias"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            📈
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Tendencias</h2>
          <p className="mt-1 text-sm text-ink-500">Desempeño de productos e indicadores de la plataforma.</p>
        </Link>
        <Link
          to="/admin/informes"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            📄
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Informes</h2>
          <p className="mt-1 text-sm text-ink-500">Descargar o enviar por correo los informes de tendencias, calidad y mantenimiento.</p>
        </Link>
        <Link
          to="/admin/proyecto"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            🗂️
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Gestión de Proyecto</h2>
          <p className="mt-1 text-sm text-ink-500">Actividades, dependencias, riesgos, hitos y auditoría del equipo.</p>
        </Link>
        <Link
          to="/admin/control-gestion"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            🎯
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Control de gestión</h2>
          <p className="mt-1 text-sm text-ink-500">KPI, semáforo por área, tareas, decisiones e informes semanales del equipo.</p>
        </Link>
        <Link
          to="/admin/usuarios"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            👤
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Usuarios</h2>
          <p className="mt-1 text-sm text-ink-500">Asignar el rol de veterinaria o especialista a una cuenta.</p>
        </Link>
        <Link
          to="/admin/reportes"
          className="rounded-2xl border border-brand-100 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="text-2xl" aria-hidden="true">
            🚩
          </span>
          <h2 className="mt-3 font-heading text-lg font-bold text-ink-900">Moderación</h2>
          <p className="mt-1 text-sm text-ink-500">Revisar reportes de temas y respuestas del foro.</p>
        </Link>
      </div>
    </div>
  )
}

export default AdminHome
