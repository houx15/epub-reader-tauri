# Plan 3 — Typography, Theme & Stats: Implementation Summary

**Date:** 2026-04-13
**Plan:** [2026-04-13-plan-3-typography-theme-stats.md](./plans/2026-04-13-plan-3-typography-theme-stats.md)
**Branch:** `main`
**Workflow:** subagent-driven-development, strict TDD per phase

---

## Outcome

All seven phases shipped. All quality gates green.

| Gate | Result |
|---|---|
| Rust tests | **58 passed** / 0 failed |
| TS/Vitest tests | **67 passed** across 31 files / 0 failed |
| Playwright smoke | **1/1 passed** |
| Coverage (stmts / branches / funcs / lines) | **85.36% / 77.5% / 81.08% / 85.91%** |
| tdd-guardian thresholds (70/60/70/70) | ✅ all exceeded |

---

## What shipped

### Phase T — Rust: settings & stats domain

- **`db/settings.rs`** — Typed `Settings` struct (fontFamily, fontSize, lineHeight, margin, justify, cjkSpacing, theme) with strict per-field validation. Ranges: fontSize 12–32, lineHeight 1.2–2.2, margin 16–120. Enums: theme ∈ {light,sepia,dark}, fontFamily ∈ {serif,sans,system}. Per-book rows override global rows (merge on load).
- **`commands/settings.rs`** — `get_settings(book_id?)`, `set_setting(book_id?, key, value)`.
- **`commands/stats.rs`** — `get_reading_stats(today)` returning `{ totalSeconds, daysRead, last7: DaySeconds[] }`. Takes `today` as a parameter (not `Utc::now()`) so it's unit-testable without clock mocks. Uses SQLite `date(?, '-N days')` for the 7-day window.
- **`lib.rs`** — Registered `cmd_get_settings`, `cmd_set_setting`, `cmd_get_reading_stats`.

**Commits:** `7e1f012`, `26ea384`, `87e8f2e`, `c754581`
**New Rust tests:** 10

### Phase U — TS IPC layer

- **`src/ipc/settings.ts`** — `getSettings(bookId?)`, `setSetting(bookId, key, value)`.
- **`src/ipc/stats.ts`** — `getReadingStats(today)`.
- **`src/ipc/types.ts`** — Added `Settings`, `DaySeconds`, `ReadingStats` interfaces.

**Commit:** `478295e`
**New TS tests:** 4

### Phase V — Reader settings UI

- **`useSettings(bookId)`** — TanStack Query hook with `update(field, value)` that invalidates on write.
- **`TypographyControls`** — Range sliders for font size / line height / margin, select for font family, checkboxes for justify and CJK spacing.
- **`ThemeControls`** — Segmented button group (light / sepia / dark) with `aria-pressed`.
- **`ReaderSettingsPanel`** — Container composing both + close button.

**Commits:** `69b140a`, `3ad14a3`
**New TS tests:** 10

### Phase W — Foliate bridge pipe

- **`foliateBridge.applySettings(settings)`** — Posts an `applySettings` message over the iframe bridge.
- **`FoliateView`** — New optional `settings` prop; `useEffect` re-applies on change; `handleReady` applies initial settings. Load-book effect deps left untouched (settings stored in a ref to avoid remount).
- **`public/foliate-host.html`** — New `applySettings` handler sets CSS vars (`--reader-font-family/size/line-height/margin`), `data-theme` attribute, and calls `view.renderer.setStyles(...)` with theme-aware CSS for sepia/dark.

**Commits:** `9e8e978`, `d9bfe03`
**New tests:** 1 (bridge)

### Phase X — ReaderScreen integration + typed noteId

- **`Toolbar`** — Added optional `onToggleSettings` prop + `⚙` button.
- **`ReaderScreen`** — `settingsOpen` state, wires `useSettings`, passes settings into `FoliateView`, renders `ReaderSettingsPanel` as a slide-over.
- **Plan 2 carryover resolved:** `NewHighlight` now carries a typed `noteId: Option<String>` (Rust) / `noteId?: string | null` (TS). `create_highlight` persists it. The `@ts-expect-error` in `handleAddNote` is gone.

**Commits:** `983f0e9`, `9beb283`
**New tests:** 3 (Toolbar settings button, ReaderScreen theme integration, Rust `create_with_note_id_links_to_note`)

### Phase Y — Home stats widget

- **`useReadingStats(today)`** — React Query hook, 60s stale time.
- **`StatsWidget`** — Compact card showing total minutes, days read, and a 7-bar sparkline (scaled to max). Renders gracefully with zero data.
- **`HomeScreen`** — Widget mounted above the recent-books grid.

**Commit:** `605fb61`
**New TS tests:** 3

### Phase Z — Coverage hygiene

- **`vitest.config.ts`** — Excluded `src/main.tsx`, `src/app/**`, `src/features/reader/FoliateView.tsx`, `public/**`, `**/*.d.ts`, `**/*.test.*` from coverage. Added explicit `statements: 70` threshold alongside the existing lines/functions/branches.
- Full gate sweep (cargo + vitest + playwright) green.

**Commit:** `b5c39fc`

---

## Commit trail (chronological)

```
7e1f012 feat(settings): typed per-book settings repo with validation
26ea384 feat(settings): get_settings / set_setting commands
87e8f2e feat(stats): get_reading_stats with totals and 7-day series
c754581 feat(tauri): register settings and stats commands
478295e feat(ipc): settings + reading-stats client
69b140a feat(reader): useSettings hook
3ad14a3 feat(reader): typography and theme control surfaces
9e8e978 feat(bridge): applySettings message
d9bfe03 feat(reader): pipe settings to foliate iframe
983f0e9 feat(reader): integrate settings panel into ReaderScreen
9beb283 feat(highlights): typed noteId on NewHighlight
605fb61 feat(stats): reading stats widget on Home
b5c39fc chore(coverage): exclude bootstrap and iframe glue
```

---

## Notable decisions & deviations

- **Stats command takes `today` as a param** instead of reading the clock. Makes unit tests deterministic without mocking `Utc::now()`.
- **Per-field setting persistence** rather than JSON-blob-per-scope. Partial updates are atomic and validation happens per field.
- **Typography CSS injection via `view.renderer.setStyles`** inside the foliate iframe, gated on a `typeof === "function"` guard so the host HTML survives older/newer foliate-js variants.
- **Settings ref in `FoliateView`** so the book-load `useEffect` doesn't get a new dep and remount the iframe on every settings tick.
- **Integration test for highlights `note_id`** lives in `src-tauri/tests/highlights.rs` (matching existing convention) rather than inline as the plan showed. Behaviorally identical.
- **Added `window.view = view`** in `foliate-host.html` so the `window.view?.renderer?.setStyles` hook in `applySettings` resolves. Additive, doesn't affect existing handlers.

---

## Plan 1 + Plan 2 + Plan 3 end state

- **Stage 1 reader is feature-complete** against the original spec items A (typography), B (book-like feel), C (distraction-free chrome), D (position memory), F (highlights + notes), G (reading stats). Stage 2 (AI) deferred as planned.
- **94 → 125 tests** (58 Rust + 67 TS). Coverage comfortably over thresholds.
- **Next steps (not in scope):** visual rendering of highlight annotations inside foliate, distraction-free auto-hide timers, manual `pnpm tauri dev` smoke on the real desktop build.
