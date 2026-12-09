# Conexión del Frontend con el Backend

## Cómo correrlo

1. **Backend**: por defecto el frontend apunta al Gateway desplegado
   (`https://pys-gateway.onrender.com`), así que no hace falta levantar nada en
   local. Para usar el backend local (repo `Backend`, rama `development`):
   - En el `.env` de la raíz agrega
     ```
     CORS_ORIGINS=http://127.0.0.1:5500,http://localhost:5500
     ```
     y levanta todo con `docker compose up --build`.
   - En la consola del navegador, antes de iniciar sesión:
     ```js
     localStorage.setItem('pys_api_url', 'http://localhost:8000')
     ```
     (`localStorage.removeItem('pys_api_url')` para volver al despliegue).
   - Sin `CORS_ORIGINS` el Gateway no envía cabeceras CORS y el navegador
     bloquea todas las peticiones ("No pudimos conectarnos con el servicio").
2. **Frontend**: abre la carpeta en VS Code y usa **Live Server** sobre `login.html`
   (puerto 5500). No abras los HTML con doble clic (`file://` no pasa CORS).
3. La URL base se resuelve en `js/api.js`: `window.PYS_API_URL` →
   `localStorage.pys_api_url` → `https://pys-gateway.onrender.com`.

## Estructura

| Archivo | Qué hace |
|---|---|
| `js/api.js` | Cliente HTTP único: agrega el token, traduce errores, protege páginas por rol, cierra sesión en 401 |
| `js/reservas-comun.js` | Catálogo, formulario de reserva y pantalla de detalle (compartido Admin/Cliente) |
| `js/mis-reservas.js` | Recuerda en el navegador los códigos de reserva del cliente |
| `login.js`, `js/registro.js` | Inicio de sesión y creación de cuenta |
| `js/admin-*.js`, `js/cliente-*.js` | Un script por pantalla (por ejemplo, `Admin/admin-usuarios.html` usa `js/admin-usuarios.js`) |

## Sesión

La sesión (token, rol, correo e identificadores) se guarda **solo** desde
`js/api.js`, en la constante `ALMACEN`. Hoy es `localStorage`; para que la sesión
se borre al cerrar la pestaña basta cambiarla por `window.sessionStorage`
(decisión pendiente del equipo). Ninguna pantalla debe leer o escribir la sesión
directamente: se usan `API.sesion()`, `API.guardarSesion()`,
`API.actualizarSesion()` y `API.cerrarSesion()`.

## Paginación (contrato del Sprint 6)

Los listados aceptan `?limit=` (1 a 200, por defecto **50**) y `?offset=` (desde 0),
y responden:

```json
{
  "data": [ ... ],
  "pagination": { "limit": 50, "offset": 0, "total": 123, "has_more": true }
}
```

Un `limit` u `offset` inválido devuelve **400**. Si una pantalla solo lee `data`
sin paginar, **se queda con los primeros 50 registros**.

`js/api.js` ofrece tres funciones para no repetir esta lógica:

| Función | Uso | Devuelve |
|---|---|---|
| `API.listarPagina(ruta, params, opc)` | Tablas con botones Anterior/Siguiente | `{ datos, paginacion }` |
| `API.listarTodo(ruta, params, opc)` | Selectores y catálogos que necesitan la lista completa | Arreglo con todos los registros |
| `API.contar(ruta, params, opc)` | Contadores (panel) sin descargar la lista | Número total |

`params` lleva los filtros del backend además de `limit` y `offset`; los valores
vacíos se omiten. `opc` acepta `{ publica: true }` para rutas sin token.

