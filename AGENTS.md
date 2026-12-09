# AGENTS.md

Frontend de "Punto y Sal": sitio **estático HTML + CSS + JS** (sin frameworks, sin `package.json`, sin build/lint/test). Consume un backend FastAPI a través de un API Gateway.

## Cómo correrlo

- Abrir con **VS Code + Live Server** sobre `login.html` (puerto 5500). **Nunca** abrir HTML con doble clic (`file://` rompe CORS).
- Backend: por defecto el Gateway desplegado `https://pys-gateway.onrender.com`. Para un backend local, define `localStorage.pys_api_url = 'http://localhost:8000'` (ver `docs/conexion-backend.md`). Si el backend no responde, el frontend muestra "No pudimos conectarnos con el servicio"; la primera petición tras un arranque en Render puede tardar (cold start).
- No hay comandos de build ni suites automatizadas. La verificación es manual contra `docs/pruebas-frontend.md` (checklist de pruebas de integración); las capturas van en `docs/evidencias/`.

## Reglas que rompen el patrón por defecto

- **Todas las peticiones pasan por `js/api.js`.** Nunca escribir `fetch` directo en una pantalla. Cargar primero `<script src="../js/api.js">` y después el script de la página.
- **Nunca `innerHTML` con datos del backend.** Usar `textContent` o el helper `API.el(tag, props, hijos)` (seguro contra XSS). Esto aplica a textos, filas de tabla (`API.fila`, `API.filaMensaje`) y mensajes de error.
- **La sesión solo se toca desde `api.js`**: `API.sesion()`, `API.guardarSesion()`, `API.actualizarSesion()`, `API.cerrarSesion()`. No leer/escribir `localStorage` directamente (las claves están en `CLAVES_SESION`).
- **Filtrado siempre en el servidor.** Ninguna tabla filtra en el navegador; los parámetros de filtro van al backend. Los campos de texto esperan 400 ms con `API.conRetraso`.
- **Fechas con zona horaria**: enviar ISO-8601 con offset mediante `API.fechaLocalAISO(valor)` (el backend lo exige); mostrar con `API.formatearFecha` (locale `es-HN`).

## Arquitectura (no visible en los nombres de archivo)

- `js/api.js` es el cliente HTTP compartido **y** la capa de sesión/roles/errores/UI. Helpers importantes: `API.requerirRol('administrador')` al inicio de cada página protegida, `API.listarPagina/listarTodo/contar` para paginación (contrato: `limit` 1–200 defecto 50, `offset` ≥ 0, respuesta `{ data, pagination }`; leer solo `data` sin paginar deja la pantalla con 50 registros), `API.abrirModal/cerrarModal` (modales por `:target`), `API.avisoPendiente` (mensajes que sobreviven a redirecciones).
- El backend envuelve todo en `{ data: ... }`: usar `API.datos(respuesta)`.
- Errores del backend (en inglés) se traducen al español en el mapa `TRADUCCIONES` de `api.js`; un mensaje nuevo del backend se agrega ahí, no en cada pantalla. En 401 la sesión se cierra sola; 403 = sin permiso.
- Convención: cada pantalla tiene su HTML y un JS con el mismo nombre (`Admin/admin-mesas.html` → `js/admin-mesas.js`). Scripts de apoyo (siempre en este orden): `api.js`, `notificaciones.js`, `paginacion.js`, `reservas-comun.js`, luego el de la página.
- `api.js` calcula rutas relativas (`RAIZ`) detectando `/(Admin|Cliente)/` en la URL: las páginas en esas carpetas usan `../`, las de la raíz no. Una página nueva fuera de esas carpetas necesita revisarse.
- Roles: `administrador` y `cliente`. El control de acceso del frontend es solo UX; la seguridad real la aplica el backend validando el JWT.
- Estilos: `estilos.css` global (raíz) + `Cliente/cliente.css` por área. Paleta y convención BEM-ish en clases (`boton--primario`, `etiqueta--warn`).

## Idioma

Todo el código, comentarios, nombres de variables/funciones, textos de UI y mensajes de error están en **español** (incluyendo nombres de dominio: reserva, mesa, platillo). Mantenerlo así.

## Documentación clave

- `docs/conexion-backend.md`: referencia operativa real — endpoints por pantalla, contrato de paginación, reglas de tablas y filtros. Es la fuente autoritativa de cómo se cablea cada pantalla al backend.
- `docs/pruebas-frontend.md`: checklist de pruebas manuales P1–P14 con hallazgos conocidos del backend (p. ej. notificaciones se filtran en el frontend por `destinatario`).
- `docs/arquitectura-frontend.md` es una **propuesta inicial con React/Vite que NO corresponde al código actual** (HTML/JS vanilla). No seguirla como guía de estructura.
- `README.md`: instalación, roles y tabla de síntomas/causas.

## Git

- Commits en estilo conventional en español, con scope: `feat(admin): ...`, `fix: ...`, `docs: ...`, `style: ...` (ver historial).
- Rama local actual: `master`. Sin remoto configurado en este clon.
- No guardar secretos ni credenciales de prueba en el repo (es público); pedirlos al equipo de backend.
