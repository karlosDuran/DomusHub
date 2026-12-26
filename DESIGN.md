---
product: CasaHub
mode: Operate
world: wayfinding-cartography-signage-midnight-transit-diagram
worldName: Mapa Nocturno (Midnight Enamel & Porcelain)
---

# DESIGN.md — Sistema de Diseño de CasaHub (Mapa Nocturno)

## 1. Mundo Visual y Paleta
Inspirado en señalética metropolitana esmaltada en azul medianoche y blanco porcelana (`wayfinding-cartography-signage-midnight-transit-diagram`), traducido al modo **`Operate`** para teléfonos y tablets familiares.

- **Tema por defecto:** Oscuro (**Midnight Enamel `#0B1230`**).
- **Tema claro alternable:** **Porcelain Daylight** (`#F4F7FC` fondo, `#FFFFFF` tarjetas) conservando el shell (rail/barra lateral y cabecera móvil) en **Midnight Enamel `#0B1230`** para mantener identidad inconfundible en ambos temas.

| Token semántico | Oscuro (Default `.dark`) | Claro (`:root`) | Uso |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0B1230` | `#F4F7FC` | Fondo principal (esmalte azul medianoche / porcelana) |
| `--bg-surface` | `#101B42` | `#FFFFFF` | Tarjetas y paneles |
| `--bg-elevated` | `#152354` | `#FFFFFF` | Modales, bottom sheets, menús |
| `--bg-subtle` | `#18285E` | `#EAF0FA` | Inputs, pistas y fondos secundarios |
| `--bg-shell` | `#080E26` | `#0B1230` | Sidebar / Rail y barra superior (siempre esmalte medianoche) |
| `--border-subtle` | `rgba(240, 246, 255, 0.14)` | `rgba(11, 18, 48, 0.10)` | Líneas finas de porcelana |
| `--border-strong` | `rgba(240, 246, 255, 0.28)` | `rgba(11, 18, 48, 0.20)` | Bordes de inputs y elementos enfocados |
| `--text-primary` | `#F8FAFF` | `#0B1230` | Títulos y datos principales |
| `--text-secondary` | `#A9B8D9` | `#475569` | Subtítulos y metadatos |
| `--text-tertiary` | `#6E82AD` | `#7A8BA8` | Pistas y marcas secundarias |
| `--line-cobalt` | `#2D6BFF` | `#1E5BFF` | Acción primaria, foco, barra activa de navegación |
| `--line-green` | `#22C55E` | `#16A34A` | Estado saludable, servidor en línea, stock al día |
| `--line-amber` | `#FFC20E` | `#D97706` | Alertas preventivas, caducidad, monitor CFE |
| `--line-scarlet` | `#F03E4D` | `#DC2626` | Crítico, errores, acciones destructivas |

## 2. Pieza Firma (Signature Move)
- **Ruta del Día (`08:00 → Ahora → 21:45 Respaldo → 22:00 Reposo`):** diagrama lineal estilo estación de tránsito con nodos de porcelana, anillo vivo iluminado para la hora actual de Mérida (`tabular-nums`) y avance real sobre el horario activo.
- **Líneas de Estado del Hogar:** cada módulo principal (Tareas = Cobalto, Inventario = Verde, Gastos/CFE = Ámbar) lleva un trazo horizontal corto de línea de señalética y lectura numérica tabular a la derecha.
- **Barra de Navegación Activa:** barra inferior cobalto de `3px` deslizante con resorte (`layoutId`) bajo la pestaña activa en teléfono y junto al ítem activo en tablet/PC.

## 3. Tipografía y Movimiento
- **Tipografía:** `Plus Jakarta Sans Variable` (*self-hosted* offline), `font-variant-numeric: tabular-nums` en reloj, PIN, horarios, conteos y montos.
- **Movimiento (Emil Kowalski):** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`, `:active { transform: scale(0.97) }`, morph de avatar `layoutId` en Login, Vaul `shouldScaleBackground` en móvil, `prefers-reduced-motion` respetado.
