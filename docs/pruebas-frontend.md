# Pruebas de integración del Frontend

Pruebas hechas con el Frontend real conectado al Backend real (rama `development`, Docker Compose, NeonDB).

- **Fecha de la ronda:** _____ / 12 / 2026
- **Backend:** `development`, commit `________` (Sprint 5, PR #10)
- **Frontend:** `main`, commit `________`
- **Navegador:** ________
- **Usuarios de prueba:** 1 administrador, Cliente A y Cliente B (no escribir correos reales ni contraseñas aquí)

> Las capturas van en `docs/evidencias/` con el nombre de la prueba (ej. `P2-credenciales-invalidas.png`). Nunca mostrar contraseñas, el token ni el `JWT_SECRET`.

## Resultados

Estado: `OK`, `FALLA` o `PENDIENTE`.

| # | Prueba | Responsable | Estado | Fecha | Observaciones | Evidencia |
|---|---|---|---|---|---|---|
| P1 | Login válido (administrador y cliente) | Julissa | PENDIENTE | | | |
| P2 | Login inválido | Julissa | PENDIENTE | | | |
| P3 | Acceso por rol a las pantallas | Julissa | PENDIENTE | | | |
| P4 | Sin token, token inválido y token vencido (incluye aviso de sesión por vencer) | Julissa | PENDIENTE | | | |
| P5 | Cliente intenta operaciones de administrador (esperado 403) | Julissa | PENDIENTE | | | |
| P6 | Catálogo público y cambios de mesas y platillos llegan al Backend | Sebastián | PENDIENTE | | | |
| P7 | Crear, consultar y cancelar una reserva como cliente | Julissa | PENDIENTE | | | |
| P8 | Un cliente no ve reservas de otro (esperado 404) | Julissa | PENDIENTE | | | |
| P9 | Admin: listar, filtrar, cambiar estado y crear reserva para un cliente | Sebastián | PENDIENTE | | | |
| P10 | Usuarios, roles, horarios y bloqueos (CRUD) | Sebastián | PENDIENTE | | | |
| P11 | Paginación con más de 50 registros | Sebastián | PENDIENTE | | | |
| P12 | Errores de conexión (apagar el Gateway y revisar el mensaje) | Sebastián | PENDIENTE | | | |
| P13 | Disponibilidad, notificaciones y platillos de la reserva | Julissa | PENDIENTE | | | |
| P14 | Reportes y agenda diaria | Sebastián | PENDIENTE | | | |

## Capturas de pantallas (área cliente)

| Pantalla | Archivo | Hecha |
|---|---|---|
| Login | `docs/evidencias/pantalla-login.png` | [ ] |
| Registro | `docs/evidencias/pantalla-registro.png` | [ ] |
| Nueva reserva con disponibilidad | `docs/evidencias/pantalla-nueva-reserva.png` | [ ] |
| Consultar reserva | `docs/evidencias/pantalla-consultar.png` | [ ] |
| Detalle con platillos | `docs/evidencias/pantalla-detalle-platillos.png` | [ ] |
| Notificaciones | `docs/evidencias/pantalla-notificaciones.png` | [ ] |
| Perfil | `docs/evidencias/pantalla-perfil.png` | [ ] |

## Hallazgos para el equipo de Backend

Anotar aquí cualquier comportamiento inesperado del Backend (comando o pasos exactos, resultado esperado y resultado real).

| # | Hallazgo | Quién lo reportó | Estado |
|---|---|---|---|
| 1 | Un cliente recibe también las notificaciones dirigidas al administrador (se filtra en el Frontend por `destinatario`). | Julissa | Reportado / pendiente |
| 2 | El filtro `?tipo=` de notificaciones solo acepta 4 valores, pero la base guarda otros. | Julissa | Reportado / pendiente |
| 3 | `GET /reservas/{codigo}` no devuelve el identificador de cada línea de platillo. | Julissa | Reportado / pendiente |
| 4 | No hay horarios de atención cargados por defecto; sin ellos, disponibilidad devuelve `slots` vacío. | Julissa | Informativo |
