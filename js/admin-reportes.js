// Reportes de reservas (administrador).
// GET /api/v1/reportes/reservas?fecha_inicio&fecha_fin&estado&id_cliente&id_mesa&limit&offset
// Respuesta: { data: { filtros, resumen: { total_reservas, por_estado }, reservas, pagination } }
// Estados aceptados por el backend: pendiente, aprobada, confirmada, rechazada,
// cancelada, completada (cualquier otro valor responde 400).
// fecha_inicio y fecha_fin son inclusivas; inicio mayor que fin responde 400.
if (API.requerirRol('administrador')) {
  const { el } = API;
  const RUTA = '/api/v1/reportes/reservas';

  const filtros = {
    desde: document.getElementById('r-desde'),
    hasta: document.getElementById('r-hasta'),
    estado: document.getElementById('r-estado'),
    cliente: document.getElementById('r-cliente'),
    mesa: document.getElementById('r-mesa'),
  };
  const tbody = document.getElementById('tb-reporte');
  const alerta = document.getElementById('alerta-reporte');
  const botonCsv = document.getElementById('btn-csv');
  const valoresResumen = document.querySelectorAll('#resumen [data-estado]');

  let clientes = new Map();
  let mesas = new Map();
  let filtrosAplicados = {}; // los del último reporte generado (para el CSV)

  const nombreCliente = (id) => (clientes.get(id) || {}).nombre_completo || `Cliente #${id}`;
  const nombreMesa = (id) => {
    if (id === null || id === undefined) return 'Sin asignar';
    const m = mesas.get(id);
    return m ? `Mesa ${m.numero_mesa}` : `Mesa #${id}`;
  };
  const textoEstado = (e) => (API.ESTADOS_RESERVA[e] || [e])[0];

  const leerFiltros = () => ({
    fecha_inicio: filtros.desde.value,
    fecha_fin: filtros.hasta.value,
    estado: filtros.estado.value,
    id_cliente: filtros.cliente.value,
    id_mesa: filtros.mesa.value,
  });

  // El reporte trae la lista dentro de data.reservas; se adapta a { datos, paginacion }.
  async function pedirPagina(params) {
    const r = API.datos(await API.get(`${RUTA}${API.queryString(params)}`)) || {};
    pintarResumen(r.resumen);
    const p = r.pagination || {};
    const lista = Array.isArray(r.reservas) ? r.reservas : [];
    return {
      datos: lista,
      paginacion: {
        limit: Number(p.limit ?? params.limit),
        offset: Number(p.offset ?? params.offset),
        total: Number(p.total ?? lista.length),
        has_more: Boolean(p.has_more),
      },
    };
  }

  function pintarResumen(resumen) {
    valoresResumen.forEach((v) => {
      if (!resumen) { v.textContent = '—'; return; }
      const clave = v.dataset.estado;
      const n = clave === 'total' ? resumen.total_reservas : (resumen.por_estado || {})[clave];
      v.textContent = n === undefined || n === null ? '0' : String(n);
    });
  }

  const tabla = Paginacion.crear({
    tbody,
    ruta: RUTA,
    obtener: pedirPagina,
    params: () => filtrosAplicados,
    fila: (r) => API.fila([
      ['Código', el('a', { class: 'codigo', href: `admin-detalle-reserva.html?codigo=${encodeURIComponent(r.codigo_reserva)}`, text: r.codigo_reserva })],
      ['Cliente', nombreCliente(r.id_cliente)],
      ['Mesa', nombreMesa(r.id_mesa)],
      ['Fecha y hora', API.formatearFecha(r.fecha_hora_inicio)],
      ['Personas', String(r.cantidad_personas)],
      ['Estado', API.etiquetaEstado(r.estado)],
    ]),
    cargando: 'Generando reporte…',
    vacio: 'No hay reservas registradas.',
    vacioFiltrado: 'Ninguna reserva cumple los filtros del reporte.',
    alCargar: ({ paginacion }) => { botonCsv.disabled = paginacion.total === 0; },
  });

  async function generar() {
    API.ocultarAlerta(alerta);
    const f = leerFiltros();
    if (f.fecha_inicio && f.fecha_fin && f.fecha_inicio > f.fecha_fin) {
      API.mostrarAlerta(alerta, 'La fecha "Desde" no puede ser posterior a "Hasta".');
      return;
    }
    filtrosAplicados = f;
    botonCsv.disabled = true;
    await tabla.reiniciar();
  }

  // ----- CSV -------------------------------------------------------------
  // Usa el mismo endpoint del reporte, recorriendo todas sus páginas.

  // Evita que Excel interprete una celda como fórmula (=, +, -, @).
  function celdaCsv(valor) {
    let t = valor === null || valor === undefined ? '' : String(valor);
    if (/^[=+\-@]/.test(t)) t = `'${t}`;
    return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  }

  async function exportarCsv() {
    API.setCargando(botonCsv, true, 'Preparando…');
    try {
      const filas = [];
      let offset = 0;
      for (let i = 0; i < 50; i += 1) {
        const { datos, paginacion } = await pedirPagina({ ...filtrosAplicados, limit: API.LIMITE_MAXIMO, offset });
        filas.push(...datos);
        if (!paginacion.has_more || !datos.length) break;
        offset += datos.length;
      }
      const encabezado = ['Código', 'Cliente', 'Mesa', 'Fecha y hora', 'Duración (min)', 'Personas', 'Estado', 'Observaciones'];
      const lineas = [encabezado, ...filas.map((r) => [
        r.codigo_reserva,
        nombreCliente(r.id_cliente),
        nombreMesa(r.id_mesa),
        API.formatearFecha(r.fecha_hora_inicio),
        r.duracion_minutos,
        r.cantidad_personas,
        textoEstado(r.estado),
        r.observaciones,
      ])].map((fila) => fila.map(celdaCsv).join(','));

      // BOM para que Excel abra bien las tildes.
      const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const sufijo = [filtrosAplicados.fecha_inicio, filtrosAplicados.fecha_fin].filter(Boolean).join('_a_') || 'completo';
      const enlace = el('a', { href: URL.createObjectURL(blob), download: `reporte-reservas-${sufijo}.csv` });
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
    } catch (err) {
      API.mostrarAlerta(alerta, `No se pudo exportar: ${err.message}`);
    } finally {
      API.setCargando(botonCsv, false);
    }
  }

  // ----- Catálogos para nombres y selectores -------------------------------

  async function cargarCatalogos() {
    const [C, M] = await Promise.allSettled([
      API.listarTodo('/api/v1/clientes'),
      API.listarTodo('/api/v1/catalogo/mesas', {}, { publica: true }),
    ]);
    if (C.status === 'fulfilled') {
      clientes = new Map(C.value.map((c) => [c.id_cliente, c]));
      C.value.slice()
        .sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo, 'es'))
        .forEach((c) => filtros.cliente.append(el('option', { value: c.id_cliente, text: c.nombre_completo })));
    }
    if (M.status === 'fulfilled') {
      mesas = new Map(M.value.map((m) => [m.id_mesa, m]));
      M.value.slice()
        .sort((a, b) => String(a.numero_mesa).localeCompare(String(b.numero_mesa), 'es', { numeric: true }))
        .forEach((m) => filtros.mesa.append(el('option', { value: m.id_mesa, text: `Mesa ${m.numero_mesa}` })));
    }
  }

  // Por defecto: el mes en curso.
  (function rangoInicial() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    filtros.desde.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-01`;
    filtros.hasta.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(ultimo)}`;
  })();

  document.getElementById('form-filtros').addEventListener('submit', (e) => {
    e.preventDefault();
    generar();
  });
  botonCsv.addEventListener('click', exportarCsv);

  API.filaMensaje(tbody, 'Cargando…');
  cargarCatalogos().finally(generar);
}
