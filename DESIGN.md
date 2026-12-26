---
product: CasaHub
mode: Operate
world: architectural-monochrome-studio-obsidian
worldName: Studio Obsidian (Monocromo Arquitectónico Oscuro)
---

# DESIGN.md — Sistema de Diseño de CasaHub (Studio Obsidian)

## 1. Paleta y Superficies
Diseño monocromo arquitectónico de estudio con **modo oscuro Obsidiana (`#0B0B0D`) como tema predeterminado** y modo claro Alabastro (`#F3F2EE`) alternable, con superficies físicas en 3 planos (borde superior especular + sombra de contacto + sombra ambiental) y avatares minerales armonizados en OKLab.

| Token semántico | Oscuro (Default `.dark`) | Claro (`:root`) | Uso |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0B0B0D` | `#F3F2EE` | Fondo principal con luz ambiental de estudio |
| `--bg-surface` | `#141417` | `#FFFFFF` | Tarjetas y paneles |
| `--bg-elevated` | `#1B1B20` | `#FFFFFF` | Modales, bottom sheets y menús |
| `--bg-subtle` | `#1E1E23` | `#ECEAE4` | Inputs, pistas y fondos secundarios |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | `rgba(20, 20, 18, 0.08)` | Bordes finos de 1px |
| `--text-primary` | `#F5F5F7` | `#141413` | Títulos y datos principales |
| `--text-secondary` | `#A1A1AA` | `#5C5B57` | Subtítulos y metadatos |
| `--accent` | `#F4F4F5` (ink `#0C0C0E`) | `#18181B` (ink `#FAFAFA`) | Botón primario y selección activa |

## 2. Tipografía, Navegación y Movimiento
- **Tipografía:** `Plus Jakarta Sans Variable` (*self-hosted* offline), `tabular-nums` en reloj, PIN, conteos y cumplimiento.
- **Navegación responsiva:** Dock flotante translúcido (`glass-dock`) + Vaul bottom sheets en teléfono (`< 768px`), Navigation Rail (`82px`) en tablet vertical (`768–1023px`) y Sidebar translúcida (`256px`) con píldora en resorte en tablet horizontal y escritorio (`>= 1024px`).
- **Movimiento (Emil Kowalski):** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `:active { transform: scale(0.97) }`, morph de avatar `layoutId` en Login y respeto total a `prefers-reduced-motion`.
