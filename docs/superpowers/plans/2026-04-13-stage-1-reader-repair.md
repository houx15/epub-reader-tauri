# Stage 1 Reader Repair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make imported EPUB books open into a visible Tauri reader and replace the scaffold-like UI with a polished Focused Paper stage-1 layout.

**Architecture:** Treat the EPUB blank screen as an iframe bridge problem first: add explicit Foliate book-load and error events, then surface those states in React. After book rendering has observable state, move visual styling out of inline component styles into `src/styles.css` and apply the Focused Paper layout to Home and Reader.

**Tech Stack:** Tauri 2, Rust, React 19, TypeScript, Vite, Vitest, React Testing Library, Playwright, foliate-js.

---

## File Structure

- Modify: `src/features/reader/foliateBridge.ts` — add typed `bookLoaded` and `readerError` events.
- Modify: `src/features/reader/foliateBridge.test.ts` — prove the new bridge events dispatch correctly.
- Modify: `public/foliate-host.html` — create a real `File` for EPUB/PDF bytes, catch Foliate errors, and post load/error messages.
- Modify: `src/features/reader/FoliateView.tsx` — track iframe book loading and propagate errors to React.
- Create: `src/features/reader/FoliateView.test.tsx` — cover loading/error callback behavior with a bridge mock.
- Modify: `src/features/reader/ReaderScreen.tsx` — render reader loading/error overlays for iframe-level state.
- Modify: `src/features/reader/ReaderScreen.test.tsx` — fix the TypeScript mock build error and add reader iframe error coverage.
- Modify: `src/features/library/HomeScreen.tsx` — replace inline app shell layout with semantic classes.
- Modify: `src/features/library/RecentGrid.tsx` — replace inline grid/empty styles with semantic classes.
- Modify: `src/features/library/BookCard.tsx` — replace inline card styles with semantic classes.
- Modify: `src/features/library/StatsWidget.tsx` — keep behavior, align with the new home layout classes.
- Modify: `src/features/reader/Toolbar.tsx` — keep behavior, add class hooks for Focused Paper styling.
- Modify: `src/features/reader/StatusBar.tsx` — keep behavior, add class hooks for Focused Paper styling.
- Modify: `src/styles.css` — define the stage-1 visual system and component classes.
- Modify: `tests/e2e/resume.spec.ts` — add a route-level smoke for reader shell/error resilience without relying on native file picker automation.

## Phase A — Build Baseline and Bridge Events

### Task 1: Fix the TypeScript build failure in `ReaderScreen.test.tsx`

**Files:**
- Modify: `src/features/reader/ReaderScreen.test.tsx`

- [ ] **Step 1: Reproduce the build failure**

Run:

```bash
pnpm build
```

Expected: FAIL with `src/features/reader/ReaderScreen.test.tsx(67,20): error TS2554: Expected 0 arguments, but got 3.`

- [ ] **Step 2: Update the settings mock with a typed function signature**

Change the `setSettingMock` block near the top of `src/features/reader/ReaderScreen.test.tsx` to:

```tsx
const setSettingMock = vi.fn(
  async (_bookId: string | null, _key: string, _value: string) => undefined,
);

vi.mock("../../ipc/settings", () => ({
  getSettings: vi.fn(async () => ({
    fontFamily: "serif",
    fontSize: 18,
    lineHeight: 1.5,
    margin: 16,
    justify: true,
    cjkSpacing: false,
    theme: "light",
  })),
  setSetting: (bookId: string | null, key: string, value: string) =>
    setSettingMock(bookId, key, value),
}));
```

- [ ] **Step 3: Verify the build failure is gone**

Run:

```bash
pnpm build
```

Expected: PASS through TypeScript compile. If Vite reports a later runtime bundle error, record the new error and continue with the bridge tasks.

- [ ] **Step 4: Commit**

```bash
git add src/features/reader/ReaderScreen.test.tsx
git commit -m "test(reader): fix settings mock typing"
```

