// =====================================================================
// platillos-reserva.js | Platillos dentro de una reserva (compartido)
// Endpoints (dueño de la reserva o administrador):
//   GET    /api/v1/reservas/{codigo}/platillos
//   POST   /api/v1/reservas/{codigo}/platillos           { id_platillo, cantidad, observaciones? }
//   PATCH  /api/v1/reservas/{codigo}/platillos/{detalle} { cantidad?, observaciones? }
//   DELETE /api/v1/reservas/{codigo}/platillos/{detalle}
// Cada línea: id_reserva_platillo, id_platillo, cantidad, precio_unitario, observaciones.
// Reglas del Backend: el precio lo pone el servidor (nunca se envía); no se
// repite un platillo (409); solo se puede cambiar con la reserva en estado
// "pendiente" o "aprobada" (si no, 400).
// Requiere js/api.js y js/reservas-comun.js.
// =====================================================================

const PlatillosReserva = (() => {
  const { el } = API;
  const ESTADOS_MODIFICABLES = ['pendiente', 'aprobada'];
  const CANTIDAD_MAX = 50;

  const puedeModificar = (estado) => ESTADOS_MODIFICABLES.includes(estado);
  const ruta = (codigo) => `/api/v1/reservas/${encodeURIComponent(codigo)}/platillos`;

  async function listarLineas(codigo) {
    return API.datos(await API.get(ruta(codigo))) || [];
  }
  const agregar = (codigo, cuerpo) => API.post(ruta(codigo), cuerpo);
  const actualizar = (codigo, detalle, cuerpo) => API.patch(`${ruta(codigo)}/${detalle}`, cuerpo);
  const quitar = (codigo, detalle) => API.delete(`${ruta(codigo)}/${detalle}`);

  function validarCantidad(valor) {
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 1 || n > CANTIDAD_MAX) {
      throw new Error(`La cantidad debe ser un número entero entre 1 y ${CANTIDAD_MAX}.`);
    }
    return n;
  }

  // Monta el editor dentro de "contenedor" (se vacía y se vuelve a pintar).
  //   opciones.codigo   código de la reserva
  //   opciones.alerta   elemento .alerta--error donde mostrar fallos
  //   opciones.exito    elemento .alerta--exito para avisos de éxito
  //   opciones.onCambio función a llamar tras cada cambio (para refrescar el detalle)
  async function montar(contenedor, { codigo, alerta, exito, onCambio }) {
    const [lineas, catalogo] = await Promise.all([listarLineas(codigo), Reservas.cargarPlatillos()]);
    const porId = new Map(catalogo.map((p) => [p.id_platillo, p]));
    const nombre = (l) => (porId.get(l.id_platillo) || {}).nombre || `Platillo #${l.id_platillo}`;

    async function ejecutar(accion, mensajeExito, boton) {
      API.ocultarAlerta(alerta);
      API.setCargando(boton, true, 'Guardando…');
      try {
        await accion();
        if (exito) API.mostrarAlerta(exito, mensajeExito, 4000);
        if (onCambio) await onCambio();
      } catch (err) {
        API.setCargando(boton, false);
        API.mostrarError(alerta, err);
      }
    }

    // ----- Tabla de líneas -----
    const tbody = el('tbody');
    const filas = lineas.map((l) => {
      const inputCant = el('input', {
        type: 'number', min: '1', max: String(CANTIDAD_MAX), value: String(l.cantidad),
        class: 'field__input platillos-ed__cant', 'aria-label': `Cantidad de ${nombre(l)}`,
      });
      const btnGuardar = el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Guardar cantidad' });
      const btnQuitar = el('button', { type: 'button', class: 'boton boton--pequeno boton--peligro', text: 'Quitar' });

      btnGuardar.addEventListener('click', () => {
        let cantidad;
        try { cantidad = validarCantidad(inputCant.value); } catch (err) { API.mostrarAlerta(alerta, err.message); return; }
        if (cantidad === l.cantidad) { API.mostrarAlerta(alerta, 'No cambiaste la cantidad.'); return; }
        ejecutar(() => actualizar(codigo, l.id_reserva_platillo, { cantidad }), 'Cantidad actualizada.', btnGuardar);
      });

      // Confirmación en dos pasos (acción irreversible).
      let pendiente = null;
      btnQuitar.addEventListener('click', () => {
        if (!pendiente) {
          btnQuitar.textContent = 'Sí, quitar';
          pendiente = setTimeout(() => { btnQuitar.textContent = 'Quitar'; pendiente = null; }, 4000);
          return;
        }
        clearTimeout(pendiente);
        ejecutar(() => quitar(codigo, l.id_reserva_platillo), 'Platillo quitado de la reserva.', btnQuitar);
      });

      return API.fila([
        ['Platillo', nombre(l)],
        ['Cantidad', inputCant],
        ['Precio unitario', API.formatearPrecio(l.precio_unitario)],
        ['Subtotal', API.formatearPrecio(Number(l.precio_unitario) * Number(l.cantidad))],
        ['Acciones', el('div', { class: 'tabla__acciones' }, [btnGuardar, btnQuitar])],
      ]);
    });
    if (filas.length) tbody.replaceChildren(...filas);

    const total = lineas.reduce((acc, l) => acc + Number(l.precio_unitario || 0) * Number(l.cantidad || 0), 0);
    const tabla = el('div', { class: 'tabla-wrap' }, [
      el('table', { class: 'tabla' }, [
        el('thead', {}, [el('tr', {}, ['Platillo', 'Cantidad', 'Precio unitario', 'Subtotal', ''].map((t) => el('th', { scope: 'col', text: t })))]),
        tbody,
      ]),
    ]);
    if (!lineas.length) {
      tabla.replaceChildren(el('div', { class: 'estado', text: 'Esta reserva todavía no incluye platillos.' }));
    }

    // ----- Formulario para agregar -----
    const usados = new Set(lineas.map((l) => l.id_platillo));
    const disponibles = catalogo.filter((p) => p.disponible && !usados.has(p.id_platillo));
    const select = el('select', { id: 'pr-platillo', class: 'field__input' }, [
      el('option', { value: '', text: disponibles.length ? 'Elige un platillo…' : 'No hay más platillos disponibles' }),
      ...disponibles.map((p) => el('option', { value: p.id_platillo, text: `${p.nombre} · ${API.formatearPrecio(p.precio)}` })),
    ]);
    const cantidad = el('input', { id: 'pr-cantidad', type: 'number', min: '1', max: String(CANTIDAD_MAX), value: '1', class: 'field__input' });
    const btnAgregar = el('button', { type: 'button', class: 'boton boton--primario', text: 'Agregar platillo' });
    if (!disponibles.length) { select.disabled = true; btnAgregar.disabled = true; }

    btnAgregar.addEventListener('click', () => {
      if (!select.value) { API.mostrarAlerta(alerta, 'Elige el platillo que quieres agregar.'); return; }
      let n;
      try { n = validarCantidad(cantidad.value); } catch (err) { API.mostrarAlerta(alerta, err.message); return; }
      ejecutar(() => agregar(codigo, { id_platillo: Number(select.value), cantidad: n }), 'Platillo agregado a la reserva.', btnAgregar);
    });

    const formulario = el('div', { class: 'platillos-ed__agregar' }, [
      el('div', { class: 'field' }, [el('label', { class: 'field__label', for: 'pr-platillo', text: 'Platillo' }), select]),
      el('div', { class: 'field' }, [el('label', { class: 'field__label', for: 'pr-cantidad', text: 'Cantidad' }), cantidad]),
      btnAgregar,
    ]);

    contenedor.replaceChildren(
      tabla,
      el('p', { class: 'platillos-ed__total', text: `Total: ${API.formatearPrecio(total)}` }),
      formulario
    );
  }

  return { ESTADOS_MODIFICABLES, puedeModificar, listarLineas, agregar, actualizar, quitar, montar };
})();
