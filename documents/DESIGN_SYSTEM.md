# Design system — FlexFit Studio (visual pass)

Deliberately small. Dark studio UI, not a new brand. Tokens live in `src/app/globals.css`. Primitives live in `src/components/ui/`.

## Color (semantic)

| Token | Role | Hex |
|---|---|---|
| `--bg` | Page background | `#0f1115` |
| `--panel` | Card / surface | `#171a21` |
| `--panel-hover` | Hovered surface | `#1c212b` |
| `--border` | Hairline | `#2a3140` |
| `--text` | Primary copy | `#e8eaef` |
| `--muted` | Secondary copy | `#9aa3b5` |
| `--primary` | Primary action / success | `#4ade80` |
| `--primary-hover` | Primary hover | `#37c96f` |
| `--primary-fg` | Text on primary | `#07120b` |
| `--danger` | Destructive / error | `#f87171` |
| `--danger-bg` | Error surface | `#3a1518` |
| `--warning` | Caution / waitlist / full | `#fbbf24` |
| `--warning-bg` | Warning surface | `#3a2a12` |
| `--info` | Neutral emphasis | `#7dd3fc` |
| `--focus` | Focus ring | `#4ade80` |

Do not introduce a second green or a second red on a page.

## Type

| Role | Class |
|---|---|
| Page title | `text-2xl font-semibold tracking-tight` |
| Section | `text-base font-medium` |
| Body | `text-sm` |
| Caption / tile label | `text-xs uppercase tracking-wide muted` |
| Stat value | `text-xl font-semibold tabular-nums` |

## Spacing

Page sections: `space-y-8`. Card padding: `p-4` (compact) or `p-5` (forms). Control gap: `gap-2` / `gap-3`. Max content width stays `max-w-5xl` from the layout.

## Components

- **Button** — `.btn` + `.btn-primary` | `.btn-secondary` | `.btn-danger` | `.btn-ghost` | `.btn-sm`
- **Card** — `.panel` (existing class, now with consistent padding utilities)
- **Badge** — `<StatusBadge tone="success|warning|danger|neutral|info">`
- **EmptyState** — title + optional hint
- **Skeleton** — pulsing bars for list pages
- **Toast** — success/error, auto-dismiss; does not change mutation payloads

## Status mapping (same meaning everywhere)

| Domain | Tone |
|---|---|
| booked / attended / active / paid | success |
| waitlisted / full / pending | warning |
| cancelled / inactive / failed / expired | danger |
| credits remaining | info if > 0, danger if 0 |

## What this system does *not* do

It does not add routes, change form fields, rewrite server error strings, or introduce refund/check-in/book actions that were not already on the page.
