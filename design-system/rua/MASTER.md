# RUA Orbital Ops Design System

## Direction

RUA is an always-on personal AI assistant presented as a restrained aerospace flight-control console. Conversation is the primary flight feed; memory, model, latency, and session health are compact operational instruments that support it. The identity comes from precise radial geometry, channel colors, and measured typography rather than decorative effects.

## Visual Language

- **Foundation:** near-black application canvas with opaque graphite panels.
- **Primary channel:** launch blue for actions, active navigation, and primary telemetry.
- **Signal channel:** signal orange for latency, attention, and high-priority metrics.
- **Reasoning channel:** restrained amber used only while reasoning is active.
- **Status channels:** healthy green, critical red, and steel for secondary information.
- **Surfaces:** opaque, one-pixel borders, 12px panel radii, and 10px control radii.
- **Depth:** border and subtle top-edge highlight before shadow; no glassmorphism.

## Color Tokens

| Role | Value | Usage |
|---|---|---|
| `--background` | `#0B0B10` | Application canvas |
| `--surface` | `#1E1E23` | Instrument panels |
| `--surface-raised` | `#24242A` | Controls and selected rows |
| `--surface-soft` | `#2A2A31` | Secondary rows and hover states |
| `--foreground` | `#F8FAFC` | Primary text |
| `--muted` | `#94A3B8` | Secondary text |
| `--subtle` | `#8494A4` | Tertiary labels |
| `--border` | `#34343C` | Panel and control borders |
| `--primary` | `#3B82F6` | Primary action and active navigation |
| `--primary-soft` | `#93C5FD` | Accessible blue text |
| `--attention` | `#EA580C` | Latency and attention channel |
| `--cyan` | `#38BDF8` | Technical reference channel |
| `--amber` | `#F3B75B` | Active reasoning channel |
| `--success` | `#10B981` | Healthy and online states |
| `--danger` | `#EF4444` | Error and destructive states |

All text/background combinations must meet WCAG AA contrast. Color is never the only means of communicating state.

## Typography

- **UI and conversation:** IBM Plex Sans, weights 400–600.
- **Headings:** Exo, weights 500–700, with restrained tracking.
- **Telemetry:** IBM Plex Mono, weights 400–600, for measurements, timestamps, and technical values.
- Use fixed rem scales. Do not size typography from viewport width.
- Use tabular numerals for metrics, timestamps, token counts, and latency.

## Layout

- Desktop, 1180px and wider: 56px command strip, 72px icon-only rail, flexible conversation, and 288px systems column.
- Intermediate, 768px–1179px: command strip and rail remain; systems open in a focus-managed drawer.
- Mobile, below 768px: 56px command strip, conversation-first content, 64px bottom navigation, and a full-height telemetry sheet.
- Conversation receives roughly two-thirds of desktop width and retains a readable 65–75 character prose measure.
- Use CSS Grid for the dashboard skeleton and Flexbox for component internals.

## Components

### Command Strip and Navigation Rail

- The command strip carries RUA identity, assistant state, session time, uptime, health, and the telemetry disclosure.
- Desktop navigation remains icon-only at every width, with visible tooltips and `aria-current="page"`.
- Mobile navigation uses four familiar destinations with labels and a visible active state.

### Conversation Surface

- The conversation is one continuous operational feed, not a grid of consumer chat bubbles.
- Assistant output is open and left-aligned; user requests are subtly right-aligned and clearly identified.
- Reasoning uses an accessible expandable trace with a readable live state.
- The composer is a flat command surface with visible send behavior and 44×44px controls.

### Systems Instruments

- System information is information-led: readable value, label, delta, and concise trend summary.
- Memory and model instruments use flat bordered rows and wrap long model identifiers.
- Charts use launch-blue primary lines, orange latency lines, fixed dimensions, and direct text equivalents.

## Motion

- Use opacity and transform only for reveals and state changes.
- New messages enter with an 8px rise and opacity fade.
- Active reasoning uses one low-frequency amber pulse and a readable state label.
- Drawer transitions use transform and opacity; no animated blur or layout dimensions.
- Under `prefers-reduced-motion: reduce`, final states render immediately and ambient movement stops.

## Accessibility and Quality Bar

- Preserve semantic landmarks, skip navigation, visible focus, logical keyboard order, and 44×44px targets.
- Provide text equivalents for charts, assistant state, reasoning state, and retrieval results.
- Keep offline, authentication failure, empty, streaming, and error states readable and recoverable.
- Prevent long content and model identifiers from causing horizontal overflow.
- Use only Lucide SVG interface icons; no raster imagery, emoji icons, remote fonts, or generated decorative assets.
