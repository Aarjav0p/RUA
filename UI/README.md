# RUA Aurora Intelligence UI

The RUA web dashboard is a frontend-only prototype for the approved Aurora Intelligence
direction. Conversation remains the primary task, while memory, analytics, model
telemetry, and session signals provide supporting context.

This release uses deterministic local mock data. It does not call the Python backend,
the NVIDIA NIM API, an authentication service, or any other remote endpoint.

## Setup

```powershell
cd UI
npm install
npm run dev
```

Vite serves the development app at the URL printed in the terminal. The production
build is static and can be hosted by any static file server.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm test -- --run` | Run the Vitest and Testing Library suite once |
| `npm run check:ui` | Validate source-level accessibility, motion, performance, and offline contracts |
| `npm run build` | Type-check and create the production bundle |
| `npm run preview` | Preview the production bundle locally |

## Architecture

- `src/components/layout/` owns the application shell, header, and intelligence drawer.
- `src/components/navigation/` owns desktop and mobile primary navigation.
- `src/components/conversation/` owns the message thread, reasoning disclosure, and composer.
- `src/components/intelligence/` owns metrics, charts, memory, and model telemetry.
- `src/components/dashboard/` composes Conversation, Memory, Analytics, and Settings destinations.
- `src/data/mockDashboard.ts` is the replaceable data boundary for future API integration.
- `src/types/dashboard.ts` defines the shared view-model contracts.

The intelligence module is loaded through `React.lazy` so the initial conversation shell
does not wait for chart-heavy components.

## Responsive Behavior

- At `1181px` and wider, the shell shows the conversation and 340px intelligence rail.
- Below `1181px`, intelligence moves into a focus-managed header drawer.
- At `768px` and wider, primary navigation appears as a rail; it expands at `1440px`.
- Below `768px`, the app uses a 56px header, conversation-first content, and 64px bottom navigation.
- Layouts use CSS Grid, dynamic viewport units, safe-area insets, and no viewport-width overflow.

## Design System

- Visual authority: [`../design-system/rua/MASTER.md`](../design-system/rua/MASTER.md)
- Token source: [`../design-system/rua/tokens.json`](../design-system/rua/tokens.json)
- Runtime tokens and Tailwind mappings: [`src/styles/globals.css`](src/styles/globals.css)

Manrope and IBM Plex Mono are bundled locally, so the prototype does not depend on a
font CDN at runtime.

## Accessibility and Motion

- Semantic landmarks, a skip link, visible focus states, and accessible control names.
- Keyboard-complete navigation, composer behavior, reasoning disclosure, and drawer focus return.
- Text summaries for every chart and status text for the assistant signal.
- Motion uses `motion/react` with opacity and transform-based entry choreography.
- `prefers-reduced-motion` renders final states without decorative movement.

## Scope

Included: responsive dashboard composition, navigation, mock conversation, local message
composition, mock telemetry, charts, settings status, and accessibility foundations.

Not included: live APIs, authentication, persistence, LLM streaming, voice, file upload,
backend routes, or deployment configuration.