### Task 2: Add typed bridge events for Foliate book load and errors

**Files:**
- Modify: `src/features/reader/foliateBridge.ts`
- Modify: `src/features/reader/foliateBridge.test.ts`

- [ ] **Step 1: Write failing bridge tests**

Append these tests inside the existing `describe("FoliateBridge", ...)` block:

```ts
it("calls handler when iframe posts bookLoaded", () => {
  const iframe = { contentWindow: { postMessage: vi.fn() } } as unknown as HTMLIFrameElement;
  const bridge = new FoliateBridge(iframe);
  const onBookLoaded = vi.fn();

  bridge.on("bookLoaded", onBookLoaded);
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { type: "bookLoaded" },
    }),
  );

  expect(onBookLoaded).toHaveBeenCalledWith(expect.objectContaining({ type: "bookLoaded" }));
  bridge.dispose();
});

it("calls handler when iframe posts readerError", () => {
  const iframe = { contentWindow: { postMessage: vi.fn() } } as unknown as HTMLIFrameElement;
  const bridge = new FoliateBridge(iframe);
  const onReaderError = vi.fn();

  bridge.on("readerError", onReaderError);
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { type: "readerError", message: "UnsupportedTypeError: File type not supported" },
    }),
  );

  expect(onReaderError).toHaveBeenCalledWith(
    expect.objectContaining({
      type: "readerError",
      message: "UnsupportedTypeError: File type not supported",
    }),
  );
  bridge.dispose();
});
```

- [ ] **Step 2: Run the new tests to verify they fail**

Run:

```bash
pnpm test -- src/features/reader/foliateBridge.test.ts
```

Expected: FAIL because `bookLoaded` and `readerError` are not part of `EventMap`.

- [ ] **Step 3: Extend `EventMap`**

Update `src/features/reader/foliateBridge.ts`:

```ts
interface ReaderErrorEvent {
  type: "readerError";
  message: string;
}

interface BookLoadedEvent {
  type: "bookLoaded";
}

type EventMap = {
  ready: void;
  bookLoaded: BookLoadedEvent;
  readerError: ReaderErrorEvent;
  locationChanged: LocationChangedEvent;
  selectionChanged: SelectionChangedEvent;
};
```

- [ ] **Step 4: Run the bridge tests**

Run:

```bash
pnpm test -- src/features/reader/foliateBridge.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/reader/foliateBridge.ts src/features/reader/foliateBridge.test.ts
git commit -m "feat(reader): expose foliate load and error events"
```

### Task 3: Make `foliate-host.html` report load and error states

**Files:**
- Modify: `public/foliate-host.html`
- Modify: `src/features/reader/foliateBridge.test.ts`

- [ ] **Step 1: Add a bridge test for filename metadata**

Update the first test in `src/features/reader/foliateBridge.test.ts` so it asserts the format is still sent:

```ts
expect(post).toHaveBeenCalledWith(
  expect.objectContaining({ type: "loadBook", format: "epub" }),
  "*",
);
```

This confirms the host has the information it needs to create `book.epub`.

- [ ] **Step 2: Update the host script**

In `public/foliate-host.html`, replace the current `loadBook` branch with:

```js
        if (msg.type === "loadBook") {
          currentFormat = msg.format;
          try {
            const mimeByFormat = {
              epub: "application/epub+zip",
              pdf: "application/pdf",
              txt: "text/plain",
            };
            const filename = `book.${msg.format}`;
            const mime = mimeByFormat[msg.format] || "application/octet-stream";
            const blob = new Blob([msg.bytes], { type: mime });
            const file =
              typeof File === "function"
                ? new File([blob], filename, { type: mime })
                : Object.assign(blob, { name: filename });

            const markLoaded = () => {
              parent.postMessage({ type: "bookLoaded" }, "*");
            };
            view.addEventListener("load", markLoaded, { once: true });

            await view.open(file);
            parent.postMessage({ type: "ready" }, "*");
          } catch (error) {
            const message =
              error instanceof Error ? `${error.name}: ${error.message}` : String(error);
            parent.postMessage({ type: "readerError", message }, "*");
          }
        } else if (msg.type === "goToLocation" && msg.location) {
```

