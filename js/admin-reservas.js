// Reservas (administrador): listado paginado con filtros del servidor y creación para un cliente.
if (API.requerirRol('administrador')) {
  const { el } = API;
  const tbody = document.getElementById('tb-reservas');
  const filtros = {
    estado: document.getElementById('f-estado'),
    desde: document.getElementById('f-desde'),
    hasta: document.getElementById('f-hasta'),
    cliente: document.getElementById('f-cliente'),
    mesa: document.getElementById('f-mesa'),
  };
  const formNueva = document.querySelector('#modal-nueva form');
  const alertaNueva = formNueva.querySelector('.alerta--error');
  const selCliente = document.getElementById('res-cliente');

  let clientes = new Map();
  let mesas = new Map();

  function filaReserva(r) {
    const href = `admin-detalle-reserva.html?codigo=${encodeURIComponent(r.codigo_reserva)}`;
    const mesa = mesas.get(r.id_mesa);
    return API.fila([
      ['Código', el('a', { class: 'codigo', href, text: r.codigo_reserva })],
      ['Cliente', (clientes.get(r.id_cliente) || {}).nombre_completo || `Cliente #${r.id_cliente}`],
      ['Mesa', mesa ? `Mesa ${mesa.numero_mesa}` : (r.id_mesa ? `Mesa #${r.id_mesa}` : 'Sin asignar')],
      ['Fecha y hora', API.formatearFecha(r.fecha_hora_inicio)],
      ['Personas', String(r.cantidad_personas)],
      ['Estado', API.etiquetaEstado(r.estado)],
      ['Acciones', el('div', { class: 'tabla__acciones' }, [el('a', { class: 'boton boton--pequeno', href, text: 'Ver detalle' })])],
    ]);
  }

  // Filtros del backend (Sprint 6): estado, fecha_inicio, fecha_fin, id_cliente e id_mesa.
  // fecha_fin incluye todo ese día (el backend compara contra fecha_fin + 1 día).
  const tabla = Paginacion.crear({
    tbody,
    ruta: '/api/v1/reservas',
    params: () => ({
      estado: filtros.estado.value,
      fecha_inicio: filtros.desde.value,
      fecha_fin: filtros.hasta.value,
      id_cliente: filtros.cliente.value,
      id_mesa: filtros.mesa.value,
    }),
    validar: (p) => (p.fecha_inicio && p.fecha_fin && p.fecha_fin < p.fecha_inicio
      ? 'La fecha "Hasta" debe ser igual o posterior a "Desde".' : null),
    fila: filaReserva,
    cargando: 'Cargando reservas…',
    vacio: 'Todavía no hay reservas registradas.',
    vacioFiltrado: 'Ninguna reserva coincide con los filtros.',
  });

  // Clientes, mesas y platillos completos para nombres y selectores.
  async function cargarCatalogos() {
    const [C, M, P] = await Promise.all([
      API.listarTodo('/api/v1/clientes'),
      Reservas.cargarMesas(),
      Reservas.cargarPlatillos(),
    ]);
    const porNombre = (a, b) => a.nombre_completo.localeCompare(b.nombre_completo, 'es');
    clientes = new Map(C.map((c) => [c.id_cliente, c]));
    mesas = new Map(M.map((m) => [m.id_mesa, m]));

    // Filtros
    C.slice().sort(porNombre).forEach((c) => {
      filtros.cliente.append(el('option', { value: c.id_cliente, text: c.nombre_completo }));
    });
    M.slice()
      .sort((a, b) => String(a.numero_mesa).localeCompare(String(b.numero_mesa), 'es', { numeric: true }))
      .forEach((m) => filtros.mesa.append(el('option', { value: m.id_mesa, text: Reservas.nombreMesa(m) })));

    // Formulario "Nueva reserva"
    const primera = selCliente.options[0];
    selCliente.replaceChildren(primera);
    C.filter((c) => c.activo).sort(porNombre).forEach((c) => {
      selCliente.append(el('option', { value: c.id_cliente, text: `${c.nombre_completo} — ${c.correo}` }));
    });
    Reservas.llenarSelectMesas(document.getElementById('res-mesa'), M);
    Reservas.pintarListaPlatillos(formNueva.querySelector('.lista-platillos'), P);
  }

  Object.values(filtros).forEach((f) => f.addEventListener('change', () => tabla.reiniciar()));
  document.getElementById('form-filtros').addEventListener('submit', (e) => e.preventDefault());

  // Buscar por código: abre directamente el detalle.
  document.getElementById('form-codigo').addEventListener('submit', (e) => {
    e.preventDefault();
    const codigo = document.getElementById('f-codigo').value.trim().toUpperCase();
    if (codigo) window.location.href = `admin-detalle-reserva.html?codigo=${encodeURIComponent(codigo)}`;
  });

  formNueva.addEventListener('submit', async (e) => {
    e.preventDefault();
    API.ocultarAlerta(alertaNueva);
    const boton = formNueva.querySelector('button[type="submit"]');
    let cuerpo;
    try {
      if (!selCliente.value) throw new Error('Selecciona el cliente de la reserva.');
      cuerpo = Reservas.cuerpoNuevaReserva(formNueva);
      cuerpo.id_cliente = Number(selCliente.value); // obligatorio para administradores
    } catch (err) {
      API.mostrarAlerta(alertaNueva, err.message);
      return;
    }
    API.setCargando(boton, true, 'Registrando…');
    try {
      const creada = API.datos(await API.post('/api/v1/reservas', cuerpo));
      API.avisoPendiente(`Reserva ${creada.codigo_reserva} registrada en estado Pendiente.`);
      window.location.href = `admin-detalle-reserva.html?codigo=${encodeURIComponent(creada.codigo_reserva)}`;
    } catch (err) {
      API.mostrarAlerta(alertaNueva, err.message);
    } finally {
      API.setCargando(boton, false);
    }
  });

  (async () => {
    API.filaMensaje(tbody, 'Cargando reservas…');
    try {
      await cargarCatalogos();
    } catch (err) {
      // Sin catálogos la tabla funciona igual; solo se muestran los números de cliente y mesa.
      API.mostrarAlerta(alertaNueva, err.message);
    }
    tabla.reiniciar();
  })();
}