```js
// Una página de usuarios activos con rol cliente
const { datos, paginacion } = await API.listarPagina('/api/v1/usuarios', {
  rol: 'cliente',
  activo: true,
  limit: 50,
  offset: 0,
});
// paginacion -> { limit: 50, offset: 0, total: 123, has_more: true }

// Todas las mesas activas para un <select> (recorre páginas de 200)
const mesas = await API.listarTodo('/api/v1/catalogo/mesas', { activa: true }, { publica: true });

// Reservas pendientes para un contador
const pendientes = await API.contar('/api/v1/reservas', { estado: 'pendiente' });
```

`API.listarTodo` recorre las páginas mientras `has_more` sea `true`, con un tope
de seguridad de 50 páginas (10 000 registros).

### Tablas paginadas: `js/paginacion.js`

Las tablas del administrador usan `Paginacion.crear(...)`, que pide cada página
al backend, dibuja "Mostrando 1–50 de 123 · Página 1 de 3" con los botones
**Anterior / Siguiente**, y muestra los mensajes de carga, vacío y error.

```js
const tabla = Paginacion.crear({
  tbody: document.getElementById('tb-usuarios'),
  ruta: '/api/v1/usuarios',
  params: () => ({ rol: selRol.value, activo: selActivo.value, correo: inputCorreo.value.trim() }),
  fila: (u) => API.fila([...]),
  vacio: 'Todavía no hay usuarios registrados.',
  vacioFiltrado: 'Ningún usuario coincide con los filtros.',
});
selRol.addEventListener('change', () => tabla.reiniciar());                // vuelve a la página 1
inputCorreo.addEventListener('input', API.conRetraso(() => tabla.reiniciar())); // espera 400 ms al escribir
tabla.reiniciar();
```

Reglas:

- Los filtros se envían al backend; **ninguna tabla filtra en el navegador**.
- Los campos de texto esperan 400 ms antes de consultar (`API.conRetraso`).
- Los selectores (clientes, mesas, platillos) usan `API.listarTodo`.
- Fechas `fecha_inicio` / `fecha_fin` en formato `YYYY-MM-DD`; `fecha_fin` incluye
  todo ese día (el backend compara contra `fecha_fin + 1 día`).
- Booleanos (`activo`, `activa`, `disponible`) se envían como `true` o `false`.

## Endpoints que usa cada pantalla

| Pantalla | Endpoints |
|---|---|
| Login | `POST /api/v1/auth/login` |
| Crear cuenta | `POST /api/v1/clientes` + login automático |
| Admin · Panel | Contadores con `limit=1` y `pagination.total`: `GET /reservas?estado=…`, `GET /clientes?activo=true`, `GET /catalogo/mesas?activa=true&estado=disponible`, `GET /catalogo/platillos?disponible=true`. Próximas: `GET /reservas?fecha_inicio=<hoy>` y `GET /clientes/{id}` |
| Admin · Reservas | Agenda del día: `GET /reservas?fecha_inicio=<día>&fecha_fin=<día>` (todas las páginas, ordenadas por hora). Nueva reserva: `GET /disponibilidad` (js/disponibilidad.js). Listado: `GET /reservas` paginado con `estado`, `fecha_inicio`, `fecha_fin`, `id_cliente`, `id_mesa`; `GET /clientes` completo para nombres y selector; `POST /reservas` (con `id_cliente`) |
| Admin · Detalle | `GET /reservas/{codigo}`, `GET /clientes/{id}`, `PATCH /reservas/{codigo}` (estado y datos), `DELETE /reservas/{codigo}` |
| Admin · Clientes | `GET /clientes` paginado con `nombre`, `telefono`, `activo`; `PATCH /clientes/{id}`, `DELETE /clientes/{id}` |
| Admin · Mesas | `GET /catalogo/mesas` paginado con `estado`, `capacidad_min`, `activa`; `POST`, `PATCH/DELETE /catalogo/mesas/{id}` |
| Admin · Platillos | `GET /catalogo/platillos` paginado con `nombre`, `disponible`, `precio_min`, `precio_max`; `POST`, `PATCH/DELETE /catalogo/platillos/{id}` |
| Admin · Usuarios | `GET /usuarios` paginado con `rol`, `activo`, `correo`; `POST`, `PATCH/DELETE /usuarios/{id}`; `GET /roles` |
| Admin · Reportes | `GET /reportes/reservas` con `fecha_inicio`, `fecha_fin`, `estado`, `id_cliente`, `id_mesa`, `limit`, `offset`; `GET /clientes` y `GET /catalogo/mesas` completos para nombres. El CSV recorre todas las páginas del mismo reporte |
| Admin · Notificaciones | `GET /notificaciones` con `leida` y `fecha_desde` (todas las páginas); destinatario y tipo se filtran en el navegador; `PATCH /notificaciones/{id}` `{leida:true}`. La campana del menú cuenta las dirigidas a administración |
| Admin · Horarios y bloqueos | `GET /catalogo/horarios` paginado con `dia_semana`, `activo`; `GET /catalogo/bloqueos` paginado con `id_mesa`, `fecha_inicio`, `fecha_fin`; `POST`, `PATCH/DELETE` de cada uno; `GET /catalogo/mesas` completo |
| Cliente · Inicio / Perfil | `GET/PATCH /clientes/{id_cliente}` |
| Cliente · Nueva reserva | `GET /catalogo/mesas`, `GET /catalogo/platillos`, `POST /reservas` (sin `id_cliente`) |
| Cliente · Consultar / Detalle | `GET /reservas/{codigo}`, `PATCH` / `DELETE /reservas/{codigo}` |
| Cliente · Menú | `GET /catalogo/platillos` |