- [ ] **Step 3: Guard navigation calls**

In the same file, update the next/previous branches:

```js
        } else if (msg.type === "nextPage") {
          view.next?.();
        } else if (msg.type === "prevPage") {
          view.prev?.();
```

- [ ] **Step 4: Run frontend tests**

Run:

```bash
pnpm test -- src/features/reader/foliateBridge.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add public/foliate-host.html src/features/reader/foliateBridge.test.ts
git commit -m "feat(reader): report foliate host load errors"
```

## Phase B — React Reader State

### Task 4: Surface iframe loading and errors in `FoliateView`

**Files:**
- Modify: `src/features/reader/FoliateView.tsx`
- Create: `src/features/reader/FoliateView.test.tsx`

- [ ] **Step 1: Create a failing `FoliateView` test**

Create `src/features/reader/FoliateView.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FoliateView } from "./FoliateView";

describe("FoliateView", () => {
  it("renders the reader iframe with an accessible title", () => {
    render(
      <FoliateView
        bytes={new Uint8Array([1, 2, 3])}
        format="epub"
        initialLocation={null}
        onLocationChanged={vi.fn()}
        onBookLoaded={vi.fn()}
        onReaderError={vi.fn()}
      />,
    );

    expect(screen.getByTitle("reader")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
pnpm test -- src/features/reader/FoliateView.test.tsx
```

Expected: FAIL because `onBookLoaded` and `onReaderError` are not props yet.

- [ ] **Step 3: Add props and bridge handlers**

Update `src/features/reader/FoliateView.tsx`:

```tsx
interface Props {
  bytes: Uint8Array;
  format: Format;
  initialLocation: string | null;
  onLocationChanged: (loc: string, progress: number) => void;
  onBookLoaded?: () => void;
  onReaderError?: (message: string) => void;
  onReady?: () => void;
  onController?: (controller: FoliateController) => void;
  onSelectionChanged?: (sel: { text: string; location: string }) => void;
  settings?: Settings | null;
}
```

Destructure the new props:

```tsx
  onBookLoaded,
  onReaderError,
```

Add handlers inside the bridge effect:

```tsx
    const handleBookLoaded = () => onBookLoaded?.();
    const handleReaderError = ({ message }: { message: string }) =>
      onReaderError?.(message);

    bridge.on("bookLoaded", handleBookLoaded);
    bridge.on("readerError", handleReaderError);
```

- [ ] **Step 4: Run the new test**

Run:

```bash
pnpm test -- src/features/reader/FoliateView.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/reader/FoliateView.tsx src/features/reader/FoliateView.test.tsx
git commit -m "feat(reader): surface foliate iframe state"
```

### Task 5: Show reader loading and iframe error states in `ReaderScreen`

**Files:**
- Modify: `src/features/reader/ReaderScreen.tsx`
- Modify: `src/features/reader/ReaderScreen.test.tsx`

- [ ] **Step 1: Extend the FoliateView test mock**

In `src/features/reader/ReaderScreen.test.tsx`, extend `foliateState`:

```ts
const foliateState: {
  lastOnController: ((c: unknown) => void) | null;
  lastOnSelectionChanged:
    | ((sel: { text: string; location: string }) => void)
    | null;
  lastOnBookLoaded: (() => void) | null;
  lastOnReaderError: ((message: string) => void) | null;
} = {
  lastOnController: null,
  lastOnSelectionChanged: null,
  lastOnBookLoaded: null,
  lastOnReaderError: null,
};
```

Update the mock props:

