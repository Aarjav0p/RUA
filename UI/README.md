# RUA Orbital Ops UI

The RUA web dashboard is the browser interface for the existing RUA backend. It uses
the Orbital Ops Flight Director language: conversation is the primary operational feed,
while memory, model, latency, and session health appear as compact supporting systems.

The frontend connects to the same local backend as the CLI. It preserves live dashboard
polling, SSE chat streaming, access-token authentication, semantic memory search,
memory clearing, and the always-on assistant session.

## Setup

Start the RUA backend first, then run the UI:

```powershell
cd UI
npm install
npm run dev
```

Vite serves the development app at the URL printed in the terminal. The production
bundle is static and uses relative `/api` routes, so it should be served by the same
origin as the backend or through a development proxy.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm test -- --run` | Run the Vitest and Testing Library suite once |
| `npm run check:ui` | Validate source-level accessibility, motion, performance, and backend contracts |
| `npm run build` | Type-check and create the production bundle |
| `npm run preview` | Preview the production bundle locally |

## Architecture

- `src/components/layout/` owns the Flight Director shell, command strip, and systems drawer.
- `src/components/navigation/` owns the 72px desktop rail and 64px mobile navigation.
- `src/components/conversation/` owns the operational feed, reasoning disclosure, and composer.
- `src/components/intelligence/` owns metrics, charts, memory, and model telemetry.
- `src/components/dashboard/` composes Conversation, Memory, Analytics, and Settings destinations.
- `src/lib/api.ts` owns relative API requests, SSE parsing, authentication headers, and typed errors.
- `src/types/dashboard.ts` defines the shared view-model contracts.

The intelligence module is loaded through `React.lazy` so the initial conversation shell
does not wait for chart-heavy components.

## Responsive Behavior

- At `1180px` and wider, the shell shows the conversation and 288px systems column.
- Below `1180px`, systems move into a focus-managed right drawer.
- At `768px` and wider, primary navigation appears as a 72px icon-only rail.
- Below `768px`, the app uses a 56px command strip, conversation-first content, and 64px bottom navigation.
- Layouts use CSS Grid, dynamic viewport units, safe-area insets, and no viewport-width overflow.

## Design System

- Visual authority: [`../design-system/rua/MASTER.md`](../design-system/rua/MASTER.md)
- Token source: [`../design-system/rua/tokens.json`](../design-system/rua/tokens.json)
- Runtime tokens and Tailwind mappings: [`src/styles/globals.css`](src/styles/globals.css)

Exo, IBM Plex Sans, and IBM Plex Mono are bundled locally, so the UI does not depend on
a font CDN at runtime.

## Accessibility and Motion

- Semantic landmarks, a skip link, visible focus states, and accessible control names.
- Keyboard-complete navigation, composer behavior, reasoning disclosure, and drawer focus return.
- Text summaries for every chart and status text for the assistant signal.
- Motion uses `motion/react` with opacity and transform-based entry choreography.
- `prefers-reduced-motion` renders final states without decorative movement.

## Scope

Included: live backend integration, streaming conversation, authentication, semantic
memory search, destructive-action confirmation, operational telemetry, responsive
navigation, charts, settings status, and accessibility foundations.

Not included: new backend routes, new persistence models, voice, file upload, or deployment
configuration. The attachment and microphone controls remain reserved and disabled.
