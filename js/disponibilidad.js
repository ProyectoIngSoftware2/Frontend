// =====================================================================
// disponibilidad.js | Consulta de horarios libres (componente compartido)
// Endpoint público: GET /api/v1/disponibilidad (no necesita token)
//   ?fecha=YYYY-MM-DD (obligatorio) &cantidad_personas=N &duracion_minutos=15..720
// Respuesta (data): fecha, dia_semana, capacidad_requerida, duracion_minutos,
//   mesas [{id_mesa, numero_mesa, capacidad}], horarios [{hora_apertura,
//   hora_cierre, intervalo_minutos}], slots [{hora, disponible,
//   mesas_disponibles}], slots_disponibles.
// Requiere js/api.js. Lo usan el cliente (nueva reserva) y, en S4, el admin.
// =====================================================================

const Disponibilidad = (() => {
  const { el } = API;

  // Valida lo que se puede validar sin el servidor y consulta.
  async function consultar({ fecha, personas, duracion }) {
    if (!fecha) throw new Error('Elige una fecha para consultar la disponibilidad.');
    const n = Number(personas);
    const d = Number(duracion);
    if (!Number.isInteger(n) || n < 1) throw new Error('La cantidad de personas debe ser al menos 1.');
    if (!Number.isInteger(d) || d < 15 || d > 720) throw new Error('La duración debe estar entre 15 y 720 minutos.');

    const ruta = `/api/v1/disponibilidad${API.queryString({
      fecha,
      cantidad_personas: n,
      duracion_minutos: d,
    })}`;
    return API.datos(await API.get(ruta, { publica: true }));
  }

  // "2026-12-24" + "18:30" -> Date local
  const aFecha = (fecha, hora) => new Date(`${fecha}T${hora}:00`);

  // Pinta el resultado dentro de "contenedor". Cada horario libre es un botón;
  // al elegirlo se llama onElegir({ fecha, hora, mesasDisponibles }).
  function pintar(contenedor, resultado, { onElegir } = {}) {
    if (!resultado || !Array.isArray(resultado.horarios) || !resultado.horarios.length) {
      contenedor.replaceChildren(el('div', { class: 'estado', text: 'El restaurante no atiende ese día. Prueba con otra fecha.' }));
      return;
    }
    if (!resultado.mesas || !resultado.mesas.length) {
      contenedor.replaceChildren(el('div', { class: 'estado', text: `No hay mesas con capacidad para ${resultado.capacidad_requerida} personas.` }));
      return;
    }

    // Si la fecha es hoy, no ofrecer horas que ya pasaron.
    const ahora = new Date();
    const slots = (resultado.slots || []).filter((s) => aFecha(resultado.fecha, s.hora) > ahora);
    const libres = slots.filter((s) => s.disponible);

    if (!libres.length) {
      contenedor.replaceChildren(el('div', { class: 'estado', text: 'No quedan horarios libres para esa fecha, cantidad de personas y duración. Prueba con otra fecha u otra duración.' }));
      return;
    }

    const h = resultado.horarios.map((x) => `${x.hora_apertura}–${x.hora_cierre}`).join(' · ');
    contenedor.replaceChildren(
      el('p', { class: 'disp__resumen', text: `Horario del restaurante: ${h}. ${libres.length} ${libres.length === 1 ? 'horario libre' : 'horarios libres'}.` }),
      el('div', { class: 'disp__slots', role: 'group', 'aria-label': 'Horarios disponibles' },
        slots.map((s) => el('button', {
          type: 'button',
          class: `disp__slot${s.disponible ? '' : ' disp__slot--ocupado'}`,
          disabled: s.disponible ? null : 'disabled',
          'data-hora': s.hora,
          'aria-label': s.disponible ? `Reservar a las ${s.hora}` : `${s.hora}, sin disponibilidad`,
          onclick: (e) => {
            contenedor.querySelectorAll('.disp__slot--elegido').forEach((b) => b.classList.remove('disp__slot--elegido'));
            e.currentTarget.classList.add('disp__slot--elegido');
            if (onElegir) onElegir({ fecha: resultado.fecha, hora: s.hora, mesasDisponibles: s.mesas_disponibles });
          },
        }, [
          el('strong', { text: s.hora }),
          el('small', { text: s.disponible ? 'Disponible' : 'Sin cupo' }),
        ]))
      ),
      el('p', { class: 'disp__nota', text: 'La disponibilidad es una referencia: el restaurante confirma tu reserva y asigna la mesa.' })
    );
  }

  return { consultar, pintar };
})();