```tsx
  FoliateView: (props: {
    onController?: (c: unknown) => void;
    onSelectionChanged?: (sel: { text: string; location: string }) => void;
    onBookLoaded?: () => void;
    onReaderError?: (message: string) => void;
  }) => {
    foliateState.lastOnController = props.onController ?? null;
    foliateState.lastOnSelectionChanged = props.onSelectionChanged ?? null;
    foliateState.lastOnBookLoaded = props.onBookLoaded ?? null;
    foliateState.lastOnReaderError = props.onReaderError ?? null;
    return <div data-testid="foliate">foliate stub</div>;
  },
```

Reset the new fields in `beforeEach`.

- [ ] **Step 2: Add a failing reader error test**

Append this test:

```tsx
it("shows iframe reader errors reported by FoliateView", async () => {
  renderAt("/reader/b1");

  await waitFor(() => {
    expect(screen.getByTestId("foliate")).toBeInTheDocument();
  });

  act(() => {
    foliateState.lastOnReaderError?.("UnsupportedTypeError: File type not supported");
  });

  expect(
    screen.getByText(/UnsupportedTypeError: File type not supported/i),
  ).toBeInTheDocument();
});
```

- [ ] **Step 3: Run the focused test**

Run:

```bash
pnpm test -- src/features/reader/ReaderScreen.test.tsx
```

Expected: FAIL because `ReaderScreen` does not pass `onReaderError` or render iframe errors yet.

- [ ] **Step 4: Implement reader iframe state**

In `src/features/reader/ReaderScreen.tsx`, add state:

```tsx
  const [readerLoaded, setReaderLoaded] = useState<boolean>(false);
  const [readerError, setReaderError] = useState<string | null>(null);
```

Reset it when the book changes:

```tsx
  useEffect(() => {
    setReaderLoaded(false);
    setReaderError(null);
  }, [bookId]);
```

Pass callbacks to `FoliateView`:

```tsx
          onBookLoaded={() => setReaderLoaded(true)}
          onReaderError={(message) => setReaderError(message)}
```

Render overlays inside `reader-screen__view` after `FoliateView`:

```tsx
        {!readerLoaded && !readerError ? (
          <div className="reader-screen__overlay" role="status">
            Opening book…
          </div>
        ) : null}
        {readerError ? (
          <div className="reader-screen__overlay reader-screen__overlay--error" role="alert">
            {readerError}
          </div>
        ) : null}
```

- [ ] **Step 5: Run the focused test**

Run:

```bash
pnpm test -- src/features/reader/ReaderScreen.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/reader/ReaderScreen.tsx src/features/reader/ReaderScreen.test.tsx
git commit -m "feat(reader): show iframe loading and errors"
```

## Phase C — Focused Paper Layout

### Task 6: Move Home layout to semantic classes

**Files:**
- Modify: `src/features/library/HomeScreen.tsx`
- Modify: `src/features/library/RecentGrid.tsx`
- Modify: `src/features/library/BookCard.tsx`
- Modify: `src/features/library/StatsWidget.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Update `HomeScreen` markup**

Replace the returned JSX in `HomeScreen` with:

```tsx
  return (
    <div className="home-screen">
      <header className="home-screen__header">
        <div>
          <p className="home-screen__eyebrow">Stage 1 Reader</p>
          <h1>Library</h1>
        </div>
        <button type="button" onClick={handleImport} className="button button--primary">
          Open a book
        </button>
      </header>
      <main className="home-screen__main">
        <StatsWidget today={today} />
        {isLoading ? (
          <div className="home-screen__state">Loading library…</div>
        ) : (
          <RecentGrid books={books} onOpen={(id) => navigate(`/reader/${id}`)} />
        )}
      </main>
    </div>
  );
```

- [ ] **Step 2: Update `RecentGrid` markup**

Use:

```tsx
  if (books.length === 0) {
    return (
      <div className="recent-grid__empty">
        <h2>No books yet</h2>
        <p>Open an EPUB to begin reading.</p>
      </div>
    );
  }

  return (
    <section className="recent-grid" aria-label="Recent books">
      {books.map((b) => (
        <BookCard key={b.id} summary={b} onOpen={onOpen} />
      ))}
    </section>
  );
