// =====================================================================
// paginacion.js | Tablas paginadas con filtros del servidor
// ---------------------------------------------------------------------
// Requiere js/api.js. Dibuja debajo de la tabla una barra con
// "Mostrando 1–50 de 123" y los botones Anterior / Siguiente, y pide
// cada página al backend con limit y offset (contrato del Sprint 6).
//
// Uso:
//   const tabla = Paginacion.crear({
//     tbody: document.getElementById('tb-usuarios'),
//     ruta: '/api/v1/usuarios',
//     params: () => ({ rol: selRol.value, activo: selActivo.value }),
//     fila: (u) => API.fila([...]),
//     vacio: 'Todavía no hay usuarios registrados.',
//     vacioFiltrado: 'Ningún usuario coincide con los filtros.',
//   });
//   tabla.reiniciar();          // al cambiar un filtro: vuelve a la página 1
//   tabla.cargar();             // recarga la página actual (después de editar)
// =====================================================================

const Paginacion = (() => {
  const { el } = API;

  function crear({
    tbody,
    ruta,
    params = () => ({}),
    fila,
    vacio = 'No hay registros.',
    vacioFiltrado = 'Ningún registro coincide con los filtros.',
    cargando = 'Cargando…',
    publica = false,
    limite = API.LIMITE_POR_DEFECTO,
    validar = () => null, // devuelve un mensaje de error si los filtros no son válidos
    // Para respuestas con otra forma (p. ej. reportes): recibe los parámetros
    // y debe devolver { datos, paginacion } como API.listarPagina.
    obtener = (p) => API.listarPagina(ruta, p, { publica }),
    alCargar = () => {}, // recibe { datos, paginacion } después de cada carga
  }) {
    let offset = 0;
    let peticionActual = 0;

    const info = el('span', { class: 'paginacion__info', 'aria-live': 'polite' });
    const anterior = el('button', { type: 'button', class: 'boton boton--pequeno', text: '← Anterior' });
    const siguiente = el('button', { type: 'button', class: 'boton boton--pequeno', text: 'Siguiente →' });
    const botones = el('div', { class: 'paginacion__botones' }, [anterior, siguiente]);
    const barra = el('div', { class: 'paginacion is-hidden' }, [info, botones]);
    (tbody.closest('.tabla-wrap') || tbody.closest('table')).after(barra);

    const hayFiltros = (p) => Object.entries(p).some(([k, v]) => !['limit', 'offset'].includes(k) && v !== '' && v !== null && v !== undefined);

    async function cargar() {
      const filtros = params();
      const error = validar(filtros);
      if (error) {
        API.filaMensaje(tbody, error);
        barra.classList.add('is-hidden');
        return;
      }

      const id = ++peticionActual; // si llega una respuesta vieja, se descarta
      API.filaMensaje(tbody, cargando);
      anterior.disabled = true;
      siguiente.disabled = true;
      try {
        const resultado = await obtener({ ...filtros, limit: limite, offset });
        if (id !== peticionActual) return;
        const { datos, paginacion } = resultado;

        // Si se borró el último registro de la última página, retrocede una.
        if (!datos.length && offset > 0 && paginacion.total > 0) {
          offset = Math.max(0, Math.floor((paginacion.total - 1) / limite) * limite);
          return cargar();
        }

        if (!datos.length) {
          API.filaMensaje(tbody, hayFiltros(filtros) ? vacioFiltrado : vacio);
          barra.classList.add('is-hidden');
        } else {
          tbody.replaceChildren(...datos.map(fila));
          const desde = paginacion.offset + 1;
          const hasta = paginacion.offset + datos.length;
          const paginas = Math.max(1, Math.ceil(paginacion.total / limite));
          const actual = Math.floor(paginacion.offset / limite) + 1;
          info.textContent = paginas > 1
            ? `Mostrando ${desde}–${hasta} de ${paginacion.total} · Página ${actual} de ${paginas}`
            : `${paginacion.total} ${paginacion.total === 1 ? 'registro' : 'registros'}`;
          anterior.disabled = paginacion.offset === 0;
          siguiente.disabled = !paginacion.has_more;
          barra.classList.remove('is-hidden');
          botones.classList.toggle('is-hidden', paginacion.total <= limite);
        }
        alCargar(resultado);
      } catch (err) {
        if (id !== peticionActual) return;
        API.filaMensaje(tbody, err.message);
        barra.classList.add('is-hidden');
      }
    }

    function irA(nuevoOffset) {
      offset = Math.max(0, nuevoOffset);
      cargar();
      tbody.closest('table').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    anterior.addEventListener('click', () => irA(offset - limite));
    siguiente.addEventListener('click', () => irA(offset + limite));

    return {
      cargar,
      reiniciar() {
        offset = 0;
        return cargar();
      },
    };
  }

  return { crear };
})();
