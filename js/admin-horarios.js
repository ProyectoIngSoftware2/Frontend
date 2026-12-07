// Horarios y bloqueos (administrador).
// Horarios: GET/POST /api/v1/catalogo/horarios · PATCH/DELETE /api/v1/catalogo/horarios/{id}
//   { dia_semana 1-7, hora_apertura "HH:MM", hora_cierre "HH:MM", intervalo_minutos 1-1440, activo }
//   DELETE desactiva el horario.
// Bloqueos: GET/POST /api/v1/catalogo/bloqueos · PATCH/DELETE /api/v1/catalogo/bloqueos/{id}
//   { id_mesa (null = todas), inicio ISO con zona, fin ISO con zona, motivo 1-180 }
//   DELETE elimina el bloqueo.
if (API.requerirRol('administrador')) {
  const { el } = API;
  const DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const hhmm = (v) => (v ? String(v).slice(0, 5) : '');
  const alertaExito = document.getElementById('alerta-exito');

  // ----- Mesas (para el selector y los nombres en la tabla) -------------

  const mesas = new Map();
  const nombreMesa = (id) => {
    if (id === null || id === undefined) return 'Todas (general)';
    const m = mesas.get(id);
    return m ? `Mesa ${m.numero_mesa}` : `Mesa #${id}`;
  };

  async function cargarMesas() {
    try {
      const lista = await API.listarTodo('/api/v1/catalogo/mesas', {}, { publica: true });
      lista
        .sort((a, b) => String(a.numero_mesa).localeCompare(String(b.numero_mesa), 'es', { numeric: true }))
        .forEach((m) => {
          mesas.set(m.id_mesa, m);
          const texto = `Mesa ${m.numero_mesa}${m.ubicacion ? ` · ${m.ubicacion}` : ''}`;
          document.getElementById('bf-mesa').append(el('option', { value: m.id_mesa, text: texto }));
          if (m.activa) document.getElementById('b-mesa').append(el('option', { value: m.id_mesa, text: texto }));
        });
    } catch {
      // Sin mesas sigue disponible el bloqueo general.
    }
  }

  // ----- Confirmación genérica ------------------------------------------

  const formConfirmar = document.querySelector('#modal-confirmar form');
  const tituloConfirmar = document.querySelector('#modal-confirmar .modal__cab h2');
  const textoConfirmar = document.querySelector('#modal-confirmar .modal__cuerpo p');
  const botonConfirmar = formConfirmar.querySelector('button[type="submit"]');
  const alertaConfirmar = formConfirmar.querySelector('.alerta--error');
  let accionConfirmar = null;

  function confirmar(titulo, texto, etiquetaBoton, accion) {
    tituloConfirmar.textContent = titulo;
    textoConfirmar.textContent = texto;
    botonConfirmar.textContent = etiquetaBoton;
    API.ocultarAlerta(alertaConfirmar);
    accionConfirmar = accion;
    API.abrirModal('modal-confirmar');
  }

  formConfirmar.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!accionConfirmar) return;
    API.setCargando(botonConfirmar, true, 'Procesando…');
    try {
      const mensaje = await accionConfirmar();
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, mensaje, 4000);
    } catch (err) {
      API.mostrarAlerta(alertaConfirmar, err.message);
    } finally {
      API.setCargando(botonConfirmar, false);
    }
  });

  // ===== Horarios =========================================================

  const tbHorarios = document.getElementById('tb-horarios');
  const hFiltros = { dia: document.getElementById('hf-dia'), activo: document.getElementById('hf-activo') };
  const hForm = document.querySelector('#modal-horario form');
  const hTitulo = document.querySelector('#modal-horario .modal__cab h2');
  const hAlerta = hForm.querySelector('.alerta--error');
  const hCampos = {
    dia: document.getElementById('h-dia'),
    apertura: document.getElementById('h-apertura'),
    cierre: document.getElementById('h-cierre'),
    intervalo: document.getElementById('h-intervalo'),
  };
  let horarioEditando = null;

  const paramsHorarios = () => ({ dia_semana: hFiltros.dia.value, activo: hFiltros.activo.value });

  function filaHorario(h) {
    const activo = h.activo !== false;
    const acciones = [el('a', { class: 'boton boton--pequeno', href: '#modal-horario', text: 'Editar', onclick: () => abrirHorario(h) })];
    acciones.push(activo
      ? el('button', { type: 'button', class: 'boton boton--pequeno boton--peligro', text: 'Desactivar', onclick: () => desactivarHorario(h) })
      : el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Reactivar', onclick: (e) => reactivarHorario(h, e.currentTarget) }));
    return API.fila([
      ['Día', DIAS[h.dia_semana] || API.texto(h.dia_semana)],
      ['Apertura', hhmm(h.hora_apertura)],
      ['Cierre', hhmm(h.hora_cierre)],
      ['Intervalo', h.intervalo_minutos != null ? `${h.intervalo_minutos} min` : '—'],
      ['Estado', activo ? API.etiqueta('Activo', 'ok') : API.etiqueta('Inactivo', 'muted')],
      ['Acciones', el('div', { class: 'tabla__acciones' }, acciones)],
    ]);
  }

  async function cargarHorarios() {
    API.filaMensaje(tbHorarios, 'Cargando horarios…');
    try {
      const horarios = await API.listarTodo('/api/v1/catalogo/horarios', paramsHorarios(), { publica: true });
      if (!horarios.length) {
        const hayFiltros = Object.values(paramsHorarios()).some(Boolean);
        API.filaMensaje(tbHorarios, hayFiltros ? 'Ningún horario coincide con los filtros.' : 'Todavía no hay horarios configurados.');
        return;
      }
      tbHorarios.replaceChildren(...horarios.map(filaHorario));
    } catch (err) {
      API.filaMensaje(tbHorarios, err.message);
    }
  }

  function abrirHorario(h) {
    horarioEditando = h;
    API.ocultarAlerta(hAlerta);
    hTitulo.textContent = h ? `Editar horario del ${DIAS[h.dia_semana]}` : 'Nuevo horario';
    hCampos.dia.value = h ? String(h.dia_semana) : '1';
    hCampos.apertura.value = h ? hhmm(h.hora_apertura) : '';
    hCampos.cierre.value = h ? hhmm(h.hora_cierre) : '';
    hCampos.intervalo.value = h ? h.intervalo_minutos : 30;
  }

  function desactivarHorario(h) {
    confirmar('Desactivar horario', `¿Desactivar el horario del ${DIAS[h.dia_semana]} (${hhmm(h.hora_apertura)} a ${hhmm(h.hora_cierre)})?`, 'Desactivar', async () => {
      await API.delete(`/api/v1/catalogo/horarios/${h.id_horario}`);
      await cargarHorarios();
      return 'El horario fue desactivado.';
    });
  }

  async function reactivarHorario(h, boton) {
    API.setCargando(boton, true, 'Reactivando…');
    try {
      await API.patch(`/api/v1/catalogo/horarios/${h.id_horario}`, { activo: true });
      API.mostrarAlerta(alertaExito, 'El horario fue reactivado.', 4000);
      await cargarHorarios();
    } catch (err) {
      API.mostrarAlerta(alertaExito, err.message, 6000);
      API.setCargando(boton, false);
    }
  }

  hForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const valores = {
      dia_semana: Number(hCampos.dia.value),
      hora_apertura: hhmm(hCampos.apertura.value),
      hora_cierre: hhmm(hCampos.cierre.value),
      intervalo_minutos: Number(hCampos.intervalo.value),
    };
    if (!valores.hora_apertura || !valores.hora_cierre) return API.mostrarAlerta(hAlerta, 'Indica la hora de apertura y la de cierre.');
    if (valores.hora_cierre <= valores.hora_apertura) return API.mostrarAlerta(hAlerta, 'La hora de cierre debe ser posterior a la de apertura.');
    if (!Number.isInteger(valores.intervalo_minutos) || valores.intervalo_minutos < 1 || valores.intervalo_minutos > 1440) {
      return API.mostrarAlerta(hAlerta, 'El intervalo debe ser un número entero entre 1 y 1440 minutos.');
    }

    let peticion;
    if (horarioEditando) {
      const actual = {
        dia_semana: horarioEditando.dia_semana,
        hora_apertura: hhmm(horarioEditando.hora_apertura),
        hora_cierre: hhmm(horarioEditando.hora_cierre),
        intervalo_minutos: horarioEditando.intervalo_minutos,
      };
      const cambios = {};
      Object.entries(valores).forEach(([k, v]) => { if (v !== actual[k]) cambios[k] = v; });
      if (!Object.keys(cambios).length) return API.cerrarModal();
      peticion = () => API.patch(`/api/v1/catalogo/horarios/${horarioEditando.id_horario}`, cambios);
    } else {
      peticion = () => API.post('/api/v1/catalogo/horarios', { ...valores, activo: true });
    }

    const boton = hForm.querySelector('button[type="submit"]');
    API.setCargando(boton, true);
    try {
      await peticion();
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, horarioEditando ? 'El horario se actualizó.' : 'El horario se creó.', 4000);
      await cargarHorarios();
    } catch (err) {
      API.mostrarAlerta(hAlerta, err.message);
    } finally {
      API.setCargando(boton, false);
    }
  });

  // ===== Bloqueos =========================================================

  const tbBloqueos = document.getElementById('tb-bloqueos');
  const bFiltros = {
    mesa: document.getElementById('bf-mesa'),
    desde: document.getElementById('bf-desde'),
    hasta: document.getElementById('bf-hasta'),
  };
  const bForm = document.querySelector('#modal-bloqueo form');
  const bTitulo = document.querySelector('#modal-bloqueo .modal__cab h2');
  const bAlerta = bForm.querySelector('.alerta--error');
  const bCampos = {
    mesa: document.getElementById('b-mesa'),
    inicio: document.getElementById('b-inicio'),
    fin: document.getElementById('b-fin'),
    motivo: document.getElementById('b-motivo'),
  };
  let bloqueoEditando = null;

  const paramsBloqueos = () => ({
    id_mesa: bFiltros.mesa.value,
    fecha_inicio: bFiltros.desde.value,
    fecha_fin: bFiltros.hasta.value,
  });

  function filaBloqueo(b) {
    return API.fila([
      ['Mesa', nombreMesa(b.id_mesa)],
      ['Inicio', API.formatearFecha(b.inicio)],
      ['Fin', API.formatearFecha(b.fin)],
      ['Motivo', API.texto(b.motivo)],
      ['Acciones', el('div', { class: 'tabla__acciones' }, [
        el('a', { class: 'boton boton--pequeno', href: '#modal-bloqueo', text: 'Editar', onclick: () => abrirBloqueo(b) }),
        el('button', { type: 'button', class: 'boton boton--pequeno boton--peligro', text: 'Eliminar', onclick: () => eliminarBloqueo(b) }),
      ])],
    ]);
  }

  async function cargarBloqueos() {
    if (bFiltros.desde.value && bFiltros.hasta.value && bFiltros.hasta.value < bFiltros.desde.value) {
      API.filaMensaje(tbBloqueos, 'La fecha "Hasta" debe ser igual o posterior a "Desde".');
      return;
    }
    API.filaMensaje(tbBloqueos, 'Cargando bloqueos…');
    try {
      const bloqueos = await API.listarTodo('/api/v1/catalogo/bloqueos', paramsBloqueos(), { publica: true });
      if (!bloqueos.length) {
        const hayFiltros = Object.values(paramsBloqueos()).some(Boolean);
        API.filaMensaje(tbBloqueos, hayFiltros ? 'Ningún bloqueo coincide con los filtros.' : 'No hay bloqueos registrados.');
        return;
      }
      tbBloqueos.replaceChildren(...bloqueos.map(filaBloqueo));
    } catch (err) {
      API.filaMensaje(tbBloqueos, err.message);
    }
  }

  function abrirBloqueo(b) {
    bloqueoEditando = b;
    API.ocultarAlerta(bAlerta);
    bTitulo.textContent = b ? 'Editar bloqueo' : 'Nuevo bloqueo';
    bCampos.mesa.value = b && b.id_mesa != null ? String(b.id_mesa) : '';
    bCampos.inicio.value = b ? API.isoAFechaLocal(b.inicio) : '';
    bCampos.fin.value = b ? API.isoAFechaLocal(b.fin) : '';
    bCampos.motivo.value = b ? b.motivo || '' : '';
  }

  function eliminarBloqueo(b) {
    confirmar('Eliminar bloqueo', `¿Eliminar el bloqueo "${b.motivo}" (${nombreMesa(b.id_mesa)})? Esta acción no se puede deshacer.`, 'Eliminar', async () => {
      await API.delete(`/api/v1/catalogo/bloqueos/${b.id_bloqueo}`);
      await cargarBloqueos();
      return 'El bloqueo fue eliminado.';
    });
  }

  bForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const motivo = bCampos.motivo.value.trim();
    if (!bCampos.inicio.value || !bCampos.fin.value) return API.mostrarAlerta(bAlerta, 'Indica la fecha y hora de inicio y de fin.');
    if (new Date(bCampos.fin.value) <= new Date(bCampos.inicio.value)) return API.mostrarAlerta(bAlerta, 'El fin del bloqueo debe ser posterior al inicio.');
    if (!motivo) return API.mostrarAlerta(bAlerta, 'Escribe el motivo del bloqueo.');

    const valores = {
      id_mesa: bCampos.mesa.value ? Number(bCampos.mesa.value) : null,
      inicio: API.fechaLocalAISO(bCampos.inicio.value),
      fin: API.fechaLocalAISO(bCampos.fin.value),
      motivo,
    };

    let peticion;
    if (bloqueoEditando) {
      const cambios = {};
      if (valores.id_mesa !== (bloqueoEditando.id_mesa ?? null)) cambios.id_mesa = valores.id_mesa;
      if (bCampos.inicio.value !== API.isoAFechaLocal(bloqueoEditando.inicio)) cambios.inicio = valores.inicio;
      if (bCampos.fin.value !== API.isoAFechaLocal(bloqueoEditando.fin)) cambios.fin = valores.fin;
      if (motivo !== bloqueoEditando.motivo) cambios.motivo = motivo;
      if (!Object.keys(cambios).length) return API.cerrarModal();
      peticion = () => API.patch(`/api/v1/catalogo/bloqueos/${bloqueoEditando.id_bloqueo}`, cambios);
    } else {
      peticion = () => API.post('/api/v1/catalogo/bloqueos', valores);
    }

    const boton = bForm.querySelector('button[type="submit"]');
    API.setCargando(boton, true);
    try {
      await peticion();
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, bloqueoEditando ? 'El bloqueo se actualizó.' : 'El bloqueo se creó.', 4000);
      await cargarBloqueos();
    } catch (err) {
      API.mostrarAlerta(bAlerta, err.message);
    } finally {
      API.setCargando(boton, false);
    }
  });

  // ===== Arranque =========================================================

  document.getElementById('btn-nuevo-horario').addEventListener('click', () => abrirHorario(null));
  document.getElementById('btn-nuevo-bloqueo').addEventListener('click', () => abrirBloqueo(null));
  if (window.location.hash === '#modal-horario') abrirHorario(null);
  if (window.location.hash === '#modal-bloqueo') abrirBloqueo(null);
  if (window.location.hash === '#modal-confirmar') API.cerrarModal();

  Object.values(hFiltros).forEach((f) => f.addEventListener('change', cargarHorarios));
  Object.values(bFiltros).forEach((f) => f.addEventListener('change', cargarBloqueos));
  document.querySelectorAll('.filtros').forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));

  cargarHorarios();
  cargarMesas().then(cargarBloqueos);
}
