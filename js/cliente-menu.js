// Menú (cliente): platillos disponibles del catálogo público.
if (API.requerirRol('cliente')) {
  const { el } = API;
  const grid = document.getElementById('grid-menu');
  // Se recorren todas las páginas: un GET sin limit solo trae los primeros 50 platillos.
  const cargarMenu = () => {
    grid.replaceChildren(el('div', { class: 'estado', text: 'Cargando menú…' }));
    API.listarTodo('/api/v1/catalogo/platillos', {}, { publica: true })
      .then((todos) => {
        const disponibles = todos.filter((p) => p.disponible);
        if (!disponibles.length) {
          grid.replaceChildren(el('div', { class: 'estado', text: 'El menú no tiene platillos disponibles por ahora.' }));
          return;
        }
        grid.replaceChildren(
          ...disponibles.map((p) => el('article', { class: 'platillo' }, [
            el('h3', { text: p.nombre }),
            el('p', { text: p.descripcion || '' }),
            el('span', { class: 'platillo__precio', text: API.formatearPrecio(p.precio) }),
          ]))
        );
      })
      .catch((err) => {
        const alerta = el('div', { class: 'alerta alerta--error', role: 'alert' }, [el('span')]);
        grid.replaceChildren(alerta);
        API.mostrarError(alerta, err, cargarMenu);
      });
  };
  cargarMenu();
}
