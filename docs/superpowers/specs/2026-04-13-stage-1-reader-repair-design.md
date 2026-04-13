# Stage 1 Reader Repair Design

**Date:** 2026-04-13
**Status:** Approved
**Scope:** Stage 1 only. No AI features.

## Goal

Repair the Tauri EPUB reader so an imported EPUB opens into a visible, usable reader instead of a blank view, then replace the bare current UI with a polished stage-1 reading surface.

The first pass stays deliberately narrow: reliable book opening, clear failure states, and a focused reader layout. AI, chat, summarization, semantic search, and voice remain out of scope.

## Current Findings

- The old app reference path is `reference/my-epub-reader`.
- `cargo test --manifest-path src-tauri/Cargo.toml` passes.
- `pnpm test -- --runInBand` passes.
- `pnpm build` fails at `src/features/reader/ReaderScreen.test.tsx:67:20`, so the frontend is not build-clean.
- The user can import and navigate to the reader, but EPUB content remains blank/loading forever.
- The existing Playwright smoke only checks that the home screen button renders. It does not verify import, navigation, iframe readiness, or EPUB paint.
- `HomeScreen` and the global CSS are still minimal, with much of the UI using inline styles.

## Chosen Direction

Use the **Focused Paper** layout direction:

- Calm desktop home screen with recent books, stats, and a clear open-book action.
- Full-height reader shell with restrained toolbar and status bar.
- Large paper-like reading surface that frames the Foliate iframe without making the primary experience feel like an embedded preview.
- Notebook and settings stay as overlays/panels, not persistent side rails.

This is lower risk than rebuilding the old physical book scene now, and less busy than a study-desk side-rail layout. It gets stage 1 usable before adding visual effects or AI-era surfaces.

## Technical Design

### EPUB Open Repair

The blank reader should be treated as an iframe integration bug until proven otherwise.

Changes:

- Make `public/foliate-host.html` wrap `view.open(...)` in `try/catch`.
- Post a structured `readerError` message to React when Foliate fails.
- Post a `bookLoaded` message after Foliate has opened and emitted a first useful load/relocate event, not just after `view.open(...)` returns.
- Create the input as a real `File` with a filename like `book.epub` and a format-specific MIME type. Use a `Blob` fallback only for webviews without `File` constructor support.
- Keep `ready` for bridge initialization, but distinguish it from actual book content loaded.
- Preserve support for EPUB and PDF. TXT is imported today, but Foliate does not directly support raw TXT through `view.open`; TXT rendering should be handled explicitly in a separate task if it is still in stage 1.

React behavior:

- `FoliateView` listens for `readerError` and `bookLoaded`.
- `ReaderScreen` shows a clear failure state when the iframe reports an error.
- The reader should not stay blank forever. If loading is still pending, show a lightweight loading overlay tied to the iframe/book state.

### Layout Repair

Replace ad hoc inline styling with a small stage-1 visual system in `src/styles.css` and component class names.

Home:

- Add a polished full-height app shell.
- Give the recent-books shelf clearer hierarchy.
- Keep `StatsWidget` compact and integrated instead of floating as an unrelated card.
- Improve empty/loading states.

Reader:

- Make the reader screen a stable full-height grid: toolbar, reading viewport, status bar.
- Give the viewport a paper-like surface with enough padding and contrast for long reading.
- Ensure the iframe fills the available viewport and has stable dimensions on first render.
- Keep toolbar, settings, notebook, and selection popover accessible and visually consistent.

### Tests and Verification

Build repair:

- Fix the `ReaderScreen.test.tsx` TypeScript mock error that currently breaks `pnpm build`.

Unit tests:

- Add/update bridge tests for `readerError` and `bookLoaded`.
- Add/update `FoliateView` tests for error propagation and loading state. If jsdom cannot execute the iframe path, cover that boundary through `FoliateBridge` tests and keep the component test at the callback/state level.
- Keep component tests focused on behavior, not brittle visual CSS.

Runtime smoke:

- Add a Playwright/dev smoke that exercises the reader route with a controlled fixture or bridge stub if a native file picker cannot be automated reliably.
- Manually run the app and open `tests/fixtures/pride-and-prejudice.epub` to confirm the reader paints.

Verification commands:

- `pnpm build`
- `pnpm test`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- A Tauri/dev smoke for opening an EPUB fixture, with any manual limitation documented.

## Non-Goals

- No AI features.
- No chat, semantic search, voice, or embeddings.
- No full library management beyond recent books.
- No broad rewrite of the Foliate vendored source.
- No physical page-turn animation in this repair pass.

## Success Criteria

1. `pnpm build` passes.
2. Existing Rust and TS tests continue to pass.
3. Opening an EPUB no longer leaves the user with a blank reader forever.
4. Foliate iframe failures appear as actionable reader errors.
5. Home and Reader no longer look like a scaffolded app.
6. Stage 1 scope remains AI-free.