(Todas las rutas van con el prefijo `/api/v1` hacia el Gateway: `https://pys-gateway.onrender.com` por defecto, o `http://localhost:8000` si definiste `pys_api_url`.)

## Estados de reservas y mesas (revisión S7)

Revisado el 2026-12-07 contra el código del backend en `development`
(commit `9e802f7`, cierre del Sprint 6).

### Estados de reserva

Confirmado en el código (`_ESTADOS_RESERVA` en `services/reservas/app/main.py`,
restricción `CHECK` de la tabla `reservas`). Son **seis**:

| Estado | Texto en pantalla | Variante visual |
|---|---|---|
| `pendiente` | Pendiente | `warn` |
| `aprobada` | Aprobada | `info` |
| `confirmada` | Confirmada | `ok` |
| `rechazada` | Rechazada | `danger` |
| `cancelada` | Cancelada | `muted` |
| `completada` | Completada | `ok` |

- `en_curso` y `no_asistio` **no existen**: aparecían en el diseño inicial y en un
  documento del Sprint 4, pero el backend los rechaza con **400** en
  `GET /reservas` y en `GET /reportes/reservas`. El frontend solo ofrece los seis
  estados de la tabla (`API.ESTADOS_RESERVA` en `js/api.js`).
- Estados finales (sin más cambios): `rechazada`, `cancelada` y `completada`
  (`API.ESTADOS_FINALES`). En esos casos se ocultan Modificar y Cancelar.

### Transiciones de estado

Las valida la base de datos con la función `validar_transicion_estado_reserva`
(trigger `trg_reservas_validar_estado`). Esa función vive en NeonDB y **no está
en el repositorio**, así que la tabla completa de transiciones permitidas no se
puede confirmar desde el código. Lo documentado por el backend:

- El **cliente** solo puede cambiar el estado a `cancelada`; cualquier otro valor
  responde `403 "Only cancellation is allowed for clients"`.
- El **administrador** puede pedir cualquier transición; si no está permitida, la
  base responde `400 "Transición de estado no permitida: <de> → <a>."`.
  Ejemplos documentados: `confirmada → pendiente` y `completada → cancelada`
  están prohibidas.

El frontend no duplica estas reglas: muestra el mensaje del backend tal cual
(ya viene en español). **Pendiente:** pedir a Noé o David la lista completa de
transiciones de `validar_transicion_estado_reserva` para ofrecer en el selector
de estado solo las opciones válidas.

