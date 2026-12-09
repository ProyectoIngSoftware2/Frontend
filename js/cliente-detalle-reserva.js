// Detalle de reserva (cliente): ver, modificar o cancelar su propia reserva.
// El backend responde 404 si el código no existe o es de otro cliente.
if (API.requerirRol('cliente')) {
  const codigo = (API.parametro('codigo') || '').trim().toUpperCase();
  const alertaExito = document.querySelector('.pila > .alerta--exito');
  const formModificar = document.querySelector('#modal-modificar form');
  const formCancelar = document.querySelector('#modal-cancelar form');
  const alertaModificar = Reservas.alertaModal('modal-modificar');
  const alertaCancelar = Reservas.alertaModal('modal-cancelar');
  const alertaError = API.el('div', { class: 'alerta alerta--error is-hidden', role: 'alert' }, [API.el('span')]);
  alertaExito.after(alertaError);

  let reserva = null;

  const OCULTABLES = '.pila > .tarjeta, .pagina-cab .tabla__acciones a:not([href="cliente-consultar.html"]), .pagina-cab h1 + p';
  const secLectura = document.getElementById('sec-platillos');
  const secEdicion = document.getElementById('sec-platillos-ed');
  const cuerpoEdicion = document.getElementById('platillos-ed');
  const alertaPlatillos = document.getElementById('platillos-error');

  function ocultarContenido(titulo) {
    document.querySelectorAll(OCULTABLES).forEach((n) => n.classList.add('is-hidden'));
    if (titulo) document.querySelector('.pagina-cab h1').textContent = titulo;
  }

  // Editor de platillos solo si el estado lo permite (pendiente o aprobada).
  async function pintarPlatillos(detalle) {
    API.ocultarAlerta(alertaPlatillos);
    if (!PlatillosReserva.puedeModificar(reserva.estado)) {
      secEdicion.classList.add('is-hidden');
      secLectura.classList.remove('is-hidden');
      return;
    }
    try {
      await PlatillosReserva.montar(cuerpoEdicion, { codigo, alerta: alertaPlatillos, exito: alertaExito, onCambio: cargar });
      secLectura.classList.add('is-hidden');
      secEdicion.classList.remove('is-hidden');
    } catch (err) {
      // Si el editor no carga, se deja la vista de solo lectura.
      secEdicion.classList.add('is-hidden');
      secLectura.classList.remove('is-hidden');
      API.mostrarError(alertaError, err, cargar);
    }
  }

  async function cargar() {
    API.ocultarAlerta(alertaError);
    if (!codigo) {
      ocultarContenido('Reserva no encontrada');
      API.mostrarAlerta(alertaError, 'Escribe un código de reserva para consultarla.');
      return;
    }
    try {
      const [detalle, mesas] = await Promise.all([Reservas.cargarDetalle(codigo), Reservas.cargarMesas().catch(() => [])]);
      document.querySelectorAll(OCULTABLES).forEach((n) => n.classList.remove('is-hidden'));
      secEdicion.classList.add('is-hidden');
      reserva = detalle.data;
      MisReservas.agregar(reserva.codigo_reserva);
      const mesa = mesas.find((m) => m.id_mesa === reserva.id_mesa);
      Reservas.pintarCabecera(reserva);
      Reservas.pintarInfo([
        ['Fecha y hora', API.formatearFecha(reserva.fecha_hora_inicio)],
        ['Duración', `${reserva.duracion_minutos} min`],
        ['Personas', String(reserva.cantidad_personas)],
        ['Mesa', mesa ? Reservas.nombreMesa(mesa) : (reserva.id_mesa ? `Mesa #${reserva.id_mesa}` : 'La asigna el restaurante')],
        ['Observaciones', API.texto(reserva.observaciones)],
        ['Creada', API.formatearFecha(reserva.fecha_creacion)],
        ['Última actualización', API.formatearFecha(reserva.fecha_actualizacion)],
      ]);
      Reservas.pintarPlatillos(detalle.platillos || []);
      Reservas.pintarHistorial(detalle.historial || []);
      Reservas.ajustarAcciones(reserva);
      await pintarPlatillos(detalle);
    } catch (err) {
      if (err.status === 404) {
        ocultarContenido('Reserva no encontrada');
        API.mostrarAlerta(alertaError, `No encontramos la reserva ${codigo} entre tus reservas. Revisa el código.`);
      } else {
        ocultarContenido();
        API.mostrarError(alertaError, err, cargar);
      }
    }
  }

  async function aplicar(peticion, alerta, boton, mensajeExito) {
    API.ocultarAlerta(alerta);
    API.setCargando(boton, true);
    try {
      await peticion();
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, mensajeExito, 5000);
      await cargar();
    } catch (err) {
      API.mostrarAlerta(alerta, err.message);
    } finally {
      API.setCargando(boton, false);
    }
  }

  document.querySelector('a[href="#modal-modificar"]').addEventListener('click', () => {
    if (reserva) Reservas.llenarModalModificar(reserva);
    API.ocultarAlerta(alertaModificar);
  });

  formModificar.addEventListener('submit', (e) => {
    e.preventDefault();
    let cambios;
    try {
      cambios = Reservas.cambiosModificar(reserva);
      if (cambios.fecha_hora_inicio && new Date(cambios.fecha_hora_inicio) <= new Date()) {
        throw new Error('La fecha y hora deben ser futuras.');
      }
    } catch (err) {
      API.mostrarAlerta(alertaModificar, err.message);
      return;
    }
    if (!Object.keys(cambios).length) {
      API.cerrarModal();
      return;
    }
    aplicar(
      () => API.patch(`/api/v1/reservas/${encodeURIComponent(codigo)}`, cambios),
      alertaModificar,
      formModificar.querySelector('button[type="submit"]'),
      'Tu reserva se actualizó.'
    );
  });

  formCancelar.addEventListener('submit', (e) => {
    e.preventDefault();
    aplicar(
      () => API.delete(`/api/v1/reservas/${encodeURIComponent(codigo)}`),
      alertaCancelar,
      formCancelar.querySelector('button[type="submit"]'),
      'La reserva fue cancelada.'
    );
  });

  if (['#modal-modificar', '#modal-cancelar'].includes(window.location.hash)) API.cerrarModal();
  const aviso = API.avisoPendiente();
  if (aviso) API.mostrarAlerta(alertaExito, aviso);
  cargar();
}
