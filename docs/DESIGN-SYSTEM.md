# SlumberOps design system

Dark-first, nighttime identity: a midnight-ink canvas, a gold moon as the brand mark, violet for anything you can act on.

## Tokens (`app/globals.css`)

| Token | Value | Use |
| --- | --- | --- |
| `ink` | `#0f1526` | Page background |
| `panel` | `#151c31` | Cards, tables, sidebar drawer |
| `raise` | `#1c2440` | Hover, selected rows, secondary buttons |
| `rule` | `#29334f` | Borders and dividers |
| `text` / `muted` / `faint` | `#e9edf6` / `#a6b0c7` / `#8590ab` | Primary, secondary, metadata text (all ≥ 4.5:1 on `panel`) |
| `accent` | `#a395ff` | Primary buttons, links, focus ring, active nav, running state |
| `moon` | `#f4c46a` | Brand mark only |
| `pass` / `warn` / `fail` | `#5fd4a5` / `#f2c14e` / `#f28b82` | Status, always paired with an icon and a word |

Type: Geist (UI) and Geist Mono (code, IDs, diffs only). Scale: 12 / 14 / 16 / 18 / 24 / 36–60 px.
Spacing: Tailwind's 4 px unit used in 8 px steps (2, 4, 6, 8 …). Radii: 6 px controls, 8 px inner cards, 12 px panels.

## Themes

- **Dark** (default) and **Light** swap the same CSS variables (`:root` and `:root[data-theme="light"]`), so every component follows automatically. Light values are contrast-checked for white surfaces.
- **Liquid glass** (`:root[data-glass="on"]`) is opt-in: panels, header and sidebar become translucent (55 to 60%) with a 24 px backdrop blur over an ambient sky. It turns off under `prefers-reduced-transparency`.
- A script in `<head>` applies the saved choice before first paint, so there is no flash. `?theme=light|dark` and `?glass=1` override it for one visit.

## Components (`app/_components/ui.tsx`)

- `StatusBadge` + `StatusMark`: Waiting, Running, Completed, Failed, Warning. Icon + word + color, never color alone.
- `PageHeader`, `Panel`, `Metric`: page title with actions, sectioned container, number tile.
- `SkeletonRows` / `Skeleton`: loading. `EmptyState`: what is missing and the next action. `ErrorNote`: what failed, with Try again.
- `PlannedNote`: dashed notice for features the backend does not support yet. Used instead of fake controls.
- `Tooltip`: hover and keyboard focus, `aria-describedby`.
- `SegmentedFilter`: radio-group filters. `PriorityTag`: P0 red, P1 amber, P2+ neutral.
- Buttons (`globals.css`): `btn-primary`, `btn-secondary`, `btn-ghost`; all have hover, focus-visible and disabled states.

## Page architecture

- `/` landing: hero, services, start a run (examples or your repo), workflow timeline, recent runs.
- Dashboard (`app/(dashboard)`, sidebar on desktop, drawer on mobile): Overview, Backlog, Workflows, Run detail (`/runs/[runId]`), AI agents, Patches and reviews, Deployments, Activity and logs, Integrations, Settings.

## Data sources (no mock data)

| Page | Source |
| --- | --- |
| Backlog, Overview metrics, Agents counts | `GET /api/backlog` (Vercel Board tasks) |
| Run detail | Live stream / session history; older runs fall back to the Board thread (`GET /api/backlog/[id]`) |
| Activity | `GET /api/activity` (latest 10 Board threads) |
| Deployments | `GET /api/deployments` (Vercel REST API, previews project) |
| Integrations, service status | `GET /api/health` |
| Patches | Runs from this browser session |

Not supported by the backend, shown as planned notes: pull requests, approvals or "needs review", pause, resume and cancel, branch and commit per run, team settings.
