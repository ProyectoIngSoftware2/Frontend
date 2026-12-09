// Reservas (administrador): agenda del día, listado paginado con filtros del
// servidor y creación para un cliente con consulta de disponibilidad.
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

  // ----- Agenda del día (S4) ---------------------------------------------
  // Un solo día: fecha_inicio = fecha_fin = ese día (el backend suma un día
  // a fecha_fin, así que incluye todo el día). Ordenada por hora.
  const agendaFecha = document.getElementById('agenda-fecha');
  const agendaTbody = document.getElementById('tb-agenda');
  const agendaResumen = document.getElementById('agenda-resumen');
  const p2 = (n) => String(n).padStart(2, '0');
  const aISODia = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const hoy = () => aISODia(new Date());
  let peticionAgenda = 0;

  function moverDia(dias) {
    const [a, m, d] = (agendaFecha.value || hoy()).split('-').map(Number);
    agendaFecha.value = aISODia(new Date(a, m - 1, d + dias));
    cargarAgenda();
  }

  async function cargarAgenda() {
    const dia = agendaFecha.value || hoy();
    const id = ++peticionAgenda;
    API.filaMensaje(agendaTbody, 'Cargando agenda…');
    agendaResumen.textContent = '';
    try {
      const lista = (await API.listarTodo('/api/v1/reservas', { fecha_inicio: dia, fecha_fin: dia }))
        .sort((a, b) => new Date(a.fecha_hora_inicio) - new Date(b.fecha_hora_inicio));
      if (id !== peticionAgenda) return;
      const textoDia = new Date(`${dia}T12:00:00`).toLocaleDateString('es-HN', { weekday: 'long', day: 'numeric', month: 'long' });
      if (!lista.length) {
        API.filaMensaje(agendaTbody, 'No hay reservas para este día.');
        agendaResumen.textContent = textoDia;
        return;
      }
      const activas = lista.filter((r) => !['cancelada', 'rechazada'].includes(r.estado));
      const personas = activas.reduce((acc, r) => acc + Number(r.cantidad_personas || 0), 0);
      const pendientes = lista.filter((r) => r.estado === 'pendiente').length;
      agendaResumen.textContent = `${textoDia} · ${activas.length} ${activas.length === 1 ? 'reserva activa' : 'reservas activas'} · ${personas} ${personas === 1 ? 'persona' : 'personas'}${pendientes ? ` · ${pendientes} por aprobar` : ''}`;
      agendaTbody.replaceChildren(...lista.map((r) => {
        const href = `admin-detalle-reserva.html?codigo=${encodeURIComponent(r.codigo_reserva)}`;
        const inicio = new Date(r.fecha_hora_inicio);
        const mesa = mesas.get(r.id_mesa);
        return API.fila([
          ['Hora', `${p2(inicio.getHours())}:${p2(inicio.getMinutes())}`],
          ['Código', el('a', { class: 'codigo', href, text: r.codigo_reserva })],
          ['Cliente', (clientes.get(r.id_cliente) || {}).nombre_completo || `Cliente #${r.id_cliente}`],
          ['Mesa', mesa ? `Mesa ${mesa.numero_mesa}` : (r.id_mesa ? `Mesa #${r.id_mesa}` : 'Sin asignar')],
          ['Personas', String(r.cantidad_personas)],
          ['Duración', `${r.duracion_minutos} min`],
          ['Estado', API.etiquetaEstado(r.estado)],
        ]);
      }));
    } catch (err) {
      if (id === peticionAgenda) API.filaMensaje(agendaTbody, err.message);
    }
  }

  agendaFecha.addEventListener('change', cargarAgenda);
  document.getElementById('agenda-ant').addEventListener('click', () => moverDia(-1));
  document.getElementById('agenda-sig').addEventListener('click', () => moverDia(1));
  document.getElementById('agenda-hoy').addEventListener('click', () => { agendaFecha.value = hoy(); cargarAgenda(); });
  agendaFecha.value = hoy();

  // ----- Disponibilidad en "Nueva reserva" (S4, reutiliza js/disponibilidad.js) -----
  const dispFecha = document.getElementById('res-disp-fecha');
  const dispBoton = document.getElementById('res-disp-buscar');
  const dispResultado = document.getElementById('res-disp-resultado');
  const dispError = document.getElementById('res-disp-error');
  const campoFechaHora = document.getElementById('res-fecha');
  dispFecha.min = hoy();

  dispBoton.addEventListener('click', async () => {
    API.ocultarAlerta(dispError);
    API.setCargando(dispBoton, true, 'Consultando…');
    dispResultado.replaceChildren(el('div', { class: 'estado', text: 'Consultando horarios…' }));
    try {
      const resultado = await Disponibilidad.consultar({
        fecha: dispFecha.value,
        personas: document.getElementById('res-personas').value,
        duracion: document.getElementById('res-duracion').value,
      });
      Disponibilidad.pintar(dispResultado, resultado, {
        onElegir: ({ fecha, hora, mesasDisponibles }) => {
          campoFechaHora.value = `${fecha}T${hora}`;
          const nota = dispResultado.querySelector('.disp__nota');
          if (nota) nota.textContent = `Elegiste ${hora}: ${mesasDisponibles} ${mesasDisponibles === 1 ? 'mesa libre' : 'mesas libres'} a esa hora. Puedes asignar una mesa arriba o dejarla sin asignar.`;
        },
      });
      const nota = dispResultado.querySelector('.disp__nota');
      if (nota) nota.textContent = 'La disponibilidad es una referencia; el backend vuelve a validar al registrar la reserva.';
    } catch (err) {
      dispResultado.replaceChildren();
      API.mostrarError(dispError, err, () => dispBoton.click());
    } finally {
      API.setCargando(dispBoton, false);
    }
  });

  // Al abrir el modal, la consulta usa la misma fecha que "Fecha y hora" (o hoy).
  document.querySelector('.pagina-cab a[href="#modal-nueva"]').addEventListener('click', () => {
    dispFecha.value = (campoFechaHora.value || '').slice(0, 10) || hoy();
    dispResultado.replaceChildren();
    API.ocultarAlerta(dispError);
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
    cargarAgenda();
    tabla.reiniciar();
  })();
}
