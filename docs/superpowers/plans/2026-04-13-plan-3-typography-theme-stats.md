# Plan 3 — Typography, Theme & Reading Stats Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Give the reader a beautiful, controllable reading surface (typography + theme) and surface reading stats, while cleaning up Plan 2 carryovers.

**Architecture:** Persist per-book (with global fallback) settings in the existing `settings` table, keyed by `book_id` (nullable = global default) and string key. Expose typed Rust commands `get_settings / set_setting / get_reading_stats`. Frontend reads settings through a TanStack-Query-backed hook, pipes typography/theme into the foliate iframe via the existing bridge, and renders a stats widget in the Home screen.

**Tech Stack:** Rust + rusqlite, React 19 + TypeScript, TanStack Query v5, foliate-js (CSS injection via postMessage), existing Vitest/Playwright harness.

---

## Scope

Ships in this plan:
1. **Settings domain** (Rust): typed settings (typography, theme), get/set commands, per-book + global fallback.
2. **Reading stats** (Rust): aggregate `reading_sessions` into totals + last-7-day series.
3. **IPC layer** (TS): `settings.ts`, `stats.ts`, hooks.
4. **Typography controls UI**: font family, size, line-height, margins, justification, CJK punctuation spacing.
5. **Theme controls UI**: light / sepia / dark.
6. **Foliate bridge extensions**: apply typography + theme CSS to the iframe reader.
7. **Stats widget**: compact card on Home screen.
8. **Plan 2 carryover cleanup**: typed `noteId` on `NewHighlight`; coverage exclusions for bootstrap/view glue.

Explicitly **out of scope**: visual rendering of highlight annotations inside foliate (deferred), distraction-free auto-hide timers (current manual toolbar is adequate), cloud sync, AI.

---

## File Structure

**Rust (new):**
- `src-tauri/src/commands/settings.rs` — get_settings/set_setting
- `src-tauri/src/commands/stats.rs` — get_reading_stats
- `src-tauri/src/db/settings.rs` — typed Settings struct + repo helpers

**Rust (modify):**
- `src-tauri/src/db/models.rs` — add `NewHighlight.note_id: Option<String>` wiring, `ReadingStats`, `Settings`, `SettingPatch`
- `src-tauri/src/commands/mod.rs` — re-exports
- `src-tauri/src/commands/highlights.rs` — honor `note_id` on create
- `src-tauri/src/lib.rs` — register 3 new commands
- `src-tauri/src/commands/reading.rs` — reuse log_reading_time (already exists)

**TS (new):**
- `src/ipc/settings.ts`
- `src/ipc/stats.ts`
- `src/features/reader/useSettings.ts` + test
- `src/features/reader/TypographyControls.tsx` + test
- `src/features/reader/ThemeControls.tsx` + test
- `src/features/reader/ReaderSettingsPanel.tsx` + test (container)
- `src/features/library/useReadingStats.ts` + test
- `src/features/library/StatsWidget.tsx` + test

**TS (modify):**
- `src/ipc/types.ts` — Settings, ReadingStats, extended NewHighlight
- `src/features/reader/foliateBridge.ts` — `applySettings(settings)` method
- `src/features/reader/FoliateView.tsx` — apply settings on ready + on change
- `src/features/reader/ReaderScreen.tsx` — settings panel toggle, pass settings, remove `@ts-expect-error` on noteId
- `src/features/reader/Toolbar.tsx` — settings button
- `src/features/library/HomeScreen.tsx` — mount StatsWidget
- `public/foliate-host.html` — handle `applySettings` message → inject CSS vars + theme class
- `vitest.config.ts` — coverage exclusions for `src/app/**`, `src/main.tsx`, `FoliateView.tsx`, `foliate-host.html`

---

## Data Model

```rust
// db/settings.rs
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub font_family: String,      // "serif" | "sans" | "system" | custom
    pub font_size: u16,           // px, 12..32
    pub line_height: f32,         // 1.2..2.2
    pub margin: u16,              // px, 16..120
    pub justify: bool,
    pub cjk_spacing: bool,        // injects letter-spacing between CJK/ASCII
    pub theme: String,            // "light" | "sepia" | "dark"
}

impl Settings {
    pub fn default_global() -> Self {
        Self {
            font_family: "serif".into(),
            font_size: 18,
            line_height: 1.6,
            margin: 48,
            justify: true,
            cjk_spacing: true,
            theme: "light".into(),
        }
    }
}
```

`ReadingStats`:
```rust
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReadingStats {
    pub total_seconds: i64,
    pub days_read: i64,
    pub last7: Vec<DaySeconds>,   // oldest → newest, length 7
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DaySeconds {
    pub day: String,   // YYYY-MM-DD
    pub seconds: i64,
}
```

Storage strategy: each `Settings` field persisted as one row in `settings` keyed by the struct's field name. `book_id = NULL` = global default; `book_id = <id>` = per-book override. Reads merge global ← per-book.

---

# Phase T — Settings (Rust)

### Task T1: Settings repo get/set

