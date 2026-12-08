// Notificaciones (administrador): todas las notificaciones del sistema.
// GET /api/v1/notificaciones?leida&fecha_desde  ·  PATCH /api/v1/notificaciones/{id} { leida: true }
// Reutiliza js/notificaciones.js (J2). Se filtran en el navegador:
//  - el destinatario (el backend no tiene ese filtro);
//  - el tipo, porque ?tipo= solo acepta 4 de los 8 tipos que guarda la base.
// leida y fecha_desde sí van al backend. La paginación es local (20 por página).
if (API.requerirRol('administrador')) {
  const { el } = API;
  const POR_PAGINA = 20;
  const DESTINATARIO = { cliente: 'Cliente', administrador: 'Administración', staff: 'Administración' };

  const filtros = {
    para: document.getElementById('nf-para'),
    tipo: document.getElementById('nf-tipo'),
    leida: document.getElementById('nf-leida'),
    desde: document.getElementById('nf-desde'),
  };
  const tbody = document.getElementById('tb-noti');
  const barra = document.getElementById('noti-paginacion');
  const alertaError = document.getElementById('noti-error');
  const alertaExito = document.getElementById('noti-exito');
  const botonTodas = document.getElementById('marcar-todas');

  // Tipos conocidos en el selector (orden del componente de Julissa).
  Object.entries(Notificaciones.TIPOS).forEach(([valor, texto]) => {
    filtros.tipo.append(el('option', { value: valor, text: texto }));
  });

  let todas = []; // lo que devolvió el backend (ya filtrado por leída y fecha)
  let lista = []; // después de destinatario y tipo
  let pagina = 0;

  const aBooleano = (v) => (v === 'true' ? true : v === 'false' ? false : undefined);

  // Mismos parámetros que Notificaciones.cargar, más fecha_desde.
  async function pedir() {
    const params = { leida: aBooleano(filtros.leida.value), fecha_desde: filtros.desde.value };
    return API.listarTodo('/api/v1/notificaciones', params);
  }

  function aplicarFiltrosLocales() {
    const para = filtros.para.value;
    const tipo = filtros.tipo.value;
    lista = todas
      .filter((n) => (para === 'todas' ? true : para === 'cliente' ? n.destinatario === 'cliente' : n.destinatario !== 'cliente'))
      .filter((n) => !tipo || n.tipo === tipo)
      .sort((a, b) => new Date(b.fecha_creacion) - new Date(a.fecha_creacion));
    const ultima = Math.max(0, Math.ceil(lista.length / POR_PAGINA) - 1);
    if (pagina > ultima) pagina = ultima;
    const sinLeer = lista.filter((n) => !n.leida).length;
    botonTodas.disabled = sinLeer === 0;
    botonTodas.textContent = sinLeer ? `Marcar ${sinLeer} como leídas` : 'Marcar como leídas';
  }

  function pintarBarra() {
    const total = lista.length;
    const desde = total ? pagina * POR_PAGINA + 1 : 0;
    const hasta = Math.min(total, (pagina + 1) * POR_PAGINA);
    const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    const anterior = el('button', { type: 'button', class: 'boton boton--pequeno', text: '← Anterior' });
    const siguiente = el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Siguiente →' });
    anterior.disabled = pagina === 0;
    siguiente.disabled = hasta >= total;
    anterior.addEventListener('click', () => { pagina -= 1; pintar(); });
    siguiente.addEventListener('click', () => { pagina += 1; pintar(); });
    const botones = el('div', { class: 'paginacion__botones' }, [anterior, siguiente]);
    botones.classList.toggle('is-hidden', total <= POR_PAGINA);
    barra.replaceChildren(
      el('span', { class: 'paginacion__info', text: paginas > 1 ? `Mostrando ${desde}–${hasta} de ${total} · Página ${pagina + 1} de ${paginas}` : `${total} ${total === 1 ? 'notificación' : 'notificaciones'}` }),
      botones
    );
    barra.classList.toggle('is-hidden', total === 0);
  }

  function filaNotificacion(n) {
    const accion = n.leida
      ? ''
      : el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Marcar como leída', onclick: (e) => marcarUna(n, e.currentTarget) });
    return API.fila([
      ['Fecha', API.formatearFecha(n.fecha_creacion)],
      ['Reserva', n.id_reserva ? `#${n.id_reserva}` : '—'],
      ['Dirigida a', DESTINATARIO[n.destinatario] || API.texto(n.destinatario)],
      ['Tipo', Notificaciones.nombreTipo(n.tipo)],
      ['Mensaje', API.texto(n.mensaje)],
      ['Estado', API.etiqueta(n.leida ? 'Leída' : 'Sin leer', n.leida ? 'muted' : 'warn')],
      ['Acciones', accion],
    ]);
  }

  function pintar() {
    if (!lista.length) {
      const hayFiltros = filtros.tipo.value || filtros.leida.value || filtros.desde.value || filtros.para.value !== 'todas';
      API.filaMensaje(tbody, hayFiltros ? 'Ninguna notificación coincide con los filtros.' : 'Todavía no hay notificaciones.');
    } else {
      tbody.replaceChildren(...lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map(filaNotificacion));
    }
    pintarBarra();
  }

  async function cargar() {
    API.ocultarAlerta(alertaError);
    API.filaMensaje(tbody, 'Cargando notificaciones…');
    barra.classList.add('is-hidden');
    try {
      todas = await pedir();
      aplicarFiltrosLocales();
      pintar();
    } catch (err) {
      tbody.replaceChildren();
      API.mostrarError(alertaError, err, cargar);
    }
  }

  async function marcarUna(n, boton) {
    API.ocultarAlerta(alertaError);
    API.setCargando(boton, true, 'Guardando…');
    try {
      await Notificaciones.marcarLeida(n.id_notificacion);
      Notificaciones.avisarCambio();
      await cargar();
    } catch (err) {
      API.setCargando(boton, false);
      API.mostrarError(alertaError, err);
    }
  }

  // Marca las notificaciones sin leer que cumplen los filtros actuales.
  botonTodas.addEventListener('click', async () => {
    API.ocultarAlerta(alertaError);
    API.setCargando(botonTodas, true, 'Marcando…');
    try {
      const hechas = await Notificaciones.marcarTodas(lista);
      API.mostrarAlerta(alertaExito, hechas ? `Marcaste ${hechas} ${hechas === 1 ? 'notificación' : 'notificaciones'} como leídas.` : 'No había notificaciones por marcar.', 4000);
      Notificaciones.avisarCambio();
    } catch (err) {
      API.mostrarError(alertaError, err);
    } finally {
      API.setCargando(botonTodas, false);
      await cargar();
    }
  });

  // destinatario y tipo filtran lo ya descargado; leída y fecha vuelven a consultar.
  [filtros.para, filtros.tipo].forEach((f) => f.addEventListener('change', () => { pagina = 0; aplicarFiltrosLocales(); pintar(); }));
  [filtros.leida, filtros.desde].forEach((f) => f.addEventListener('change', () => { pagina = 0; cargar(); }));
  document.getElementById('noti-filtros').addEventListener('submit', (e) => e.preventDefault());

  cargar();
}
