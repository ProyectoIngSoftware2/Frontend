// =====================================================================
// api.js | Conexión compartida con el backend de Punto y Sal
// ---------------------------------------------------------------------
// Inclúyelo ANTES del script de cada página:
//   <script src="../js/api.js"></script>
//   <script src="../js/admin-reservas.js"></script>
//
// - Todas las peticiones van al API Gateway (https://pys-gateway.onrender.com).
// - Agrega "Authorization: Bearer <token>" automáticamente.
// - Si el token vence o es inválido (401), cierra la sesión.
// - Protege páginas por rol y conecta el botón "Cerrar sesión".
// =====================================================================

const API = (() => {
  // URL base del API Gateway (despliegue en Render).
  // Prioridad: window.PYS_API_URL (si se define en un <script> previo a api.js
  // o en la consola) > gateway desplegado. Para probar contra un backend local:
  //   localStorage.setItem('pys_api_url', 'http://localhost:8000')
  // y borrarlo con localStorage.removeItem('pys_api_url') al volver.
  const URL_LOCAL = (() => {
    try { return localStorage.getItem('pys_api_url'); } catch { return null; }
  })();
  const API_BASE_URL = (window.PYS_API_URL || URL_LOCAL || 'https://pys-gateway.onrender.com')
    .replace(/\/+$/, '');

  // Las páginas de Admin/ y Cliente/ están una carpeta más adentro.
  const EN_SUBCARPETA = /\/(Admin|Cliente)\//i.test(window.location.pathname);
  const RAIZ = EN_SUBCARPETA ? '../' : '';
  const LOGIN_PAGE = `${RAIZ}login.html`;
  const INICIO_POR_ROL = {
    administrador: `${RAIZ}Admin/admin-panel.html`,
    cliente: `${RAIZ}Cliente/cliente-inicio.html`,
  };
  const CLAVES_SESION = ['token', 'rol', 'correo', 'id_usuario', 'id_cliente', 'id_administrador', 'expira'];

  // Único lugar donde se guarda la sesión. Para usar sessionStorage
  // (la sesión se borra al cerrar la pestaña) basta cambiar esta línea.
  const ALMACEN = window.localStorage;

  // ----- Sesión ------------------------------------------------------

  function guardarSesion(datos) {
    ALMACEN.setItem('token', datos.access_token);
    ALMACEN.setItem('rol', datos.rol);
    ALMACEN.setItem('correo', datos.correo || '');
    ALMACEN.setItem('id_usuario', datos.id_usuario ?? '');
    ALMACEN.setItem('id_cliente', datos.id_cliente ?? '');
    ALMACEN.setItem('id_administrador', datos.id_administrador ?? '');
    const segundos = Number(datos.expires_in) || 3600;
    ALMACEN.setItem('expira', String(Date.now() + segundos * 1000));
  }

  // Actualiza un dato de la sesión (por ejemplo, el correo tras editar el perfil).
  function actualizarSesion(clave, valor) {
    if (CLAVES_SESION.includes(clave)) ALMACEN.setItem(clave, valor ?? '');
  }

  function limpiarSesion() {
    CLAVES_SESION.forEach((k) => ALMACEN.removeItem(k));
  }

  function sesion() {
    const numero = (k) => {
      const v = ALMACEN.getItem(k);
      return v === null || v === '' ? null : Number(v);
    };
    return {
      token: ALMACEN.getItem('token'),
      rol: ALMACEN.getItem('rol'),
      correo: ALMACEN.getItem('correo') || '',
      id_usuario: numero('id_usuario'),
      id_cliente: numero('id_cliente'),
      id_administrador: numero('id_administrador'),
      expira: numero('expira'),
    };
  }

  function sesionVigente() {
    const s = sesion();
    return Boolean(s.token && INICIO_POR_ROL[s.rol] && (!s.expira || s.expira > Date.now()));
  }

  function cerrarSesion(motivo) {
    limpiarSesion();
    const extra = motivo ? `?motivo=${encodeURIComponent(motivo)}` : '';
    window.location.href = LOGIN_PAGE + extra;
  }

  // Llamar al inicio de cada página protegida: API.requerirRol('administrador')
  function requerirRol(rol) {
    if (!sesionVigente()) {
      cerrarSesion(ALMACEN.getItem('token') ? 'expirada' : '');
      return false;
    }
    const s = sesion();
    if (rol && s.rol !== rol) {
      window.location.href = INICIO_POR_ROL[s.rol];
      return false;
    }
    prepararCabecera();
    vigilarSesion();
    return true;
  }

  // ----- Aviso de sesión por vencer (J4) ---------------------------------
  // Tokens de 60 min y sin refresh: unos minutos antes de vencer se muestra
  // un aviso con el tiempo restante; al vencer se vuelve al login.
  const AVISO_ANTES_MS = 5 * 60 * 1000;
  let vigilando = false;

  function vigilarSesion() {
    if (vigilando) return;
    vigilando = true;
    let aviso = null;

    function revisar() {
      const { expira } = sesion();
      if (!expira) return;
      const restante = expira - Date.now();
      if (restante <= 0) {
        cerrarSesion('expirada');
        return;
      }
      if (restante > AVISO_ANTES_MS) return;
      const minutos = Math.max(1, Math.ceil(restante / 60000));
      const texto = `Tu sesión vence en ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}. Guarda tu trabajo y vuelve a iniciar sesión.`;
      if (!aviso) {
        const mensaje = el('span', { class: 'aviso-sesion__texto', role: 'status' });
        aviso = el('div', { class: 'aviso-sesion' }, [
          mensaje,
          el('button', {
            type: 'button',
            class: 'boton boton--pequeno boton--primario',
            text: 'Iniciar sesión de nuevo',
            onclick: () => cerrarSesion('renovar'),
          }),
        ]);
        document.body.prepend(aviso);
      }
      aviso.querySelector('.aviso-sesion__texto').textContent = texto;
    }

    revisar();
    setInterval(revisar, 30000);
  }

  // Muestra el correo de la sesión y conecta "Cerrar sesión".
  function prepararCabecera() {
    const s = sesion();
    document
      .querySelectorAll('.sidebar__pie span, .topbar__correo')
      .forEach((el) => { el.textContent = s.correo; });
    document.querySelectorAll('[data-cerrar-sesion]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        cerrarSesion();
      });
    });
  }

  // ----- Errores -----------------------------------------------------

  class ApiError extends Error {
    constructor(status, mensaje, detalle) {
      super(mensaje);
      this.status = status;
      this.detalle = detalle;
    }
  }

  // Mensajes del backend (en inglés) traducidos para la interfaz.
  const TRADUCCIONES = {
    'Invalid credentials': 'Correo o contraseña incorrectos.',
    'Not authenticated': 'Tu sesión no es válida. Inicia sesión de nuevo.',
    'Token has expired': 'Tu sesión expiró. Inicia sesión de nuevo.',
    'Invalid authentication credentials': 'Tu sesión no es válida. Inicia sesión de nuevo.',
    'Not enough permissions': 'No tienes permiso para realizar esta acción.',
    'Reservation not found': 'No encontramos una reserva con ese código.',
    'Customer not found': 'No se encontró el cliente.',
    'Table not found': 'No se encontró la mesa.',
    'Dish not found': 'No se encontró el platillo.',
    'Only cancellation is allowed for clients': 'Solo puedes cancelar la reserva; el restaurante gestiona los demás estados.',
    'Email or identity number already registered': 'Ese correo o número de identidad ya está registrado.',
    'Database connection failed': 'El servicio no está disponible en este momento. Intenta de nuevo en unos minutos.',
    'Internal server error': 'Algo salió mal. Intenta de nuevo en un momento.',
    "Query parameter 'limit' must be an integer": 'El tamaño de página no es válido.',
    "Query parameter 'offset' must be an integer": 'La página solicitada no es válida.',
    "Query parameter 'offset' must be >= 0": 'La página solicitada no es válida.',
    'Dish already in this reservation': 'Ese platillo ya está en la reserva. Cambia su cantidad en lugar de agregarlo otra vez.',
    'Dish line not found': 'No se encontró ese platillo en la reserva.',
    'Notification not found': 'No se encontró la notificación.',
    "Query parameter 'fecha' is required (format YYYY-MM-DD)": 'Elige una fecha para consultar la disponibilidad.',
    "Query parameter 'fecha' must be a valid date in YYYY-MM-DD format": 'La fecha no es válida.',
    "Query parameter 'cantidad_personas' must be an integer": 'La cantidad de personas no es válida.',
    "Query parameter 'duracion_minutos' must be an integer": 'La duración no es válida.',
  };

  const CAMPOS = {
    correo: 'Correo', password: 'Contraseña', nombre_completo: 'Nombre completo',
    telefono: 'Teléfono', numero_identidad: 'Número de identidad',
    fecha_hora_inicio: 'Fecha y hora', cantidad_personas: 'Cantidad de personas',
    duracion_minutos: 'Duración', id_mesa: 'Mesa', observaciones: 'Observaciones',
    id_cliente: 'Cliente', numero_mesa: 'Número de mesa', capacidad: 'Capacidad',
    ubicacion: 'Ubicación', nombre: 'Nombre', descripcion: 'Descripción', precio: 'Precio',
  };

  // Motivos de validación de FastAPI/Pydantic (en inglés) en palabras para el usuario.
  function motivoDeCampo(msg) {
    const m = String(msg || '').replace(/^Value error, /i, '');
    if (/field required|missing/i.test(m)) return 'es un dato obligatorio';
    if (/valid email/i.test(m)) return 'no es un correo válido';
    let r;
    if ((r = m.match(/at least (\d+) characters?/i))) return `debe tener al menos ${r[1]} caracteres`;
    if ((r = m.match(/at most (\d+) characters?/i))) return `no puede tener más de ${r[1]} caracteres`;
    if (/valid integer/i.test(m)) return 'debe ser un número entero';
    if (/valid number|valid decimal/i.test(m)) return 'debe ser un número';
    if ((r = m.match(/greater than or equal to (\d+)/i))) return `debe ser ${r[1]} o más`;
    if ((r = m.match(/greater than (\d+)/i))) return `debe ser mayor que ${r[1]}`;
    if ((r = m.match(/less than or equal to (\d+)/i))) return `debe ser ${r[1]} o menos`;
    if ((r = m.match(/less than (\d+)/i))) return `debe ser menor que ${r[1]}`;
    if (/valid datetime|valid date/i.test(m)) return 'no es una fecha válida';
    // Si el mensaje ya viene en español (reglas propias del backend), se respeta.
    if (/[áéíóúñ¿¡]/i.test(m) || /\b(debe|no puede|es un dato obligatorio|inválid)/i.test(m)) return m;
    return 'no es válido';
  }

  // Pistas de que un texto ya está en español (el backend manda en español las reglas de la BD).
  const PARECE_ESPANOL = /[áéíóúñ¿¡]|\b(la|el|los|las|no|de|del|que|ya|con|una|un|para|debe|se|en|hay|tiene|su|es|por)\b/i;

  function mensajeDeError(status, cuerpo) {
    const detail = cuerpo && cuerpo.detail;
    if (Array.isArray(detail)) {
      // 422 de FastAPI: [{loc: ["body", "campo"], msg: "..."}]
      return detail
        .map((d) => {
          const campo = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
          return `${CAMPOS[campo] || 'Un dato'} ${motivoDeCampo(d.msg)}`;
        })
        .join(' · ');
    }
    if (typeof detail === 'string') {
      if (TRADUCCIONES[detail]) return TRADUCCIONES[detail];
      if (/^Service '.*' (is unavailable|did not respond in time)$/.test(detail)) {
        return 'El servicio no está disponible. Intenta más tarde.';
      }
      if (/^Dish \d+ does not exist$/.test(detail)) return 'Uno de los platillos ya no existe.';
      if (/^Cannot modify dishes for reservation/.test(detail)) return 'Esta reserva ya no permite cambiar sus platillos.';
      if (/^Query parameter 'cantidad_personas' must be/.test(detail)) return 'La cantidad de personas debe ser al menos 1.';
      if (/^Query parameter 'duracion_minutos' must be/.test(detail)) return 'La duración debe estar entre 15 y 720 minutos.';
      if (/^Query parameter 'limit' must be between/.test(detail)) return 'El tamaño de página debe estar entre 1 y 200.';
      // Mensajes de reglas de la BD (ya vienen en español); si llega uno en inglés, se usa el genérico.
      if (PARECE_ESPANOL.test(detail)) return detail;
    }
    switch (status) {
      case 400: return 'La solicitud no es válida.';
      case 403: return 'No tienes permiso para realizar esta acción.';
      case 404: return 'El recurso no existe.';
      case 409: return 'El registro ya existe o está en conflicto.';
      case 422: return 'Revisa los datos del formulario.';
      case 502:
      case 503:
      case 504: return 'El servicio no está disponible. Intenta más tarde.';
      default: return 'Ocurrió un error. Intenta de nuevo.';
    }
  }

  // ----- Petición base -----------------------------------------------

  async function request(metodo, ruta, cuerpo, { publica = false } = {}) {
    const headers = { Accept: 'application/json' };
    const token = ALMACEN.getItem('token');
    if (token && !publica) headers.Authorization = `Bearer ${token}`;
    if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';

    let respuesta;
    try {
      respuesta = await fetch(`${API_BASE_URL}${ruta}`, {
        method: metodo,
        headers,
        body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      });
    } catch {
      // Sin conexión, servidor apagado o petición bloqueada por CORS (el detalle técnico va a la consola).
      console.warn('[api] No se pudo conectar con', API_BASE_URL);
      throw new ApiError(0, 'No pudimos conectarnos con el servicio. Revisa tu conexión a internet e intenta de nuevo.');
    }

    if (respuesta.status === 204) return null;
    const datos = await respuesta.json().catch(() => null);
    if (respuesta.ok) return datos;

    // Token vencido o inválido en una ruta protegida: volver al login.
    if (respuesta.status === 401 && token && !publica && ruta !== '/api/v1/auth/login') {
      cerrarSesion('expirada');
    }
    throw new ApiError(respuesta.status, mensajeDeError(respuesta.status, datos), datos);
  }

  // El backend envuelve todo en { data: ... }
  const datos = (r) => (r && 'data' in r ? r.data : r);

  // ----- Paginación (contrato del Sprint 6) ----------------------------
  // GET de listado acepta ?limit= (1-200, defecto 50) y ?offset= (>= 0) y
  // responde { data: [...], pagination: { limit, offset, total, has_more } }.

  const LIMITE_POR_DEFECTO = 50;
  const LIMITE_MAXIMO = 200;

  // Arma "?a=1&b=2" ignorando valores vacíos, null o undefined.
  function queryString(params = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return;
      q.append(k, String(v));
    });
    const texto = q.toString();
    return texto ? `?${texto}` : '';
  }

  // Una sola página: { datos, paginacion }.
  //   API.listarPagina('/api/v1/usuarios', { rol: 'cliente', limit: 50, offset: 0 })
  async function listarPagina(ruta, params = {}, opc) {
    const limit = params.limit ?? LIMITE_POR_DEFECTO;
    const offset = params.offset ?? 0;
    const r = await request('GET', `${ruta}${queryString({ ...params, limit, offset })}`, undefined, opc);
    const lista = Array.isArray(r && r.data) ? r.data : [];
    const p = (r && r.pagination) || {};
    return {
      datos: lista,
      paginacion: {
        limit: Number(p.limit ?? limit),
        offset: Number(p.offset ?? offset),
        total: Number(p.total ?? lista.length),
        has_more: Boolean(p.has_more),
      },
    };
  }

  // Todas las páginas (para selectores y catálogos): recorre con limit=200
  // mientras has_more sea true. Tiene un tope de seguridad de 50 páginas.
  //   const mesas = await API.listarTodo('/api/v1/catalogo/mesas', { activa: true }, { publica: true });
  async function listarTodo(ruta, params = {}, opc) {
    const todos = [];
    let offset = 0;
    for (let i = 0; i < 50; i += 1) {
      const { datos: pagina, paginacion } = await listarPagina(ruta, { ...params, limit: LIMITE_MAXIMO, offset }, opc);
      todos.push(...pagina);
      if (!paginacion.has_more || !pagina.length) break;
      offset += pagina.length;
    }
    return todos;
  }

  // Solo el total que cumple los filtros (para contadores del panel).
  async function contar(ruta, params = {}, opc) {
    const { paginacion } = await listarPagina(ruta, { ...params, limit: 1, offset: 0 }, opc);
    return paginacion.total;
  }

  // Ejecuta fn después de "ms" milisegundos sin nuevas llamadas (búsquedas al escribir).
  function conRetraso(fn, ms = 400) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  // ----- Formato ------------------------------------------------------

  const ESTADOS_RESERVA = {
    pendiente: ['Pendiente', 'warn'],
    aprobada: ['Aprobada', 'info'],
    confirmada: ['Confirmada', 'ok'],
    rechazada: ['Rechazada', 'danger'],
    cancelada: ['Cancelada', 'muted'],
    completada: ['Completada', 'ok'],
  };
  const ESTADOS_FINALES = ['rechazada', 'cancelada', 'completada'];

  function etiqueta(texto, variante) {
    const s = document.createElement('span');
    s.className = `etiqueta etiqueta--${variante}`;
    s.textContent = texto;
    return s;
  }

  function etiquetaEstado(estado) {
    const [texto, variante] = ESTADOS_RESERVA[estado] || [estado || '—', 'muted'];
    return etiqueta(texto, variante);
  }

  function formatearFecha(iso, conHora = true) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return conHora
      ? d.toLocaleString('es-HN', { dateStyle: 'short', timeStyle: 'short' })
      : d.toLocaleDateString('es-HN', { dateStyle: 'short' });
  }

  function formatearPrecio(valor) {
    const n = Number(valor) || 0;
    return `L ${n.toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  // "2026-12-24T18:00" (datetime-local) -> "2026-12-24T18:00:00-06:00"
  // El backend exige la zona horaria en las fechas.
  function fechaLocalAISO(valor) {
    if (!valor) return null;
    const base = valor.slice(0, 16);
    const offsetMin = -new Date(base).getTimezoneOffset();
    const signo = offsetMin >= 0 ? '+' : '-';
    const abs = Math.abs(offsetMin);
    const hh = String(Math.floor(abs / 60)).padStart(2, '0');
    const mm = String(abs % 60).padStart(2, '0');
    return `${base}:00${signo}${hh}:${mm}`;
  }

  // ISO del backend -> "2026-12-24T18:00" para un input datetime-local
  function isoAFechaLocal(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  const texto = (v) => (v === null || v === undefined || v === '' ? '—' : String(v));
  const normalizar = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  // ----- Utilidades de interfaz --------------------------------------

  // Crea elementos de forma segura (el texto nunca se interpreta como HTML).
  function el(tag, props = {}, hijos = []) {
    const nodo = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      if (k === 'text') nodo.textContent = v;
      else if (k === 'class') nodo.className = v;
      else if (k.startsWith('on')) nodo.addEventListener(k.slice(2), v);
      else nodo.setAttribute(k, v);
    });
    [].concat(hijos).forEach((h) => {
      if (h === null || h === undefined) return;
      nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
    });
    return nodo;
  }

  // Fila de tabla: celdas = [[etiqueta, contenido], ...]
  function fila(celdas) {
    return el('tr', {}, celdas.map(([label, contenido]) => el('td', { 'data-label': label }, [contenido])));
  }

  // Mensaje "vacío" o "cargando" que ocupa toda la tabla.
  function filaMensaje(tbody, mensaje) {
    const columnas = tbody.closest('table').querySelectorAll('thead th').length || 1;
    tbody.replaceChildren(el('tr', {}, [el('td', { colspan: columnas }, [el('div', { class: 'estado', text: mensaje })])]));
  }

  function mostrarAlerta(alerta, mensaje, ms = 0) {
    if (!alerta) return;
    const span = alerta.querySelector('span') || alerta;
    span.textContent = mensaje;
    alerta.classList.remove('is-hidden');
    clearTimeout(alerta._timer);
    if (ms) alerta._timer = setTimeout(() => alerta.classList.add('is-hidden'), ms);
  }

  function ocultarAlerta(alerta) {
    if (alerta) alerta.classList.add('is-hidden');
  }

  // Muestra el mensaje de un ApiError. Si el fallo es de conexión o del
  // servicio (sin respuesta, 502, 503, 504) y se pasa "reintentar", agrega un
  // botón "Reintentar". 403 y 404 ya traen su mensaje propio (mensajeDeError).
  const ERRORES_TRANSITORIOS = [0, 502, 503, 504];
  function mostrarError(alerta, err, reintentar) {
    if (!alerta) return;
    mostrarAlerta(alerta, err && err.message ? err.message : 'Ocurrió un error. Intenta de nuevo.');
    alerta.querySelectorAll('.alerta__reintento').forEach((b) => b.remove());
    if (typeof reintentar === 'function' && err && ERRORES_TRANSITORIOS.includes(err.status)) {
      alerta.append(el('button', {
        type: 'button',
        class: 'boton boton--pequeno alerta__reintento',
        text: 'Reintentar',
        onclick: () => { ocultarAlerta(alerta); reintentar(); },
      }));
    }
  }

  function setCargando(boton, cargando, textoCargando = 'Guardando…') {
    if (!boton) return;
    if (cargando) {
      boton.dataset.textoOriginal = boton.textContent;
      boton.textContent = textoCargando;
    } else if (boton.dataset.textoOriginal) {
      boton.textContent = boton.dataset.textoOriginal;
    }
    boton.disabled = cargando;
  }

  // Los modales del diseño funcionan con :target (#modal-x).
  const abrirModal = (id) => { window.location.hash = id; };
  const cerrarModal = () => { window.location.hash = 'cerrar'; };

  // Mensaje que sobrevive a una redirección (p. ej. "Reserva creada").
  function avisoPendiente(mensaje) {
    if (mensaje !== undefined) {
      sessionStorage.setItem('aviso', mensaje);
      return null;
    }
    const m = sessionStorage.getItem('aviso');
    sessionStorage.removeItem('aviso');
    return m;
  }

  const parametro = (nombre) => new URLSearchParams(window.location.search).get(nombre);

  // ----- API pública -------------------------------------------------

  return {
    get: (ruta, opc) => request('GET', ruta, undefined, opc),
    post: (ruta, cuerpo, opc) => request('POST', ruta, cuerpo, opc),
    patch: (ruta, cuerpo) => request('PATCH', ruta, cuerpo),
    put: (ruta, cuerpo) => request('PUT', ruta, cuerpo),
    delete: (ruta) => request('DELETE', ruta),
    datos,
    ApiError,
    listarPagina,
    listarTodo,
    contar,
    queryString,
    conRetraso,
    LIMITE_POR_DEFECTO,
    LIMITE_MAXIMO,

    guardarSesion,
    actualizarSesion,
    limpiarSesion,
    sesion,
    sesionVigente,
    cerrarSesion,
    requerirRol,
    INICIO_POR_ROL,

    ESTADOS_RESERVA,
    ESTADOS_FINALES,
    etiqueta,
    etiquetaEstado,
    formatearFecha,
    formatearPrecio,
    fechaLocalAISO,
    isoAFechaLocal,
    texto,
    normalizar,

    el,
    fila,
    filaMensaje,
    mostrarAlerta,
    mostrarError,
    ocultarAlerta,
    setCargando,
    vigilarSesion,
    abrirModal,
    cerrarModal,
    avisoPendiente,
    parametro,
  };
})();