**Files:**
- Create: `src-tauri/src/db/settings.rs`
- Modify: `src-tauri/src/db/mod.rs` (add `pub mod settings;`)
- Test: `src-tauri/src/db/settings.rs` (`#[cfg(test)] mod tests`)

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/src/db/settings.rs  (tests module at bottom)
#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn db() -> Db {
        let mut d = Db::open_in_memory().unwrap();
        d.run_migrations().unwrap();
        d
    }

    #[test]
    fn default_when_empty() {
        let d = db();
        let s = load(&d, None).unwrap();
        assert_eq!(s, Settings::default_global());
    }

    #[test]
    fn set_and_get_global() {
        let d = db();
        save_field(&d, None, "theme", "dark").unwrap();
        save_field(&d, None, "fontSize", "22").unwrap();
        let s = load(&d, None).unwrap();
        assert_eq!(s.theme, "dark");
        assert_eq!(s.font_size, 22);
    }

    #[test]
    fn per_book_overrides_global() {
        let d = db();
        // Seed a book so FK is happy
        d.conn().execute(
            "INSERT INTO books (id,title,author,format,file_path,file_hash,added_at) VALUES ('b1','T','A','epub','/x','h',0)",
            [],
        ).unwrap();
        save_field(&d, None, "theme", "dark").unwrap();
        save_field(&d, Some("b1"), "theme", "sepia").unwrap();
        let g = load(&d, None).unwrap();
        let b = load(&d, Some("b1")).unwrap();
        assert_eq!(g.theme, "dark");
        assert_eq!(b.theme, "sepia");
        assert_eq!(b.font_family, Settings::default_global().font_family);
    }

    #[test]
    fn invalid_field_rejected() {
        let d = db();
        let err = save_field(&d, None, "nope", "x").unwrap_err();
        assert!(matches!(err, crate::error::AppError::Invalid(_)));
    }

    #[test]
    fn invalid_value_rejected() {
        let d = db();
        assert!(save_field(&d, None, "fontSize", "99999").is_err());
        assert!(save_field(&d, None, "theme", "neon").is_err());
    }
}
```

- [ ] **Step 2: Add settings table FK to books**

Check: `settings.book_id` in `0001_initial.sql` must reference `books(id) ON DELETE CASCADE`. If not, skip — the test seeds manually. (Current schema has no FK on settings; leave as-is for now.)

- [ ] **Step 3: Run tests — expect FAIL (no module)**

Run: `cargo test --manifest-path src-tauri/Cargo.toml db::settings`
Expected: compile error.

- [ ] **Step 4: Implement settings repo**

```rust
// src-tauri/src/db/settings.rs
use serde::{Deserialize, Serialize};
use crate::db::Db;
use crate::error::AppError;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub font_family: String,
    pub font_size: u16,
    pub line_height: f32,
    pub margin: u16,
    pub justify: bool,
    pub cjk_spacing: bool,
    pub theme: String,
}

impl Settings {
    pub fn default_global() -> Self {
        Self {
            font_family: "serif".into(),
            font_size: 18,
            line_height: 1.6,
            margin: 48,
            justify: true,
            cjk_spacing: true,
            theme: "light".into(),
        }
    }
}

const VALID_THEMES: &[&str] = &["light", "sepia", "dark"];
const VALID_FONTS: &[&str] = &["serif", "sans", "system"];

pub fn load(db: &Db, book_id: Option<&str>) -> Result<Settings, AppError> {
    let mut s = Settings::default_global();
    // global first
    apply_rows(db, None, &mut s)?;
    if book_id.is_some() {
        apply_rows(db, book_id, &mut s)?;
    }
    Ok(s)
}