```

- [ ] **Step 3: Update `BookCard` markup**

Use:

```tsx
    <button
      type="button"
      onClick={() => onOpen(summary.id)}
      className="book-card"
    >
      <div
        className="book-card__cover"
        style={
          summary.coverPath
            ? { backgroundImage: `url(${summary.coverPath})` }
            : undefined
        }
      />
      <div className="book-card__title">{summary.title}</div>
      {summary.author ? (
        <div className="book-card__author">{summary.author}</div>
      ) : null}
      <div className="book-card__progress">{pct}% read</div>
    </button>
```

- [ ] **Step 4: Add Home CSS**

Append to `src/styles.css`:

```css
#root {
  min-height: 100vh;
}

.button {
  border: 0;
  border-radius: 8px;
  font: inherit;
  cursor: pointer;
}

.button--primary {
  background: #315c4b;
  color: #fff;
  padding: 10px 16px;
}

.home-screen {
  min-height: 100vh;
  background: #edf2ee;
  color: #18241f;
}

.home-screen__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 28px 40px;
  border-bottom: 1px solid rgba(24, 36, 31, 0.12);
}

.home-screen__header h1 {
  margin: 0;
  font-size: 32px;
  line-height: 1.1;
}

.home-screen__eyebrow {
  margin: 0 0 6px;
  color: #5c6d63;
  font-size: 13px;
  text-transform: uppercase;
}

.home-screen__main {
  width: min(1120px, calc(100vw - 48px));
  margin: 0 auto;
  padding: 32px 0 56px;
}

.home-screen__state,
.recent-grid__empty {
  padding: 48px;
  text-align: center;
  color: #5c6d63;
}

.recent-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 18px;
  margin-top: 24px;
}

.book-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  padding: 14px;
  border: 1px solid rgba(24, 36, 31, 0.12);
  border-radius: 8px;
  background: #fbfcfb;
  color: inherit;
  text-align: left;
}

