# RUA Focused Chat Design System

## Direction

RUA is an always-on personal AI assistant presented as a quiet, focused conversation space. The chat canvas is the product. Memory, model, analytics, settings, and system telemetry remain available in a focused workspace drawer instead of competing with the conversation.

## Visual Language

- **Foundation:** near-black neutral canvas with opaque graphite surfaces.
- **Accent:** one violet channel for actions, focus, and the assistant identity.
- **Status channels:** green, amber, and red are reserved for state only.
- **Surfaces:** quiet one-pixel borders, soft 12–22px radii, and minimal elevation.
- **Depth:** border and surface contrast before shadow; no glassmorphism or ambient gradients.
- **Density:** generous whitespace around conversation content with compact supporting controls.

## Color Tokens

| Role | Value | Usage |
|---|---|---|
| `--background` | `#09090B` | Application canvas |
| `--surface` | `#141416` | Composer and supporting panels |
| `--surface-raised` | `#1B1B1F` | Controls and selected rows |
| `--surface-soft` | `#242429` | Hover and secondary rows |
| `--foreground` | `#F7F7F8` | Primary text |
| `--muted` | `#A1A1AA` | Secondary text |
| `--subtle` | `#8B8B95` | Tertiary labels |
| `--border` | `#2A2A30` | Panel and control borders |
| `--primary` | `#7C5CFC` | Primary action and active workspace |
| `--primary-soft` | `#C4B5FD` | Accessible violet text |
| `--attention` | `#F59E0B` | Attention and active reasoning |
| `--cyan` | `#67E8F9` | Technical references |
| `--amber` | `#FBBF24` | Active reasoning channel |
| `--success` | `#34D399` | Healthy and online states |
| `--danger` | `#F87171` | Error and destructive states |

All text/background combinations must meet WCAG AA contrast. Color is never the only means of communicating state.

## Typography

- **UI and conversation:** IBM Plex Sans, weights 400–600.
- **Telemetry:** IBM Plex Mono, weights 400–600, for measurements and timestamps.
- Use fixed rem scales. Do not size typography from viewport width.
- Use tabular numerals for metrics, timestamps, token counts, and latency.

## Layout

- The application uses one full-height column at every viewport size.
- The compact 64px header contains RUA identity, live assistant state, and one workspace trigger.
- Conversation content uses a centered maximum width of 768px with a 65–75 character prose measure.
- Supporting destinations replace the main canvas and remain reachable from the workspace drawer.
- The workspace drawer enters from the left edge, uses up to 360px width, and fills the viewport height.

## Components

### Header

- Keep the header minimal: identity, live state, and workspace trigger only.
- Never expose session time, uptime, or system metrics on the chat surface.

### Workspace Drawer

- Use a native modal `<dialog>` for native focus containment, Escape dismissal, and inert background behavior.
- The trigger exposes `aria-expanded` and `aria-controls`; closing restores focus to the trigger.
- List Chat, Memory, Analytics, and Settings with explicit active state.
- Place System Overview below the destination list as secondary information.

### Conversation Surface

- Assistant output is open, left-aligned prose. User requests are subtly right-aligned and clearly identified.
- Reasoning uses an accessible expandable trace with a readable live state.
- The composer is a single quiet surface with one send action and 44×44px controls.
- Remove the textarea's native border and let it grow with its content; show focus feedback on the outer form.
- Do not add attachment, microphone, memory-status, or shortcut chrome until those features work.

## Motion

- Use Motion for destination changes, drawer entry/exit, message arrival, empty-state entrance, and button feedback.
- Prefer opacity and transforms; use springs for interruptible drawer movement.
- Keep UI transitions between 150 and 300ms.
- Use the empty-state signal bloom once, never as a persistent loop.
- Respect reduced-motion preferences through `MotionConfig reducedMotion="user"` and CSS fallbacks.

## Accessibility

- Maintain a skip link, semantic header/main landmarks, and a focusable main region.
- Keep all actionable controls at least 44 by 44 pixels with visible keyboard focus.
- Associate labels with all inputs and preserve IME-safe Enter-to-submit behavior.
- Do not rely on color alone for status.

## Avoid

- Persistent navigation rails, bottom tabs, telemetry columns, and instrument labels.
- Multiple active accent colors on the conversation screen.
- Decorative motion that runs continuously.
- Heavy card grids, glass effects, gradients, and excessive shadows.