fn apply_rows(db: &Db, book_id: Option<&str>, s: &mut Settings) -> Result<(), AppError> {
    let conn = db.conn();
    let mut stmt = conn.prepare(
        "SELECT key, value FROM settings WHERE (book_id IS ?1 OR book_id = ?1)",
    )?;
    let rows = stmt.query_map([book_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    for row in rows {
        let (k, v) = row?;
        assign(s, &k, &v).ok();
    }
    Ok(())
}

pub fn save_field(db: &Db, book_id: Option<&str>, key: &str, value: &str) -> Result<(), AppError> {
    // validate by attempting to assign onto a scratch copy
    let mut scratch = Settings::default_global();
    assign(&mut scratch, key, value)?;
    db.conn().execute(
        "INSERT INTO settings (book_id, key, value) VALUES (?1,?2,?3)
         ON CONFLICT(book_id, key) DO UPDATE SET value = excluded.value",
        rusqlite::params![book_id, key, value],
    )?;
    Ok(())
}

fn assign(s: &mut Settings, key: &str, value: &str) -> Result<(), AppError> {
    match key {
        "fontFamily" => {
            if !VALID_FONTS.contains(&value) {
                return Err(AppError::Invalid(format!("fontFamily: {value}")));
            }
            s.font_family = value.into();
        }
        "fontSize" => {
            let n: u16 = value.parse().map_err(|_| AppError::Invalid("fontSize".into()))?;
            if !(12..=32).contains(&n) {
                return Err(AppError::Invalid("fontSize range".into()));
            }
            s.font_size = n;
        }
        "lineHeight" => {
            let n: f32 = value.parse().map_err(|_| AppError::Invalid("lineHeight".into()))?;
            if !(1.2..=2.2).contains(&n) {
                return Err(AppError::Invalid("lineHeight range".into()));
            }
            s.line_height = n;
        }
        "margin" => {
            let n: u16 = value.parse().map_err(|_| AppError::Invalid("margin".into()))?;
            if !(16..=120).contains(&n) {
                return Err(AppError::Invalid("margin range".into()));
            }
            s.margin = n;
        }
        "justify" => s.justify = matches!(value, "true" | "1"),
        "cjkSpacing" => s.cjk_spacing = matches!(value, "true" | "1"),
        "theme" => {
            if !VALID_THEMES.contains(&value) {
                return Err(AppError::Invalid(format!("theme: {value}")));
            }
            s.theme = value.into();
        }
        other => return Err(AppError::Invalid(format!("unknown key: {other}"))),
    }
    Ok(())
}
```

- [ ] **Step 5: Wire module**

```rust
// src-tauri/src/db/mod.rs — add near other `pub mod` lines
pub mod settings;
```

- [ ] **Step 6: Run tests — expect PASS**

Run: `cargo test --manifest-path src-tauri/Cargo.toml db::settings`
Expected: 5 pass.

- [ ] **Step 7: Commit**

```bash
git add src-tauri/src/db/settings.rs src-tauri/src/db/mod.rs
git commit -m "feat(settings): typed per-book settings repo with validation"
```

---

### Task T2: Settings commands

**Files:**
- Create: `src-tauri/src/commands/settings.rs`
- Modify: `src-tauri/src/commands/mod.rs`

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/src/commands/settings.rs (tests)
#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn db() -> Db {
        let mut d = Db::open_in_memory().unwrap();
        d.run_migrations().unwrap();
        d
    }

    #[test]
    fn get_returns_defaults() {
        let d = db();
        let s = get_settings(&d, None).unwrap();
        assert_eq!(s.theme, "light");
    }

    #[test]
    fn set_then_get_roundtrip() {
        let d = db();
        set_setting(&d, None, "theme", "dark").unwrap();
        set_setting(&d, None, "fontSize", "20").unwrap();
        let s = get_settings(&d, None).unwrap();
        assert_eq!(s.theme, "dark");
        assert_eq!(s.font_size, 20);
    }

    #[test]
    fn invalid_key_errors() {
        let d = db();
        assert!(set_setting(&d, None, "bogus", "x").is_err());
    }
}
```

- [ ] **Step 2: Run — expect FAIL**

Run: `cargo test --manifest-path src-tauri/Cargo.toml commands::settings`

- [ ] **Step 3: Implement commands**

```rust
// src-tauri/src/commands/settings.rs
use crate::db::{settings::{load, save_field, Settings}, Db};
use crate::error::AppError;

pub fn get_settings(db: &Db, book_id: Option<&str>) -> Result<Settings, AppError> {
    load(db, book_id)
}

pub fn set_setting(db: &Db, book_id: Option<&str>, key: &str, value: &str) -> Result<(), AppError> {
    save_field(db, book_id, key, value)
}
```

```rust
// src-tauri/src/commands/mod.rs — add
pub mod settings;
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/commands/settings.rs src-tauri/src/commands/mod.rs
git commit -m "feat(settings): get_settings / set_setting commands"
```

---

### Task T3: Reading stats command

**Files:**
- Create: `src-tauri/src/commands/stats.rs`
- Modify: `src-tauri/src/commands/mod.rs`, `src-tauri/src/db/models.rs`

- [ ] **Step 1: Write failing tests**

```rust
// src-tauri/src/commands/stats.rs (tests)
#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn db() -> Db {
        let mut d = Db::open_in_memory().unwrap();
        d.run_migrations().unwrap();
        d.conn().execute(
            "INSERT INTO books (id,title,author,format,file_path,file_hash,added_at) VALUES ('b','T','A','epub','/x','h',0)",
            [],
        ).unwrap();
        d
    }

    fn seed(d: &Db, day: &str, secs: i64) {
        d.conn().execute(
            "INSERT INTO reading_sessions (book_id, day, seconds_read) VALUES ('b', ?1, ?2)",
            rusqlite::params![day, secs],
        ).unwrap();
    }

    #[test]
    fn empty_stats() {
        let d = db();
        let s = get_reading_stats(&d, "2026-04-13").unwrap();
        assert_eq!(s.total_seconds, 0);
        assert_eq!(s.days_read, 0);
        assert_eq!(s.last7.len(), 7);
        assert!(s.last7.iter().all(|d| d.seconds == 0));
        assert_eq!(s.last7.first().unwrap().day, "2026-04-07");
        assert_eq!(s.last7.last().unwrap().day, "2026-04-13");
    }

    #[test]
    fn totals_and_series() {
        let d = db();
        seed(&d, "2026-04-10", 300);
        seed(&d, "2026-04-13", 600);
        seed(&d, "2026-03-01", 900); // outside window, still in total
        let s = get_reading_stats(&d, "2026-04-13").unwrap();
        assert_eq!(s.total_seconds, 1800);
        assert_eq!(s.days_read, 3);
        let series: Vec<i64> = s.last7.iter().map(|d| d.seconds).collect();
        assert_eq!(series, vec![0, 0, 0, 300, 0, 0, 600]);
    }
}
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Add model**

```rust
// src-tauri/src/db/models.rs — append
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DaySeconds {
    pub day: String,
    pub seconds: i64,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReadingStats {
    pub total_seconds: i64,
    pub days_read: i64,
    pub last7: Vec<DaySeconds>,
}
```

- [ ] **Step 4: Implement stats**

```rust
// src-tauri/src/commands/stats.rs
use crate::db::{models::{DaySeconds, ReadingStats}, Db};
use crate::error::AppError;

pub fn get_reading_stats(db: &Db, today: &str) -> Result<ReadingStats, AppError> {
    let conn = db.conn();

    let (total, days): (i64, i64) = conn.query_row(
        "SELECT COALESCE(SUM(seconds_read),0), COUNT(DISTINCT day) FROM reading_sessions",
        [],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;

    // Build last 7 days (oldest → newest) using SQLite date math
    let mut last7: Vec<DaySeconds> = Vec::with_capacity(7);
    for i in (0..7).rev() {
        let offset = format!("-{i} days");
        let day: String = conn.query_row(
            "SELECT date(?1, ?2)",
            rusqlite::params![today, offset],
            |r| r.get(0),
        )?;
        let seconds: i64 = conn.query_row(
            "SELECT COALESCE(SUM(seconds_read),0) FROM reading_sessions WHERE day = ?1",
            [&day],
            |r| r.get(0),
        )?;
        last7.push(DaySeconds { day, seconds });
    }

    Ok(ReadingStats { total_seconds: total, days_read: days, last7 })
}
```

```rust
// src-tauri/src/commands/mod.rs — add
pub mod stats;
```

- [ ] **Step 5: Run — expect PASS**

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/commands/stats.rs src-tauri/src/commands/mod.rs src-tauri/src/db/models.rs
git commit -m "feat(stats): get_reading_stats with totals and 7-day series"
```

---

### Task T4: Wire Tauri handlers

**Files:**
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Add three `#[tauri::command]` handlers**

```rust
#[tauri::command]
fn cmd_get_settings(state: State<'_, AppState>, book_id: Option<String>) -> Result<crate::db::settings::Settings, AppError> {
    let db = lock_db(&state)?;
    crate::commands::settings::get_settings(&db, book_id.as_deref())
}

#[tauri::command]
fn cmd_set_setting(state: State<'_, AppState>, book_id: Option<String>, key: String, value: String) -> Result<(), AppError> {
    let db = lock_db(&state)?;
    crate::commands::settings::set_setting(&db, book_id.as_deref(), &key, &value)
}

#[tauri::command]
fn cmd_get_reading_stats(state: State<'_, AppState>, today: String) -> Result<crate::db::models::ReadingStats, AppError> {
    let db = lock_db(&state)?;
    crate::commands::stats::get_reading_stats(&db, &today)
}
```

- [ ] **Step 2: Register in `generate_handler!`**

Add `cmd_get_settings, cmd_set_setting, cmd_get_reading_stats,` to the list.

- [ ] **Step 3: `cargo check` — expect clean**

Run: `cargo check --manifest-path src-tauri/Cargo.toml`

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/lib.rs
git commit -m "feat(tauri): register settings and stats commands"
```

---

# Phase U — IPC Layer (TS)

### Task U1: Settings + stats IPC + types

**Files:**
- Create: `src/ipc/settings.ts`, `src/ipc/stats.ts`
- Modify: `src/ipc/types.ts`
- Test: `src/ipc/settings.test.ts`, `src/ipc/stats.test.ts`

- [ ] **Step 1: Add types**

```ts
// src/ipc/types.ts — append
export interface Settings {
  fontFamily: "serif" | "sans" | "system";
  fontSize: number;
  lineHeight: number;
  margin: number;
  justify: boolean;
  cjkSpacing: boolean;
  theme: "light" | "sepia" | "dark";
}

export interface DaySeconds { day: string; seconds: number }
export interface ReadingStats {
  totalSeconds: number;
  daysRead: number;
  last7: DaySeconds[];
}
```

- [ ] **Step 2: Write failing tests**

```ts
// src/ipc/settings.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getSettings, setSetting } from "./settings";
import { invoke } from "./invoke";

vi.mock("./invoke", () => ({ invoke: vi.fn() }));

describe("settings ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("getSettings forwards book_id", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({ theme: "dark" });
    await getSettings("b1");
    expect(invoke).toHaveBeenCalledWith("cmd_get_settings", { bookId: "b1" });
  });

  it("getSettings omits book_id when undefined", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({});
    await getSettings();
    expect(invoke).toHaveBeenCalledWith("cmd_get_settings", { bookId: null });
  });

  it("setSetting forwards key/value", async () => {
    vi.mocked(invoke).mockResolvedValueOnce(undefined);
    await setSetting(null, "theme", "dark");
    expect(invoke).toHaveBeenCalledWith("cmd_set_setting", { bookId: null, key: "theme", value: "dark" });
  });
});
```

```ts
// src/ipc/stats.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { getReadingStats } from "./stats";
import { invoke } from "./invoke";

