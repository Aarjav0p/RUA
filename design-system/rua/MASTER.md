# RUA Aurora Intelligence Design System

## Direction

RUA is an AI assistant dashboard that feels like a calm command instrument rather than a generic chatbot. The interface combines an expressive aurora signal layer with a dense, legible bento layout. Conversation remains primary; intelligence panels support it rather than competing with it.

## Visual Language

- **Foundation:** deep navy-black canvas with cool graphite surfaces.
- **Aurora accents:** cobalt and violet gradients with cyan highlights; no rainbow noise.
- **Reasoning accent:** restrained amber used only for active reasoning and warm system states.
- **Surfaces:** translucent graphite panels with one-pixel luminous borders and restrained blur.
- **Shape:** 16px controls, 20px cards, 28px feature panels; nested radii increase consistently.
- **Depth:** border and low-opacity inner highlight before shadow; avoid heavy drop shadows.

## Color Tokens

| Role | Value | Usage |
|---|---|---|
| `--background` | `#070A12` | App canvas |
| `--surface` | `rgba(15, 20, 34, 0.78)` | Main panels |
| `--surface-raised` | `rgba(21, 27, 45, 0.88)` | Elevated cards and controls |
| `--surface-soft` | `rgba(255, 255, 255, 0.035)` | Hover and selected rows |
| `--foreground` | `#F5F7FF` | Primary text |
| `--muted` | `#8F9AB6` | Secondary text |
| `--subtle` | `#5E6987` | Tertiary labels |
| `--border` | `rgba(158, 177, 255, 0.14)` | Panel and control borders |
| `--primary` | `#7C6CFF` | Primary action and active navigation |
| `--primary-soft` | `#A59BFF` | Primary text on dark surfaces |
| `--cyan` | `#44D7FF` | Aurora highlight and live data |
| `--amber` | `#F3B75B` | Active reasoning and warm system states |
| `--success` | `#55D6A7` | Healthy and online states |
| `--danger` | `#FF6B81` | Error and destructive states |

All text/background combinations must meet WCAG AA contrast. Decorative gradients are never the only means of communicating state.

## Typography

- **UI:** `Manrope`, weights 400–700.
- **Telemetry:** `IBM Plex Mono`, weights 400–600.
- **Display:** `Manrope` at 600–700 with tight tracking.
- Use rem-based sizes, `clamp()` for fluid display type, and no viewport-only typography.
- Tabular numerals for metrics, timestamps, token counts, and latency.

## Layout

- Desktop uses a 12-column bento grid inside the application shell.
- Navigation rail: 72px expanded to 224px on wide screens; icon-only on narrow desktop.
- Conversation column: minimum 520px, fluid growth, maximum 900px.
- Intelligence rail: 320–360px on large screens; collapses into a drawer below 1180px.
- Mobile: 56px top bar, content-first conversation, 64px bottom navigation; analytics opens as a full-height sheet.
- Use CSS Grid for the dashboard skeleton, Flexbox for component internals, and container queries for card-level adaptation.

## Components

### Navigation Rail

- Semantic `nav` with `aria-current="page"` on the active destination.
- Icon buttons have visible tooltips and accessible names.
- Desktop collapse uses Motion layout animation; mobile opens a focus-managed drawer.

### Conversation Surface

- Human messages align to the inline end; RUA replies align to the inline start.
- RUA replies are borderless and open; reasoning is an independently collapsible timeline.
- Composer is a single rounded control with textarea, attach, microphone, and send actions.
- Composer expands by content size but never covers the final message.

### Intelligence Cards

- Use semantic headings, concise labels, one primary metric per card, and supporting sparklines only when they add information.
- Activity, latency, memory, and model cards each have a loading, populated, and empty state.
- Dense metrics remain readable at 375px by collapsing two columns into one.

### Signal Core

- A lightweight CSS/SVG signal core replaces a heavy canvas in the first implementation.
- It reflects idle, thinking, replying, and offline states through color, ring geometry, and text—not motion alone.
- If canvas is added later, render it only while visible and pause it when the document is hidden.

## Motion

- Use Motion springs for navigation expansion, drawer entry, panel reveals, and composer state changes.
- Use opacity and transform for entry motion; avoid animating grid dimensions or backdrop blur during interaction.
- Initial card reveal: opacity 0→1, translateY 12→0, stagger 40ms.
- Interactive feedback: scale 1→0.98→1 on press, 140–180ms.
- Reasoning updates use a restrained amber pulse; no flashing above three flashes per second.
- Under `prefers-reduced-motion: reduce`, render final states immediately and disable decorative loops.

## Performance

- Lazy-load chart-heavy and route-specific modules.
- Use SVG charts with a fixed viewBox for the prototype; reserve dimensions with `aspect-ratio` to prevent CLS.
- Apply `content-visibility: auto` and `contain-intrinsic-size` to offscreen dashboard cards.
- Keep the aurora background on pseudo-elements and compositor-friendly transforms/opacity only.
- Avoid continuous layout reads and React state updates for decorative motion.

## Accessibility

- Full keyboard navigation with visible `:focus-visible` rings.
- Skip link before navigation.
- Correct landmarks and heading hierarchy.
- `aria-live="polite"` for status updates and composer send feedback.
- Icon-only controls require accessible names; decorative icons use `aria-hidden="true"`.
- Touch targets are at least 44×44px.
- Text contrast is at least 4.5:1; large text and UI boundaries are at least 3:1.

## Anti-Patterns

- No glassmorphism without readable contrast.
- No rainbow gradients, excessive glow, or floating decorative orbs.
- No generic AI sparkle icons or emoji as controls.
- No hover translations that shift neighboring layout.
- No chat bubbles that resemble consumer messaging apps.
- No hidden chart values without a textual summary.
