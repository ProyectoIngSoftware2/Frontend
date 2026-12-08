// =====================================================================
// notificaciones.js | Notificaciones (componente compartido)
// Endpoints (con token):
//   GET   /api/v1/notificaciones            (paginado; filtros leida, fecha_desde)
//   PATCH /api/v1/notificaciones/{id}       body { "leida": true }
// Campos: id_notificacion, id_reserva, destinatario, tipo, mensaje, leida,
//   fecha_creacion, fecha_lectura.
//
// Detalles del Backend que este módulo compensa:
//  - Un cliente recibe TODAS las notificaciones de sus reservas, también las
//    dirigidas al administrador. Por eso se filtra por "destinatario" aquí.
//  - El filtro ?tipo= del listado solo acepta 4 tipos, pero la base de datos
//    guarda otros (aprobada, rechazada, mesa_asignada...). No se usa ?tipo=.
// Requiere js/api.js.
// =====================================================================

const Notificaciones = (() => {
  const { el } = API;
  const RENOVAR_MS = 60000;

  const TIPOS = {
    reserva_recibida: 'Reserva recibida',
    reserva_aprobada: 'Reserva aprobada',
    reserva_confirmada: 'Reserva confirmada',
    reserva_rechazada: 'Reserva rechazada',
    reserva_cancelada: 'Reserva cancelada',
    reserva_modificada: 'Reserva modificada',
    mesa_asignada: 'Mesa asignada',
    disponibilidad_cambiada: 'Disponibilidad cambiada',
  };
  const nombreTipo = (t) => TIPOS[t] || String(t || 'Aviso').replace(/_/g, ' ');

  // destinatario: 'cliente' -> solo las dirigidas al cliente;
  //               'staff'   -> las que NO son para el cliente (administración);
  //               'todas'   -> sin filtrar (vista completa del administrador).
  const paraDestinatario = (n, destinatario) => {
    if (destinatario === 'todas') return true;
    return destinatario === 'cliente' ? n.destinatario === 'cliente' : n.destinatario !== 'cliente';
  };

  // Todas las notificaciones del usuario (recorre las páginas del backend).
  // leida: true | false | undefined (todas)
  async function cargar({ destinatario = 'cliente', leida } = {}) {
    const params = {};
    if (leida === true || leida === false) params.leida = leida;
    const todas = await API.listarTodo('/api/v1/notificaciones', params);
    return todas.filter((n) => paraDestinatario(n, destinatario));
  }

  async function contarNoLeidas(destinatario = 'cliente') {
    return (await cargar({ destinatario, leida: false })).length;
  }

  async function marcarLeida(id) {
    return API.datos(await API.patch(`/api/v1/notificaciones/${id}`, { leida: true }));
  }

  // Marca varias de una en una (el backend no tiene una acción masiva).
  // Devuelve cuántas se pudieron marcar.
  async function marcarTodas(lista) {
    let hechas = 0;
    for (const n of lista) {
      if (n.leida) continue;
      try {
        await marcarLeida(n.id_notificacion);
        hechas += 1;
      } catch (err) {
        if (err.status === 401) throw err;
      }
    }
    return hechas;
  }

  // Campana con contador en la barra superior.
  //   Notificaciones.iniciarCampana({ destinatario: 'cliente', href: 'cliente-notificaciones.html' })
  function iniciarCampana({ destinatario = 'cliente', href, contenedor = document.querySelector('.topbar__der') } = {}) {
    if (!contenedor || !href || contenedor.querySelector('.campana')) return null;
    const contador = el('span', { class: 'campana__contador is-hidden', 'aria-hidden': 'true', text: '0' });
    const campana = el('a', { class: 'campana', href, 'aria-label': 'Notificaciones' }, [
      el('span', { class: 'campana__icono', 'aria-hidden': 'true', text: '🔔' }),
      el('span', { class: 'campana__texto', text: 'Avisos' }),
      contador,
    ]);
    contenedor.prepend(campana);

    async function actualizar() {
      try {
        const n = await contarNoLeidas(destinatario);
        contador.textContent = n > 99 ? '99+' : String(n);
        contador.classList.toggle('is-hidden', n === 0);
        campana.setAttribute('aria-label', n ? `Notificaciones: ${n} sin leer` : 'Notificaciones');
      } catch {
        // La campana es secundaria: si falla, no se molesta al usuario.
      }
    }
    actualizar();
    // Se vuelve a consultar cada minuto, solo si la pestaña está visible.
    setInterval(() => { if (document.visibilityState === 'visible') actualizar(); }, RENOVAR_MS);
    document.addEventListener('notificaciones:cambio', actualizar);
    return { actualizar };
  }

  // Avisa a la campana que el conteo cambió (tras marcar como leídas).
  const avisarCambio = () => document.dispatchEvent(new Event('notificaciones:cambio'));

  // La campana se enciende sola: en el área cliente (avisos para el cliente)
  // y en el área admin (avisos para administración, en el pie del menú lateral).
  document.addEventListener('DOMContentLoaded', () => {
    if (document.body.dataset.sinCampana !== undefined) return;
    if (!API.sesionVigente()) return;
    const { rol } = API.sesion();
    if (/\/Cliente\//i.test(window.location.pathname) && rol === 'cliente') {
      iniciarCampana({ destinatario: 'cliente', href: 'cliente-notificaciones.html' });
    } else if (/\/Admin\//i.test(window.location.pathname) && rol === 'administrador') {
      iniciarCampana({ destinatario: 'staff', href: 'admin-notificaciones.html', contenedor: document.querySelector('.sidebar__pie') });
    }
  });

  return { TIPOS, nombreTipo, cargar, contarNoLeidas, marcarLeida, marcarTodas, iniciarCampana, avisarCambio };
})();