vi.mock("./invoke", () => ({ invoke: vi.fn() }));

describe("stats ipc", () => {
  beforeEach(() => vi.mocked(invoke).mockReset());

  it("passes today", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({ totalSeconds: 0, daysRead: 0, last7: [] });
    await getReadingStats("2026-04-13");
    expect(invoke).toHaveBeenCalledWith("cmd_get_reading_stats", { today: "2026-04-13" });
  });
});
```

- [ ] **Step 3: Run — expect FAIL**

Run: `pnpm test src/ipc/settings.test src/ipc/stats.test`

- [ ] **Step 4: Implement**

```ts
// src/ipc/settings.ts
import { invoke } from "./invoke";
import type { Settings } from "./types";

export async function getSettings(bookId?: string | null): Promise<Settings> {
  return invoke<Settings>("cmd_get_settings", { bookId: bookId ?? null });
}

export async function setSetting(
  bookId: string | null,
  key: keyof Settings | string,
  value: string,
): Promise<void> {
  await invoke("cmd_set_setting", { bookId, key, value });
}
```

```ts
// src/ipc/stats.ts
import { invoke } from "./invoke";
import type { ReadingStats } from "./types";

export async function getReadingStats(today: string): Promise<ReadingStats> {
  return invoke<ReadingStats>("cmd_get_reading_stats", { today });
}
```

- [ ] **Step 5: Run — expect PASS**

- [ ] **Step 6: Commit**

```bash
git add src/ipc/settings.ts src/ipc/stats.ts src/ipc/settings.test.ts src/ipc/stats.test.ts src/ipc/types.ts
git commit -m "feat(ipc): settings + reading-stats client"
```

---

# Phase V — Reader Settings UI

### Task V1: useSettings hook

**Files:**
- Create: `src/features/reader/useSettings.ts`
- Test: `src/features/reader/useSettings.test.tsx`

- [ ] **Step 1: Write failing test**

```tsx
// src/features/reader/useSettings.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useSettings } from "./useSettings";
import * as ipc from "../../ipc/settings";

vi.mock("../../ipc/settings");

