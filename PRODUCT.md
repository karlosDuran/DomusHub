# PRODUCT.md — CasaHub

## Qué es CasaHub
**CasaHub** es un centro de control familiar privado (**PWA Mobile & Tablet-First**) diseñado para los **7 integrantes de una familia en Yucatán, México**, corriendo localmente en un servidor doméstico Ubuntu Server (`homelab`) detrás de Cloudflare Tunnel + Access.

## Modo de superficie
- **Operate (principal):** todas las vistas diarias (Inicio, Tareas Kanban, Inventario, Compras, Gastos, Servicios CFE, Calendario, Menú, Directorio, Agente IA y Administración) existen para completar tareas reales rápido con una mano en celular o en tablet familiar.
- La ambición visual se expresa mediante **precisión, calma, jerarquía clara y respuesta táctil nativa**, nunca con adornos distractores.

## Audiencia y escena real de uso
- **Dispositivos principales:** teléfonos Android/iOS (uso con el pulgar en casa o dentro del súper) y tablets (consulta compartida en cocina/sala, Kanban en 3 columnas, administración).
- **Condiciones reales:**
  - Horario activo **08:00 AM – 10:00 PM** (`America/Merida`); descanso nocturno **10:00 PM – 08:00 AM** con pantalla de descanso elegante y acceso a vistas offline cacheadas.
  - Subida de fotos por 4G (requiere compresión cliente `<canvas>` antes de subir).
  - Entrada rápida por perfil + PIN de 4 dígitos (sin contraseñas largas).
  - IA local en RTX 3060 (`llama-server` `:8080/v1`, `gemma-4-12b` visión / `qwen3.5-9b` agente).

## Voz y microcopy
- Español mexicano natural, claro y directo — nunca tecnicismos innecesarios ni relleno promocional.
- Sin métricas inventadas, sin tarjetas *placeholder* vacías que simulen datos falsos, sin badges redundantes.
