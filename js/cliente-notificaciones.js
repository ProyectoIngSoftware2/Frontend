// Notificaciones (cliente): lista de avisos de sus reservas.
// GET /api/v1/notificaciones  ·  PATCH /api/v1/notificaciones/{id} { leida: true }
// El filtrado por destinatario y la paginación son del lado del navegador
// porque el backend entrega también las notificaciones dirigidas al
// administrador (ver js/notificaciones.js).
if (API.requerirRol('cliente')) {
  const { el } = API;
  const POR_PAGINA = 20;

  const tbody = document.getElementById('tb-noti');
  const filtro = document.getElementById('noti-filtro');
  const barra = document.getElementById('noti-paginacion');
  const alertaError = document.getElementById('noti-error');
  const alertaExito = document.getElementById('noti-exito');
  const botonTodas = document.getElementById('marcar-todas');

  let lista = [];
  let pagina = 0;

  const aLeida = (valor) => (valor === 'leidas' ? true : valor === 'no-leidas' ? false : undefined);

  function pintarBarra() {
    const total = lista.length;
    const desde = total ? pagina * POR_PAGINA + 1 : 0;
    const hasta = Math.min(total, (pagina + 1) * POR_PAGINA);
    const anterior = el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Anterior' });
    const siguiente = el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Siguiente' });
    anterior.disabled = pagina === 0;
    siguiente.disabled = hasta >= total;
    anterior.addEventListener('click', () => { pagina -= 1; pintar(); });
    siguiente.addEventListener('click', () => { pagina += 1; pintar(); });
    barra.replaceChildren(
      el('span', { text: total ? `Mostrando ${desde}–${hasta} de ${total}` : '' }),
      el('div', { class: 'paginacion__botones' }, [anterior, siguiente])
    );
    barra.classList.toggle('is-hidden', total <= POR_PAGINA);
  }

  function pintar() {
    if (!lista.length) {
      API.filaMensaje(tbody, filtro.value === 'no-leidas' ? 'No tienes notificaciones sin leer.' : 'No hay notificaciones para mostrar.');
      pintarBarra();
      return;
    }
    const visibles = lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
    tbody.replaceChildren(...visibles.map((n) => {
      const boton = n.leida
        ? null
        : el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Marcar como leída' });
      if (boton) {
        boton.addEventListener('click', async () => {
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
        });
      }
      return API.fila([
        ['Fecha', API.formatearFecha(n.fecha_creacion)],
        ['Tipo', Notificaciones.nombreTipo(n.tipo)],
        ['Mensaje', API.texto(n.mensaje)],
        ['Estado', API.etiqueta(n.leida ? 'Leída' : 'Sin leer', n.leida ? 'muted' : 'warn')],
        ['Acciones', boton || ''],
      ]);
    }));
    pintarBarra();
  }

  async function cargar() {
    API.filaMensaje(tbody, 'Cargando…');
    try {
      lista = await Notificaciones.cargar({ destinatario: 'cliente', leida: aLeida(filtro.value) });
      const ultima = Math.max(0, Math.ceil(lista.length / POR_PAGINA) - 1);
      if (pagina > ultima) pagina = ultima;
      botonTodas.disabled = !lista.some((n) => !n.leida);
      pintar();
    } catch (err) {
      tbody.replaceChildren();
      barra.replaceChildren();
      API.mostrarError(alertaError, err, cargar);
    }
  }

  filtro.addEventListener('change', () => { pagina = 0; API.ocultarAlerta(alertaError); cargar(); });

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

  cargar();
}
