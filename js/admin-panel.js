// Panel del administrador: indicadores y próximas reservas.
// Los contadores usan pagination.total (limit=1), así no se descarga la lista completa.
if (API.requerirRol('administrador')) {
  const valores = document.querySelectorAll('.grid-indicadores .indicador__valor');
  const tbody = document.getElementById('tb-proximas');
  const publica = { publica: true };

  // Mismo orden que los indicadores del HTML.
  const contadores = [
    () => API.contar('/api/v1/reservas', { estado: 'pendiente' }),
    () => API.contar('/api/v1/reservas', { estado: 'aprobada' }),
    () => API.contar('/api/v1/reservas', { estado: 'confirmada' }),
    () => API.contar('/api/v1/reservas'),
    () => API.contar('/api/v1/clientes', { activo: true }),
    () => API.contar('/api/v1/catalogo/mesas', { activa: true, estado: 'disponible' }, publica),
    () => API.contar('/api/v1/catalogo/platillos', { disponible: true }, publica),
  ];

  const hoy = () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };

  async function cargarProximas() {
    API.filaMensaje(tbody, 'Cargando reservas…');
    try {
      // Desde hoy, ordenadas por fecha en el backend; se descartan las ya pasadas y las finalizadas.
      const { datos } = await API.listarPagina('/api/v1/reservas', { fecha_inicio: hoy(), limit: API.LIMITE_MAXIMO });
      const ahora = Date.now();
      const proximas = datos
        .filter((r) => new Date(r.fecha_hora_inicio).getTime() >= ahora && !API.ESTADOS_FINALES.includes(r.estado))
        .sort((a, b) => new Date(a.fecha_hora_inicio) - new Date(b.fecha_hora_inicio))
        .slice(0, 8);

      if (!proximas.length) {
        API.filaMensaje(tbody, 'No hay reservas próximas.');
        return;
      }

      // Solo se piden los clientes de estas filas (máximo 8).
      const ids = [...new Set(proximas.map((r) => r.id_cliente))];
      const clientes = await Promise.allSettled(ids.map((id) => API.get(`/api/v1/clientes/${id}`).then(API.datos)));
      const nombres = new Map();
      clientes.forEach((c, i) => { if (c.status === 'fulfilled' && c.value) nombres.set(ids[i], c.value.nombre_completo); });

      tbody.replaceChildren(
        ...proximas.map((r) => API.fila([
          ['Código', API.el('a', { class: 'codigo', href: `admin-detalle-reserva.html?codigo=${encodeURIComponent(r.codigo_reserva)}`, text: r.codigo_reserva })],
          ['Cliente', nombres.get(r.id_cliente) || `Cliente #${r.id_cliente}`],
          ['Fecha y hora', API.formatearFecha(r.fecha_hora_inicio)],
          ['Personas', String(r.cantidad_personas)],
          ['Estado', API.etiquetaEstado(r.estado)],
        ]))
      );
    } catch (err) {
      API.filaMensaje(tbody, err.message);
    }
  }

  (async () => {
    valores.forEach((v) => { v.textContent = '…'; });
    // Cada contador se carga por separado: si uno falla, los demás se muestran igual.
    const cifras = await Promise.allSettled(contadores.map((fn) => fn()));
    cifras.forEach((c, i) => {
      if (valores[i]) valores[i].textContent = c.status === 'fulfilled' ? String(c.value) : '—';
    });
  })();

  cargarProximas();
}