const defaults = {
  fontFamily: "serif", fontSize: 18, lineHeight: 1.6, margin: 48,
  justify: true, cjkSpacing: true, theme: "light",
} as const;

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("useSettings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads settings for book", async () => {
    vi.mocked(ipc.getSettings).mockResolvedValue({ ...defaults, theme: "dark" });
    const { result } = renderHook(() => useSettings("b1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.settings?.theme).toBe("dark"));
    expect(ipc.getSettings).toHaveBeenCalledWith("b1");
  });

  it("update() calls setSetting and refetches", async () => {
    vi.mocked(ipc.getSettings).mockResolvedValue(defaults);
    vi.mocked(ipc.setSetting).mockResolvedValue(undefined);
    const { result } = renderHook(() => useSettings("b1"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.settings).toBeDefined());
    await act(async () => { await result.current.update("theme", "dark"); });
    expect(ipc.setSetting).toHaveBeenCalledWith("b1", "theme", "dark");
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement**

```ts
// src/features/reader/useSettings.ts
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getSettings, setSetting } from "../../ipc/settings";
import type { Settings } from "../../ipc/types";

export function useSettings(bookId: string | null) {
  const qc = useQueryClient();
  const key = ["settings", bookId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => getSettings(bookId),
    staleTime: Infinity,
  });

  const update = useCallback(
    async (field: keyof Settings, value: string) => {
      await setSetting(bookId, field, value);
      await qc.invalidateQueries({ queryKey: key });
    },
    [bookId, qc],
  );

  return { settings: data, update };
}
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git add src/features/reader/useSettings.ts src/features/reader/useSettings.test.tsx
git commit -m "feat(reader): useSettings hook"
```

---

### Task V2: TypographyControls + ThemeControls + panel

**Files:**
- Create: `src/features/reader/TypographyControls.tsx`, `TypographyControls.test.tsx`
- Create: `src/features/reader/ThemeControls.tsx`, `ThemeControls.test.tsx`
- Create: `src/features/reader/ReaderSettingsPanel.tsx`, `ReaderSettingsPanel.test.tsx`

- [ ] **Step 1: Write failing TypographyControls test**

```tsx
// src/features/reader/TypographyControls.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TypographyControls } from "./TypographyControls";

const defaults = {
  fontFamily: "serif" as const, fontSize: 18, lineHeight: 1.6, margin: 48,
  justify: true, cjkSpacing: true, theme: "light" as const,
};

describe("TypographyControls", () => {
  it("calls onChange with fontSize", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/font size/i), { target: { value: "22" } });
    expect(onChange).toHaveBeenCalledWith("fontSize", "22");
  });

  it("calls onChange with fontFamily", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/font family/i), { target: { value: "sans" } });
    expect(onChange).toHaveBeenCalledWith("fontFamily", "sans");
  });

  it("calls onChange with lineHeight, margin, justify, cjkSpacing", () => {
    const onChange = vi.fn();
    render(<TypographyControls settings={defaults} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/line height/i), { target: { value: "1.8" } });
    fireEvent.change(screen.getByLabelText(/margin/i), { target: { value: "60" } });
    fireEvent.click(screen.getByLabelText(/justify/i));
    fireEvent.click(screen.getByLabelText(/cjk spacing/i));
    expect(onChange).toHaveBeenCalledWith("lineHeight", "1.8");
    expect(onChange).toHaveBeenCalledWith("margin", "60");
    expect(onChange).toHaveBeenCalledWith("justify", "false");
    expect(onChange).toHaveBeenCalledWith("cjkSpacing", "false");
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement TypographyControls**

```tsx
// src/features/reader/TypographyControls.tsx
import type { Settings } from "../../ipc/types";

interface Props {
  settings: Settings;
  onChange: (field: keyof Settings, value: string) => void;
}

export function TypographyControls({ settings, onChange }: Props) {
  return (
    <div className="typography-controls">
      <label>
        Font family
        <select
          value={settings.fontFamily}
          onChange={(e) => onChange("fontFamily", e.target.value)}
        >
          <option value="serif">Serif</option>
          <option value="sans">Sans</option>
          <option value="system">System</option>
        </select>
      </label>
      <label>
        Font size
        <input
          type="range"
          min={12}
          max={32}
          step={1}
          value={settings.fontSize}
          onChange={(e) => onChange("fontSize", e.target.value)}
        />
      </label>
      <label>
        Line height
        <input
          type="range"
          min={1.2}
          max={2.2}
          step={0.1}
          value={settings.lineHeight}
          onChange={(e) => onChange("lineHeight", e.target.value)}
        />
      </label>
      <label>
        Margin
        <input
          type="range"
          min={16}
          max={120}
          step={4}
          value={settings.margin}
          onChange={(e) => onChange("margin", e.target.value)}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.justify}
          onChange={(e) => onChange("justify", e.target.checked ? "true" : "false")}
        />
        Justify
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.cjkSpacing}
          onChange={(e) => onChange("cjkSpacing", e.target.checked ? "true" : "false")}
        />
        CJK spacing
      </label>
    </div>
  );
}
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Write failing ThemeControls test**

```tsx
// src/features/reader/ThemeControls.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ThemeControls } from "./ThemeControls";

describe("ThemeControls", () => {
  it("renders three options and calls onChange", () => {
    const onChange = vi.fn();
    render(<ThemeControls theme="light" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /sepia/i }));
    expect(onChange).toHaveBeenCalledWith("sepia");
  });

  it("marks current theme as active", () => {
    render(<ThemeControls theme="dark" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /dark/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /light/i })).toHaveAttribute("aria-pressed", "false");
  });
});
```

- [ ] **Step 6: Run — expect FAIL**

- [ ] **Step 7: Implement ThemeControls**

```tsx
// src/features/reader/ThemeControls.tsx
interface Props {
  theme: "light" | "sepia" | "dark";
  onChange: (theme: "light" | "sepia" | "dark") => void;
}

const OPTIONS: Array<Props["theme"]> = ["light", "sepia", "dark"];

export function ThemeControls({ theme, onChange }: Props) {
  return (
    <div className="theme-controls" role="group" aria-label="Theme">
      {OPTIONS.map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={theme === t}
          onClick={() => onChange(t)}
        >
          {t[0].toUpperCase() + t.slice(1)}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 8: Run — expect PASS**

- [ ] **Step 9: Write failing panel test**

```tsx
// src/features/reader/ReaderSettingsPanel.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";

const defaults = {
  fontFamily: "serif" as const, fontSize: 18, lineHeight: 1.6, margin: 48,
  justify: true, cjkSpacing: true, theme: "light" as const,
};

describe("ReaderSettingsPanel", () => {
  it("renders typography and theme controls", () => {
    render(<ReaderSettingsPanel settings={defaults} onChange={() => {}} onClose={() => {}} />);
    expect(screen.getByLabelText(/font size/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sepia/i })).toBeInTheDocument();
  });

  it("theme button forwards as string", () => {
    const onChange = vi.fn();
    render(<ReaderSettingsPanel settings={defaults} onChange={onChange} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /dark/i }));
    expect(onChange).toHaveBeenCalledWith("theme", "dark");
  });

  it("close button fires onClose", () => {
    const onClose = vi.fn();
    render(<ReaderSettingsPanel settings={defaults} onChange={() => {}} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
```

- [ ] **Step 10: Run — expect FAIL**

- [ ] **Step 11: Implement panel**

```tsx
// src/features/reader/ReaderSettingsPanel.tsx
import type { Settings } from "../../ipc/types";
import { TypographyControls } from "./TypographyControls";
import { ThemeControls } from "./ThemeControls";

interface Props {
  settings: Settings;
  onChange: (field: keyof Settings, value: string) => void;
  onClose: () => void;
}

export function ReaderSettingsPanel({ settings, onChange, onClose }: Props) {
  return (
    <aside className="reader-settings-panel">
      <header>
        <h3>Reading settings</h3>
        <button type="button" onClick={onClose} aria-label="Close">×</button>
      </header>
      <TypographyControls settings={settings} onChange={onChange} />
      <ThemeControls
        theme={settings.theme}
        onChange={(t) => onChange("theme", t)}
      />
    </aside>
  );
}
```

- [ ] **Step 12: Run — expect PASS**

- [ ] **Step 13: Commit**

```bash
git add src/features/reader/TypographyControls.tsx src/features/reader/TypographyControls.test.tsx src/features/reader/ThemeControls.tsx src/features/reader/ThemeControls.test.tsx src/features/reader/ReaderSettingsPanel.tsx src/features/reader/ReaderSettingsPanel.test.tsx
git commit -m "feat(reader): typography and theme control surfaces"
```

---

# Phase W — Foliate Bridge: apply settings

### Task W1: Bridge applySettings method

**Files:**
- Modify: `src/features/reader/foliateBridge.ts`
- Test: `src/features/reader/foliateBridge.test.ts`

- [ ] **Step 1: Write failing test**

Append to `foliateBridge.test.ts`:

```ts
it("applySettings posts applySettings message", () => {
  const iframe = document.createElement("iframe");
  const post = vi.fn();
  Object.defineProperty(iframe, "contentWindow", { value: { postMessage: post }, writable: true });
  const bridge = new FoliateBridge(iframe);
  bridge.applySettings({
    fontFamily: "serif", fontSize: 18, lineHeight: 1.6, margin: 48,
    justify: true, cjkSpacing: true, theme: "dark",
  });
  expect(post).toHaveBeenCalledWith(
    expect.objectContaining({ type: "applySettings", payload: expect.objectContaining({ theme: "dark" }) }),
    "*",
  );
});
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Add method to FoliateBridge**

```ts
// foliateBridge.ts — add import and method
import type { Settings } from "../../ipc/types";

// inside class FoliateBridge:
applySettings(settings: Settings): void {
  this.post({ type: "applySettings", payload: settings });
}
```

(If `post` is private, use the existing pattern already in the file.)

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git add src/features/reader/foliateBridge.ts src/features/reader/foliateBridge.test.ts
git commit -m "feat(bridge): applySettings message"
```

---

### Task W2: FoliateView wires settings

**Files:**
- Modify: `src/features/reader/FoliateView.tsx`
- Modify: `public/foliate-host.html`

- [ ] **Step 1: Add `settings` prop + effect**

```tsx
// FoliateView.tsx — add prop
interface Props {
  bytes: Uint8Array;
  format: Format;
  initialLocation: string | null;
  onLocationChanged: (loc: string, progress: number) => void;
  onReady?: () => void;
  onController?: (controller: FoliateController) => void;
  onSelectionChanged?: (sel: { text: string; location: string }) => void;
  settings?: Settings | null;
}
```

Store `settings` in a ref; inside `handleReady`, call `bridge.applySettings(settingsRef.current)` if set. Add a second `useEffect` that calls `bridgeRef.current?.applySettings(settings)` whenever `settings` changes.

```tsx
import type { Settings } from "../../ipc/types";

// inside FoliateView
const settingsRef = useRef<Settings | null>(settings ?? null);
useEffect(() => {
  settingsRef.current = settings ?? null;
  if (settings) bridgeRef.current?.applySettings(settings);
}, [settings]);
```

And in the existing `handleReady`:

```ts
const handleReady = () => {
  if (initialLocation) bridge.goToLocation(initialLocation);
  if (settingsRef.current) bridge.applySettings(settingsRef.current);
  onReady?.();
};
```

- [ ] **Step 2: Update foliate-host.html to handle applySettings**

Add to the message listener in `public/foliate-host.html`:

```js
if (msg.type === "applySettings") {
  const s = msg.payload;
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  root.style.setProperty("--reader-font-family", s.fontFamily === "serif" ? "Georgia, serif" : s.fontFamily === "sans" ? "system-ui, sans-serif" : "serif");
  root.style.setProperty("--reader-font-size", s.fontSize + "px");
  root.style.setProperty("--reader-line-height", String(s.lineHeight));
  root.style.setProperty("--reader-margin", s.margin + "px");
  root.style.setProperty("--reader-justify", s.justify ? "justify" : "start");
  // Try to push CSS into the foliate view's shadow/inner doc if available
  if (window.view && typeof window.view.renderer?.setStyles === "function") {
    window.view.renderer.setStyles(`
      html, body { font-family: var(--reader-font-family); font-size: var(--reader-font-size); line-height: var(--reader-line-height); }
      body { padding: var(--reader-margin); text-align: var(--reader-justify); }
      html[data-theme="sepia"] body { background: #f4ecd8; color: #5b4636; }
      html[data-theme="dark"] body { background: #1a1a1a; color: #e6e6e6; }
    `);
  }
}
```

(Follow the existing handler style in the file — do not break the current EPUB load flow.)

- [ ] **Step 3: `pnpm test` — all tests still pass**

Run: `pnpm test`

- [ ] **Step 4: Commit**

```bash
git add src/features/reader/FoliateView.tsx public/foliate-host.html
git commit -m "feat(reader): pipe settings to foliate iframe"
```

---

# Phase X — Reader integration

### Task X1: ReaderScreen hosts settings panel

**Files:**
- Modify: `src/features/reader/ReaderScreen.tsx`, `src/features/reader/ReaderScreen.test.tsx`
- Modify: `src/features/reader/Toolbar.tsx`, `src/features/reader/Toolbar.test.tsx`

- [ ] **Step 1: Write failing Toolbar test**

```tsx
// Toolbar.test.tsx — add
it("renders settings button when onToggleSettings provided", () => {
  const onToggle = vi.fn();
  render(<Toolbar title="T" author="A" onBack={() => {}} onToggleSettings={onToggle} />);
  fireEvent.click(screen.getByRole("button", { name: /settings/i }));
  expect(onToggle).toHaveBeenCalled();
});
```

- [ ] **Step 2: Add prop + button to Toolbar**

```tsx
// Toolbar.tsx — add prop & render
onToggleSettings?: () => void;
// in JSX:
{onToggleSettings ? (
  <button type="button" aria-label="Settings" onClick={onToggleSettings}>⚙</button>
) : null}
```

- [ ] **Step 3: Run Toolbar tests — expect PASS**

- [ ] **Step 4: Write failing ReaderScreen test**

```tsx
// ReaderScreen.test.tsx — add new test (keep existing mocks)
it("opens settings panel and applies theme change", async () => {
  // Mock useSettings via the actual IPC mocks
  // Standard setup: render ReaderScreen, click settings, click dark theme,
  // assert setSetting was called with ("<bookId>", "theme", "dark").
});
```

(Implementer: reuse existing ReaderScreen test mock setup; add a mock for `../../ipc/settings` with `getSettings` returning defaults and `setSetting` returning undefined; click the settings button then the dark theme button; assert `setSetting` called with `(bookId, "theme", "dark")`.)

- [ ] **Step 5: Run — expect FAIL**

- [ ] **Step 6: Wire ReaderScreen**

```tsx
// ReaderScreen.tsx — additions
import { useSettings } from "./useSettings";
import { ReaderSettingsPanel } from "./ReaderSettingsPanel";

// inside component:
const [settingsOpen, setSettingsOpen] = useState(false);
const { settings, update: updateSetting } = useSettings(bookId);

// pass to Toolbar:
<Toolbar
  title={book.title}
  author={book.author}
  onBack={handleBack}
  onToggleNotebook={() => setNotebookOpen((v) => !v)}
  onToggleSettings={() => setSettingsOpen((v) => !v)}
/>

// pass settings to FoliateView:
<FoliateView
  ...
  settings={settings ?? null}
/>

// render panel:
{settingsOpen && settings ? (
  <ReaderSettingsPanel
    settings={settings}
    onChange={(field, value) => updateSetting(field, value)}
    onClose={() => setSettingsOpen(false)}
  />
) : null}
```

- [ ] **Step 7: Run — expect PASS**

Run: `pnpm test src/features/reader/ReaderScreen`

- [ ] **Step 8: Commit**

```bash
git add src/features/reader/ReaderScreen.tsx src/features/reader/ReaderScreen.test.tsx src/features/reader/Toolbar.tsx src/features/reader/Toolbar.test.tsx
git commit -m "feat(reader): integrate settings panel into ReaderScreen"
```

---

### Task X2: Typed `noteId` on NewHighlight (Plan 2 carryover)

**Files:**
- Modify: `src-tauri/src/db/models.rs`, `src-tauri/src/commands/highlights.rs`
- Modify: `src/ipc/types.ts`, `src/features/reader/ReaderScreen.tsx`
- Tests: `src-tauri/src/commands/highlights.rs`, `src/features/notebook/useHighlights.test.tsx`

- [ ] **Step 1: Write failing Rust test**

Add to `highlights.rs` tests:

```rust
#[test]
fn create_with_note_id_links_to_note() {
    let mut d = Db::open_in_memory().unwrap();
    d.run_migrations().unwrap();
    d.conn().execute(
        "INSERT INTO books (id,title,author,format,file_path,file_hash,added_at) VALUES ('b','T','A','epub','/x','h',0)",
        [],
    ).unwrap();
    d.conn().execute(
        "INSERT INTO notes (id, book_id, content_json, content_md, created_at, updated_at) VALUES ('n1','b','{}','',0,0)",
        [],
    ).unwrap();
    let h = create_highlight(&d, NewHighlight {
        book_id: "b".into(),
        location: "loc".into(),
        text: "t".into(),
        color: "yellow".into(),
        note_id: Some("n1".into()),
    }).unwrap();
    assert_eq!(h.note_id.as_deref(), Some("n1"));
}
```

- [ ] **Step 2: Add field to `NewHighlight`**

```rust
// models.rs — extend NewHighlight
pub struct NewHighlight {
    pub book_id: String,
    pub location: String,
    pub text: String,
    pub color: String,
    pub note_id: Option<String>,
}
```

- [ ] **Step 3: Update `create_highlight` to persist note_id**

Update the INSERT to include `note_id` column with `params![..., input.note_id]`.

- [ ] **Step 4: Run — expect PASS**

Run: `cargo test --manifest-path src-tauri/Cargo.toml commands::highlights`

- [ ] **Step 5: Extend TS type**

```ts
// src/ipc/types.ts — update NewHighlight
export interface NewHighlight {
  bookId: string;
  location: string;
  text: string;
  color: HighlightColor;
  noteId?: string | null;
}
```

- [ ] **Step 6: Remove `@ts-expect-error` in ReaderScreen**

In `src/features/reader/ReaderScreen.tsx:handleAddNote`, drop the `// @ts-expect-error` comment — the `noteId` field is now typed.

- [ ] **Step 7: Run — expect PASS**

Run: `pnpm test && cargo test --manifest-path src-tauri/Cargo.toml`

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(highlights): typed noteId on NewHighlight"
```

---

# Phase Y — Stats widget on Home

### Task Y1: useReadingStats + StatsWidget

**Files:**
- Create: `src/features/library/useReadingStats.ts`, `useReadingStats.test.tsx`
- Create: `src/features/library/StatsWidget.tsx`, `StatsWidget.test.tsx`
- Modify: `src/features/library/HomeScreen.tsx`, `HomeScreen.test.tsx`

- [ ] **Step 1: Write failing useReadingStats test**

```tsx
// useReadingStats.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useReadingStats } from "./useReadingStats";
import * as ipc from "../../ipc/stats";

vi.mock("../../ipc/stats");

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("useReadingStats", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches with today", async () => {
    vi.mocked(ipc.getReadingStats).mockResolvedValue({ totalSeconds: 60, daysRead: 1, last7: [] });
    const { result } = renderHook(() => useReadingStats("2026-04-13"), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data?.totalSeconds).toBe(60));
    expect(ipc.getReadingStats).toHaveBeenCalledWith("2026-04-13");
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement**

```ts
// useReadingStats.ts
import { useQuery } from "@tanstack/react-query";
import { getReadingStats } from "../../ipc/stats";

export function useReadingStats(today: string) {
  return useQuery({
    queryKey: ["reading-stats", today],
    queryFn: () => getReadingStats(today),
    staleTime: 60_000,
  });
}
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Write failing StatsWidget test**

```tsx
// StatsWidget.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatsWidget } from "./StatsWidget";
import * as ipc from "../../ipc/stats";

vi.mock("../../ipc/stats");

function Wrap({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("StatsWidget", () => {
  it("renders total minutes and days", async () => {
    vi.mocked(ipc.getReadingStats).mockResolvedValue({
      totalSeconds: 3600, daysRead: 2,
      last7: Array.from({ length: 7 }, (_, i) => ({ day: `d${i}`, seconds: i * 60 })),
    });
    render(<Wrap><StatsWidget today="2026-04-13" /></Wrap>);
    expect(await screen.findByText(/60 min/i)).toBeInTheDocument();
    expect(screen.getByText(/2 days/i)).toBeInTheDocument();
  });

  it("renders fallback when no data", async () => {
    vi.mocked(ipc.getReadingStats).mockResolvedValue({ totalSeconds: 0, daysRead: 0, last7: [] });
    render(<Wrap><StatsWidget today="2026-04-13" /></Wrap>);
    expect(await screen.findByText(/0 min/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 6: Run — expect FAIL**

- [ ] **Step 7: Implement StatsWidget**

```tsx
// StatsWidget.tsx
import { useReadingStats } from "./useReadingStats";

interface Props { today: string }

export function StatsWidget({ today }: Props) {
  const { data } = useReadingStats(today);
  const minutes = Math.round((data?.totalSeconds ?? 0) / 60);
  const days = data?.daysRead ?? 0;
  const max = Math.max(1, ...(data?.last7.map((d) => d.seconds) ?? [0]));
  return (
    <section className="stats-widget" aria-label="Reading stats">
      <div className="stats-widget__totals">
        <strong>{minutes} min</strong>
        <span>{days} days</span>
      </div>
      <div className="stats-widget__bars" role="img" aria-label="Last 7 days">
        {(data?.last7 ?? []).map((d) => (
          <span
            key={d.day}
            title={`${d.day}: ${Math.round(d.seconds / 60)} min`}
            style={{ height: `${(d.seconds / max) * 100}%` }}
          />
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 8: Run — expect PASS**

- [ ] **Step 9: Mount on HomeScreen**

```tsx
// HomeScreen.tsx — import + render near top of shelf
import { StatsWidget } from "./StatsWidget";
// compute today once:
const today = new Date().toISOString().slice(0, 10);
// render:
<StatsWidget today={today} />
```

- [ ] **Step 10: Update HomeScreen test**

Add stub for `../../ipc/stats` if needed and assert the widget's totals render.

- [ ] **Step 11: Run all tests — expect PASS**

Run: `pnpm test`

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "feat(stats): reading stats widget on Home"
```

---

# Phase Z — Coverage hygiene & gates

### Task Z1: Coverage exclusions for bootstrap/view glue

**Files:**
- Modify: `vitest.config.ts`

- [ ] **Step 1: Add exclude patterns**

In `vitest.config.ts` `test.coverage`:

```ts
coverage: {
  provider: "v8",
  reporter: ["text", "json-summary"],
  exclude: [
    "src/main.tsx",
    "src/app/**",
    "src/features/reader/FoliateView.tsx",
    "public/**",
    "**/*.d.ts",
    "**/*.test.*",
  ],
},
```

- [ ] **Step 2: Run coverage**

Run: `pnpm test:coverage`
Expected: all four metrics ≥ thresholds (70/60/70/70).

- [ ] **Step 3: Commit**

```bash
git add vitest.config.ts
git commit -m "chore(coverage): exclude bootstrap and iframe glue"
```

---

### Task Z2: Full gate sweep

- [ ] **Step 1: Run full Rust + TS suite**

```bash
cargo test --manifest-path src-tauri/Cargo.toml
pnpm test
pnpm test:coverage
pnpm exec playwright test
```

All expected: GREEN.

- [ ] **Step 2: Final commit if anything fixed inline**

```bash
git add -A && git commit -m "chore(plan3): green gates"
```

---

## Self-Review Notes

- All new commands validated in tests before wiring.
- Settings written as per-field rows so partial updates never corrupt prior state.
- `get_reading_stats` takes `today` as param (not `Utc::now()`) so it's unit-testable without mocking the clock.
- Stats widget degrades gracefully when zero data.
- Plan 2 `@ts-expect-error` is eliminated, not papered over.
- Coverage exclusions target bootstrap/view glue only — all hooks, commands, and pure components remain covered.