.book-card__cover {
  aspect-ratio: 2 / 3;
  border-radius: 6px;
  background: linear-gradient(145deg, #dfe6e0, #b7c4bb);
  background-position: center;
  background-size: cover;
}

.book-card__title {
  font-weight: 700;
  line-height: 1.2;
}

.book-card__author,
.book-card__progress {
  color: #627368;
  font-size: 13px;
}
```

- [ ] **Step 5: Run Home component tests**

Run:

```bash
pnpm test -- src/features/library
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/library/HomeScreen.tsx src/features/library/RecentGrid.tsx src/features/library/BookCard.tsx src/features/library/StatsWidget.tsx src/styles.css
git commit -m "style(library): apply focused paper home layout"
```

### Task 7: Apply Focused Paper reader classes

**Files:**
- Modify: `src/features/reader/ReaderScreen.tsx`
- Modify: `src/features/reader/Toolbar.tsx`
- Modify: `src/features/reader/StatusBar.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Remove inline style from reader viewport**

In `ReaderScreen.tsx`, change:

```tsx
      <main className="reader-screen__view" style={{ position: "relative" }}>
```

to:

```tsx
      <main className="reader-screen__view">
```

- [ ] **Step 2: Add toolbar class hooks**

In `Toolbar.tsx`, wrap the action buttons:

```tsx
      <div className="reader-toolbar__actions">
        {onToggleNotebook ? (
          <button
            type="button"
            onClick={onToggleNotebook}
            aria-label="Notebook"
          >
            Notebook
          </button>
        ) : null}
        {onToggleSettings ? (
          <button
            type="button"
            onClick={onToggleSettings}
            aria-label="Settings"
          >
            Settings
          </button>
        ) : null}
      </div>
```

- [ ] **Step 3: Update reader CSS**

Append to `src/styles.css`:

```css
.reader-screen {
  display: grid;
  grid-template-rows: auto 1fr auto;
  min-height: 100vh;
  background: #dfe6e0;
  color: #17231e;
}

.reader-toolbar,
.reader-statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 56px;
  padding: 10px 24px;
  background: rgba(251, 252, 251, 0.92);
  border-color: rgba(23, 35, 30, 0.12);
}

.reader-toolbar {
  border-bottom: 1px solid rgba(23, 35, 30, 0.12);
}

.reader-statusbar {
  justify-content: center;
  border-top: 1px solid rgba(23, 35, 30, 0.12);
  color: #53645b;
  font-size: 13px;
}

.reader-toolbar button {
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #315c4b;
  padding: 8px 10px;
}

.reader-toolbar button:hover {
  background: rgba(49, 92, 75, 0.1);
}

.reader-toolbar__meta {
  min-width: 0;
  text-align: center;
}

.reader-toolbar__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 700;
}

.reader-toolbar__author {
  color: #637369;
  font-size: 13px;
}

.reader-toolbar__actions {
  display: flex;
  gap: 8px;
}

.reader-screen__view {
  position: relative;
  min-height: 0;
  padding: 22px clamp(18px, 4vw, 56px);
}

.reader-screen__view iframe {
  display: block;
  overflow: hidden;
  border-radius: 8px;
  background: #fffdfa;
  box-shadow: 0 18px 50px rgba(23, 35, 30, 0.18);
}

.reader-screen__overlay {
  position: absolute;
  inset: 22px clamp(18px, 4vw, 56px);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: rgba(255, 253, 250, 0.88);
  color: #53645b;
}

.reader-screen__overlay--error {
  color: #7d2d2d;
  padding: 24px;
  text-align: center;
}
```

- [ ] **Step 4: Run reader component tests**

Run:

```bash
pnpm test -- src/features/reader
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/reader/ReaderScreen.tsx src/features/reader/Toolbar.tsx src/features/reader/StatusBar.tsx src/styles.css
git commit -m "style(reader): apply focused paper reader layout"
```

## Phase D — Verification

### Task 8: Add a reader route smoke and run full gates

**Files:**
- Modify: `tests/e2e/resume.spec.ts`

- [ ] **Step 1: Add reader route smoke**

Append:

```ts
test("reader route shows a stable loading or content state", async ({ page }) => {
  await page.goto("/reader/test-book-id");
  await expect(
    page.getByText(/Loading|Failed to open book|Opening book/i),
  ).toBeVisible();
});
```

This smoke does not prove native file picker import. It prevents the reader route from crashing before the React shell can render. Manual EPUB open remains required below.

- [ ] **Step 2: Run Playwright**

Run:

```bash
pnpm e2e
```

Expected: PASS.

- [ ] **Step 3: Run full frontend gates**

Run:

```bash
pnpm build
pnpm test
```

Expected: both PASS.

- [ ] **Step 4: Run Rust gates**

Run:

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

Expected: PASS.

- [ ] **Step 5: Manual EPUB smoke**

Run:

```bash
pnpm tauri dev
```

In the Tauri window:

1. Click `Open a book`.
2. Choose `tests/fixtures/pride-and-prejudice.epub`.
3. Confirm the reader paints text instead of staying blank.
4. Confirm a Foliate error appears if rendering fails.

- [ ] **Step 6: Commit**

```bash
git add tests/e2e/resume.spec.ts
git commit -m "test(reader): add reader route smoke"
```

### Task 9: Final status review

**Files:**
- Inspect: `git status --short`
- Inspect: `git log --oneline -n 8`

- [ ] **Step 1: Check worktree**

Run:

```bash
git status --short
```

Expected: only pre-existing unrelated changes remain, such as `M package.json` and `.superpowers/`.

- [ ] **Step 2: Confirm commits**

Run:

```bash
git log --oneline -n 8
```

Expected: recent commits include the bridge, reader state, layout, and smoke-test commits from this plan.

- [ ] **Step 3: Report verification**

Report the exact result of:

- `pnpm build`
- `pnpm test`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `pnpm e2e`
- manual `pnpm tauri dev` EPUB smoke
