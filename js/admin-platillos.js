// Platillos (administrador): menú, registro, edición y "quitar del menú".
if (API.requerirRol('administrador')) {
  const { el } = API;
  const tbody = document.getElementById('tb-platillos');
  const alertaExito = document.querySelector('.tarjeta > .alerta--exito');
  const filtros = {
    nombre: document.getElementById('pf-q'),
    disponible: document.getElementById('pf-disp'),
    min: document.getElementById('pf-min'),
    max: document.getElementById('pf-max'),
  };
  const modalTitulo = document.querySelector('#modal-platillo .modal__cab h2');
  const form = document.querySelector('#modal-platillo form');
  const alertaForm = form.querySelector('.alerta--error');
  const campos = {
    nombre: document.getElementById('p-nombre'),
    descripcion: document.getElementById('p-desc'),
    precio: document.getElementById('p-precio'),
    disponible: form.querySelector('input[name="p-disp"]'),
  };
  const formQuitar = document.querySelector('#modal-quitar form');
  const textoQuitar = document.querySelector('#modal-quitar .modal__cuerpo p');
  const alertaQuitar = el('div', { class: 'alerta alerta--error is-hidden', role: 'alert' }, [el('span')]);
  formQuitar.prepend(alertaQuitar);

  let editando = null;

  function filaPlatillo(p) {
    const acciones = [el('a', { class: 'boton boton--pequeno', href: '#modal-platillo', text: 'Editar', onclick: () => abrirForm(p) })];
    if (p.disponible) {
      acciones.push(el('a', { class: 'boton boton--pequeno boton--peligro', href: '#modal-quitar', text: 'Quitar del menú', onclick: () => abrirQuitar(p) }));
    }
    return API.fila([
      ['Platillo', p.nombre],
      ['Descripción', API.texto(p.descripcion)],
      ['Precio', API.formatearPrecio(p.precio)],
      ['Disponibilidad', p.disponible ? API.etiqueta('Disponible', 'ok') : API.etiqueta('No disponible', 'muted')],
      ['Acciones', el('div', { class: 'tabla__acciones' }, acciones)],
    ]);
  }

  // Filtros del backend (Sprint 6): nombre, disponible, precio_min y precio_max.
  const tabla = Paginacion.crear({
    tbody,
    ruta: '/api/v1/catalogo/platillos',
    publica: true,
    params: () => ({
      nombre: filtros.nombre.value.trim(),
      disponible: filtros.disponible.value,
      precio_min: filtros.min.value,
      precio_max: filtros.max.value,
    }),
    validar: (q) => {
      const min = q.precio_min === '' ? null : Number(q.precio_min);
      const max = q.precio_max === '' ? null : Number(q.precio_max);
      if ((min !== null && (Number.isNaN(min) || min < 0)) || (max !== null && (Number.isNaN(max) || max < 0))) {
        return 'Los precios del filtro deben ser números iguales o mayores que 0.';
      }
      if (min !== null && max !== null && min > max) return 'El precio mínimo no puede ser mayor que el máximo.';
      return null;
    },
    fila: filaPlatillo,
    cargando: 'Cargando platillos…',
    vacio: 'Todavía no hay platillos registrados.',
    vacioFiltrado: 'Ningún platillo coincide con los filtros.',
  });
  const cargar = () => tabla.cargar();

  function abrirForm(p) {
    editando = p;
    API.ocultarAlerta(alertaForm);
    modalTitulo.textContent = p ? 'Editar platillo' : 'Nuevo platillo';
    campos.nombre.value = p ? p.nombre : '';
    campos.descripcion.value = p ? p.descripcion || '' : '';
    campos.precio.value = p ? Number(p.precio).toFixed(2) : '';
    campos.disponible.checked = p ? Boolean(p.disponible) : true;
  }

  function abrirQuitar(p) {
    editando = p;
    API.ocultarAlerta(alertaQuitar);
    textoQuitar.textContent = `¿Marcar “${p.nombre}” como no disponible? Podrás volver a habilitarlo editando el platillo.`;
  }

  document.querySelector('.pagina-cab a[href="#modal-platillo"]').addEventListener('click', () => abrirForm(null));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const precioTexto = campos.precio.value.trim();
    const valores = {
      nombre: campos.nombre.value.trim(),
      descripcion: campos.descripcion.value.trim() || null,
      precio: Number(precioTexto),
      disponible: campos.disponible.checked,
    };
    if (!valores.nombre) return API.mostrarAlerta(alertaForm, 'Escribe el nombre del platillo.');
    if (precioTexto === '' || !Number.isFinite(valores.precio) || valores.precio < 0) {
      return API.mostrarAlerta(alertaForm, 'El precio debe ser un número igual o mayor que 0.');
    }

    let peticion;
    if (editando) {
      const cambios = {};
      if (valores.nombre !== editando.nombre) cambios.nombre = valores.nombre;
      if (valores.descripcion !== (editando.descripcion || null)) cambios.descripcion = valores.descripcion;
      if (valores.precio !== Number(editando.precio)) cambios.precio = valores.precio;
      if (valores.disponible !== Boolean(editando.disponible)) cambios.disponible = valores.disponible;
      if (!Object.keys(cambios).length) return API.cerrarModal();
      peticion = () => API.patch(`/api/v1/catalogo/platillos/${editando.id_platillo}`, cambios);
    } else {
      peticion = () => API.post('/api/v1/catalogo/platillos', valores);
    }

    const boton = form.querySelector('button[type="submit"]');
    API.setCargando(boton, true);
    try {
      await peticion();
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, editando ? 'El platillo se actualizó.' : 'El platillo se registró.', 4000);
      await cargar();
    } catch (err) {
      API.mostrarAlerta(alertaForm, err.message);
    } finally {
      API.setCargando(boton, false);
    }
  });

  formQuitar.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editando) return;
    const boton = formQuitar.querySelector('button[type="submit"]');
    API.setCargando(boton, true, 'Quitando…');
    try {
      await API.delete(`/api/v1/catalogo/platillos/${editando.id_platillo}`);
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, `“${editando.nombre}” ya no aparece en el menú.`, 4000);
      await cargar();
    } catch (err) {
      API.mostrarAlerta(alertaQuitar, err.message);
    } finally {
      API.setCargando(boton, false);
    }
  });

  if (window.location.hash === '#modal-platillo') abrirForm(null);
  if (window.location.hash === '#modal-quitar') API.cerrarModal();

  [filtros.nombre, filtros.min, filtros.max].forEach((f) => f.addEventListener('input', API.conRetraso(() => tabla.reiniciar())));
  filtros.disponible.addEventListener('change', () => tabla.reiniciar());
  document.querySelector('.filtros').addEventListener('submit', (e) => e.preventDefault());
  tabla.reiniciar();
}
