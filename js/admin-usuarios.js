// Usuarios y roles (administrador).
// GET/POST /api/v1/usuarios · PATCH/DELETE /api/v1/usuarios/{id} · GET /api/v1/roles
// POST acepta { correo, password, rol }; PATCH acepta { correo, rol, activo } (sin contraseña).
// DELETE desactiva la cuenta; un administrador no puede desactivarse a sí mismo.
if (API.requerirRol('administrador')) {
  const { el } = API;
  const ROLES = ['administrador', 'cliente'];
  const NOMBRE_ROL = { administrador: 'Administrador', cliente: 'Cliente' };

  const tbody = document.getElementById('tb-usuarios');
  const tbodyRoles = document.getElementById('tb-roles');
  const alertaExito = document.querySelector('.tarjeta > .alerta--exito');
  const filtros = {
    correo: document.getElementById('uf-correo'),
    rol: document.getElementById('uf-rol'),
    activo: document.getElementById('uf-activo'),
  };

  const form = document.querySelector('#modal-usuario form');
  const modalTitulo = document.querySelector('#modal-usuario .modal__cab h2');
  const alertaForm = form.querySelector('.alerta--error');
  const campos = {
    correo: document.getElementById('u-correo'),
    rol: document.getElementById('u-rol'),
    password: document.getElementById('u-password'),
  };
  const campoPassword = document.getElementById('u-password-campo');
  const notaPassword = document.getElementById('u-nota-password');

  const formDesactivar = document.querySelector('#modal-desactivar form');
  const textoDesactivar = document.querySelector('#modal-desactivar .modal__cuerpo p');
  const alertaDesactivar = formDesactivar.querySelector('.alerta--error');

  const yo = API.sesion().id_usuario;
  let editando = null; // null = usuario nuevo

  const parametros = () => ({
    correo: filtros.correo.value.trim(),
    rol: filtros.rol.value,
    activo: filtros.activo.value,
  });

  function filaUsuario(u) {
    const acciones = [el('a', { class: 'boton boton--pequeno', href: '#modal-usuario', text: 'Editar', onclick: () => abrirForm(u) })];
    if (u.activo) {
      const propia = u.id_usuario === yo;
      acciones.push(el('a', {
        class: 'boton boton--pequeno boton--peligro',
        href: propia ? '#' : '#modal-desactivar',
        text: 'Desactivar',
        title: propia ? 'No puedes desactivar tu propia cuenta' : undefined,
        'aria-disabled': propia ? 'true' : undefined,
        style: propia ? 'opacity: 0.5; pointer-events: none;' : undefined,
        onclick: propia ? undefined : () => abrirDesactivar(u),
      }));
    } else {
      acciones.push(el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Reactivar', onclick: (e) => reactivar(u, e.currentTarget) }));
    }
    return API.fila([
      ['ID', String(u.id_usuario)],
      ['Correo', u.correo],
      ['Rol', API.etiqueta(NOMBRE_ROL[u.rol] || API.texto(u.rol), u.rol === 'administrador' ? 'info' : 'muted')],
      ['Estado', u.activo ? API.etiqueta('Activo', 'ok') : API.etiqueta('Inactivo', 'muted')],
      ['Creado', API.formatearFecha(u.fecha_creacion, false)],
      ['Acciones', el('div', { class: 'tabla__acciones' }, acciones)],
    ]);
  }

  async function cargar() {
    API.filaMensaje(tbody, 'Cargando usuarios…');
    try {
      const usuarios = await API.listarTodo('/api/v1/usuarios', parametros());
      if (!usuarios.length) {
        const hayFiltros = Object.values(parametros()).some(Boolean);
        API.filaMensaje(tbody, hayFiltros ? 'Ningún usuario coincide con los filtros.' : 'Todavía no hay usuarios registrados.');
        return;
      }
      tbody.replaceChildren(...usuarios.map(filaUsuario));
    } catch (err) {
      API.filaMensaje(tbody, err.message);
    }
  }

  async function cargarRoles() {
    API.filaMensaje(tbodyRoles, 'Cargando roles…');
    try {
      const roles = await API.listarTodo('/api/v1/roles', {}, { publica: true });
      if (!roles.length) {
        API.filaMensaje(tbodyRoles, 'No hay roles registrados.');
        return;
      }
      tbodyRoles.replaceChildren(...roles.map((r) => API.fila([
        ['Rol', NOMBRE_ROL[r.nombre] || r.nombre],
        ['Descripción', API.texto(r.descripcion)],
        ['Estado', r.activo === false ? API.etiqueta('Inactivo', 'muted') : API.etiqueta('Activo', 'ok')],
      ])));
    } catch (err) {
      API.filaMensaje(tbodyRoles, err.message);
    }
  }

  function abrirForm(u) {
    editando = u;
    API.ocultarAlerta(alertaForm);
    modalTitulo.textContent = u ? `Editar usuario #${u.id_usuario}` : 'Nuevo usuario';
    campos.correo.value = u ? u.correo : '';
    campos.rol.value = u && ROLES.includes(u.rol) ? u.rol : 'administrador';
    campos.password.value = '';
    campoPassword.classList.toggle('is-hidden', Boolean(u));
    notaPassword.classList.toggle('is-hidden', !u);
  }

  function abrirDesactivar(u) {
    editando = u;
    API.ocultarAlerta(alertaDesactivar);
    textoDesactivar.textContent = `¿Desactivar la cuenta ${u.correo}? Ya no podrá iniciar sesión.`;
  }

  async function reactivar(u, boton) {
    API.setCargando(boton, true, 'Reactivando…');
    try {
      await API.patch(`/api/v1/usuarios/${u.id_usuario}`, { activo: true });
      API.mostrarAlerta(alertaExito, `La cuenta ${u.correo} fue reactivada.`, 4000);
      await cargar();
    } catch (err) {
      API.mostrarAlerta(alertaExito, err.message, 6000);
      API.setCargando(boton, false);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const correo = campos.correo.value.trim();
    const rol = campos.rol.value;
    const password = campos.password.value;

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return API.mostrarAlerta(alertaForm, 'Escribe un correo válido.');
    if (!ROLES.includes(rol)) return API.mostrarAlerta(alertaForm, 'Selecciona un rol válido.');
    if (!editando && (password.length < 8 || password.length > 72)) {
      return API.mostrarAlerta(alertaForm, 'La contraseña debe tener entre 8 y 72 caracteres.');
    }

    let peticion;
    if (editando) {
      const cambios = {};
      if (correo !== editando.correo) cambios.correo = correo;
      if (rol !== editando.rol) cambios.rol = rol;
      if (!Object.keys(cambios).length) return API.cerrarModal();
      peticion = () => API.patch(`/api/v1/usuarios/${editando.id_usuario}`, cambios);
    } else {
      peticion = () => API.post('/api/v1/usuarios', { correo, password, rol });
    }

    const boton = form.querySelector('button[type="submit"]');
    API.setCargando(boton, true);
    try {
      await peticion();
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, editando ? 'El usuario se actualizó.' : 'El usuario se creó.', 4000);
      await cargar();
    } catch (err) {
      API.mostrarAlerta(alertaForm, err.status === 409 ? 'Ya existe un usuario con ese correo.' : err.message);
    } finally {
      API.setCargando(boton, false);
    }
  });

  formDesactivar.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editando) return;
    const boton = formDesactivar.querySelector('button[type="submit"]');
    API.setCargando(boton, true, 'Desactivando…');
    try {
      await API.delete(`/api/v1/usuarios/${editando.id_usuario}`);
      API.cerrarModal();
      API.mostrarAlerta(alertaExito, `La cuenta ${editando.correo} fue desactivada.`, 4000);
      await cargar();
    } catch (err) {
      API.mostrarAlerta(alertaDesactivar, err.message);
    } finally {
      API.setCargando(boton, false);
    }
  });

  document.querySelector('.pagina-cab a[href="#modal-usuario"]').addEventListener('click', () => abrirForm(null));
  if (window.location.hash === '#modal-usuario') abrirForm(null);
  if (window.location.hash === '#modal-desactivar') API.cerrarModal();

  const recargar = API.conRetraso(cargar);
  filtros.correo.addEventListener('input', recargar);
  [filtros.rol, filtros.activo].forEach((f) => f.addEventListener('change', cargar));
  document.querySelector('.filtros').addEventListener('submit', (e) => e.preventDefault());

  cargar();
  cargarRoles();
}
