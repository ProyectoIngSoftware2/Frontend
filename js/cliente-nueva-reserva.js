// Nueva reserva (cliente). La identidad del cliente sale del token:
// NO se envía id_cliente.
if (API.requerirRol('cliente')) {
  const form = document.querySelector('main form.formulario');
  const alerta = form.querySelector('.alerta--error');
  const boton = form.querySelector('button[type="submit"]');
  const lista = form.querySelector('.lista-platillos');

  // No permitir fechas pasadas en el selector.
  document.getElementById('res-fecha').min = API.isoAFechaLocal(new Date().toISOString());

  async function cargarCatalogo() {
    try {
      const [mesas, platillos] = await Promise.all([Reservas.cargarMesas(), Reservas.cargarPlatillos()]);
      Reservas.llenarSelectMesas(document.getElementById('res-mesa'), mesas);
      Reservas.pintarListaPlatillos(lista, platillos);
    } catch (err) {
      API.mostrarError(alerta, err, cargarCatalogo);
      lista.replaceChildren();
    }
  }
  cargarCatalogo();

  // ----- Disponibilidad (J1): elegir un horario libre rellena el formulario -----
  const dispFecha = document.getElementById('disp-fecha');
  const dispPersonas = document.getElementById('disp-personas');
  const dispDuracion = document.getElementById('disp-duracion');
  const dispBoton = document.getElementById('disp-buscar');
  const dispResultado = document.getElementById('disp-resultado');
  const dispError = document.getElementById('disp-error');
  dispFecha.min = API.isoAFechaLocal(new Date().toISOString()).slice(0, 10);

  async function buscarHorarios() {
    API.ocultarAlerta(dispError);
    API.setCargando(dispBoton, true, 'Consultando…');
    dispResultado.replaceChildren(API.el('div', { class: 'estado', text: 'Consultando horarios…' }));
    try {
      const resultado = await Disponibilidad.consultar({
        fecha: dispFecha.value,
        personas: dispPersonas.value,
        duracion: dispDuracion.value,
      });
      Disponibilidad.pintar(dispResultado, resultado, {
        onElegir: ({ fecha, hora }) => {
          document.getElementById('res-fecha').value = `${fecha}T${hora}`;
          document.getElementById('res-personas').value = dispPersonas.value;
          document.getElementById('res-duracion').value = dispDuracion.value;
          document.getElementById('sec-reserva').scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
      });
    } catch (err) {
      dispResultado.replaceChildren();
      API.mostrarError(dispError, err, buscarHorarios);
    } finally {
      API.setCargando(dispBoton, false);
    }
  }
  dispBoton.addEventListener('click', buscarHorarios);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    API.ocultarAlerta(alerta);
    let cuerpo;
    try {
      cuerpo = Reservas.cuerpoNuevaReserva(form);
    } catch (err) {
      API.mostrarAlerta(alerta, err.message);
      return;
    }
    API.setCargando(boton, true, 'Enviando…');
    try {
      const creada = API.datos(await API.post('/api/v1/reservas', cuerpo));
      MisReservas.agregar(creada.codigo_reserva);
      API.avisoPendiente(`¡Listo! Tu reserva ${creada.codigo_reserva} quedó en estado Pendiente. Guarda este código.`);
      window.location.href = `cliente-detalle-reserva.html?codigo=${encodeURIComponent(creada.codigo_reserva)}`;
    } catch (err) {
      API.mostrarAlerta(alerta, err.message);
      alerta.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } finally {
      API.setCargando(boton, false);
    }
  });
}