### Estados de mesa

| Origen | Valores |
|---|---|
| Crear y editar (`POST`/`PATCH /catalogo/mesas`, `EstadoMesa` en `services/catalogo/app/schemas.py`) | `disponible`, `mantenimiento` |
| Filtro `estado` del listado (Sprint 6) | Acepta cualquier texto; la documentación menciona `disponible`, `ocupada` y `mantenimiento` |

- El formulario de mesas solo ofrece `disponible` y `mantenimiento`.
- El listado y el filtro aceptan además `ocupada` y lo muestran como
  "Ocupada" (variante `info`), por si el backend llega a devolverlo.
- Una mesa se puede asignar a una reserva solo si `activa` es `true` y su estado
  es `disponible` (`Reservas.mesaUsable` en `js/reservas-comun.js`).

## Limitación conocida del backend

No existe un endpoint para que un **cliente** liste sus propias reservas
(`GET /api/v1/reservas` es solo para administradores). Por eso el cliente
consulta por código, y la pantalla "Consultar reserva" muestra además las
reservas creadas o consultadas desde ese navegador. Si el backend agrega algo
como `GET /api/v1/reservas?mias=true`, basta con cambiar `js/cliente-consultar.js`.

## Componentes compartidos del área cliente (J1–J4)

Desde S4, S5 y S6 los tres componentes también se usan en el área admin:
`js/disponibilidad.js` en "Nueva reserva", `js/notificaciones.js` en la campana
del menú lateral y en `Admin/admin-notificaciones.html` (con el destinatario
`'todas'` o `'staff'`), y `js/platillos-reserva.js` en el detalle de reserva.
Sus estilos están en `estilos.css` (antes en `Cliente/cliente.css`).

| Archivo | Qué hace | Endpoints |
|---|---|---|
| `js/disponibilidad.js` | Consulta de horarios libres; al elegir uno rellena la reserva | `GET /api/v1/disponibilidad?fecha&cantidad_personas&duracion_minutos` (público) |
| `js/notificaciones.js` | Campana con contador, lista y marcar como leída | `GET /api/v1/notificaciones`, `PATCH /api/v1/notificaciones/{id}` `{leida:true}` |
| `js/platillos-reserva.js` | Agregar, cambiar cantidad y quitar platillos de una reserva | `GET/POST /reservas/{codigo}/platillos`, `PATCH/DELETE /reservas/{codigo}/platillos/{detalle}` |

Detalles del Backend que el Frontend compensa (conviene confirmarlos con Noé y David):

- **Notificaciones:** un cliente recibe también las dirigidas al administrador de sus reservas (el filtro es por reserva, no por `destinatario`). El Frontend filtra por `destinatario` en el navegador.
- **Notificaciones:** el filtro `?tipo=` solo acepta 4 valores, pero la base guarda otros (`reserva_aprobada`, `reserva_rechazada`, `mesa_asignada`, `disponibilidad_cambiada`). No se usa `?tipo=`.
- **Platillos de la reserva:** `GET /reservas/{codigo}` devuelve las líneas sin `id_reserva_platillo`; para editar se usa `GET /reservas/{codigo}/platillos`, que sí lo trae, y los nombres salen del catálogo.
- **Platillos de la reserva:** solo se pueden cambiar con la reserva en `pendiente` o `aprobada` (si no, 400).
- **Disponibilidad:** `slots` indica cuántas mesas hay libres por hora, no cuáles; la mesa se deja "sin asignar" y el restaurante la asigna. La respuesta no cuenta reservas sin mesa.
- **Sesión:** `js/api.js` avisa 5 minutos antes de que venza el token (`API.vigilarSesion`) y `API.mostrarError(alerta, err, reintentar)` agrega el botón "Reintentar" en errores de conexión, 502, 503 y 504.
