import { test, expect } from "@playwright/test";

type ReaderEvent = {
  type: string;
  location?: string;
  message?: string;
  progress?: number;
  [key: string]: unknown;
};

type ReaderWindow = Window & typeof globalThis & { __readerEvents: ReaderEvent[] };

test("home screen renders with open-a-book button", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /open a book/i })
  ).toBeVisible();
});

test("reader route shows a stable loading or content state", async ({ page }) => {
  await page.goto("/reader/test-book-id");
  await expect(
    page.getByText(/Loading|Failed to open book|Opening book/i),
  ).toBeVisible();
});

test("foliate host opens an epub and reports page movement", async ({ page }) => {
  await page.goto("/foliate-host.html", { waitUntil: "networkidle" });
  const bytes = await page.evaluate(async () => {
    const response = await fetch("/tests/fixtures/pride-and-prejudice.epub");
    const buffer = await response.arrayBuffer();
    return Array.from(new Uint8Array(buffer));
  });

  await page.evaluate(() => {
    const win = window as ReaderWindow;
    win.__readerEvents = [];
    window.addEventListener("message", (event) => {
      if (event.data?.type) win.__readerEvents.push(event.data as ReaderEvent);
    });
  });

  await page.evaluate((payload: number[]) => {
    window.postMessage(
      { type: "loadBook", format: "epub", bytes: new Uint8Array(payload) },
      "*",
    );
  }, bytes);

  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as ReaderWindow).__readerEvents.some(
          (event) => event.type === "bookLoaded" || event.type === "readerError",
        ),
      ),
    )
    .toBe(true);

  const loadEvents = await page.evaluate(() => (window as ReaderWindow).__readerEvents);
  expect(loadEvents).toContainEqual(expect.objectContaining({ type: "bookLoaded" }));
  expect(loadEvents).not.toContainEqual(expect.objectContaining({ type: "readerError" }));

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as ReaderWindow).__readerEvents.filter(
            (event) =>
              event.type === "locationChanged" &&
              Number.isFinite(event.progress),
          )
            .length,
      ),
    )
    .toBeGreaterThan(0);

  const startingProgress = await page.evaluate(
    () => {
      const locations = (window as ReaderWindow).__readerEvents.filter(
        (event) =>
          event.type === "locationChanged" && Number.isFinite(event.progress),
      );
      return locations[locations.length - 1]?.progress;
    },
  );
  await page.evaluate(() => window.postMessage({ type: "nextPage" }, "*"));

  await expect
    .poll(() =>
      page.evaluate(
        (progress) =>
          (window as ReaderWindow).__readerEvents
            .filter(
              (event) =>
                event.type === "locationChanged" &&
                Number.isFinite(event.progress),
            )
            .some((event) => event.progress !== progress),
        startingProgress,
      ),
    )
    .toBe(true);

  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as ReaderWindow).__readerEvents
          .filter((event) => event.type === "locationChanged")
          .every((event) => Number.isFinite(event.progress)),
      ),
    )
    .toBe(true);
});
