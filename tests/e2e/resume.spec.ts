import { test, expect } from "@playwright/test";

type ReaderEvent = {
  type: string;
  location?: string;
  message?: string;
  progress?: number;
  [key: string]: unknown;
};

type ReaderWindow = Window &
  typeof globalThis & {
    __readerEvents: ReaderEvent[];
    view?: {
      next?: () => Promise<unknown>;
      renderer?: {
        getContents?: () => Array<{
          doc?: Document;
          overlayer?: { element?: Element };
        }>;
      };
    };
  };

async function loadFixtureIntoFoliateHost(page: import("@playwright/test").Page) {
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
}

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
  await loadFixtureIntoFoliateHost(page);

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

test("foliate host applies reader settings inside book documents", async ({ page }) => {
  await loadFixtureIntoFoliateHost(page);

  await page.evaluate(() => {
    window.postMessage(
      {
        type: "applySettings",
        payload: {
          fontFamily: "sans",
          fontSize: 24,
          lineHeight: 2,
          margin: 80,
          justify: false,
          cjkSpacing: true,
          theme: "dark",
        },
      },
      "*",
    );
  });

  await expect
    .poll(() =>
      page.evaluate(() => {
        const doc = (window as ReaderWindow).view?.renderer?.getContents?.()[0]?.doc;
        if (!doc) return null;
        const body = doc.body;
        const computed = doc.defaultView?.getComputedStyle(body);
        return {
          fontSize: computed?.fontSize,
          lineHeight: computed?.lineHeight,
          paddingTop: computed?.paddingTop,
          textAlign: computed?.textAlign,
          background: computed?.backgroundColor,
        };
      }),
    )
    .toMatchObject({
      fontSize: "24px",
      paddingTop: "80px",
      textAlign: "start",
    });
});

test("foliate host reports selection CFIs and draws annotations", async ({ page }) => {
  await loadFixtureIntoFoliateHost(page);

  const selection = await page.evaluate(async () => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const doc = (window as ReaderWindow).view?.renderer?.getContents?.()[0]?.doc;
      if (doc?.body) {
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node?.textContent && !node.textContent.trim()) {
          node = walker.nextNode();
        }
        if (node?.textContent) {
          const range = doc.createRange();
          const start = node.textContent.search(/\S/);
          const end = Math.min(start + 12, node.textContent.length);
          range.setStart(node, start);
          range.setEnd(node, end);
          const sel = doc.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
          doc.dispatchEvent(new Event("selectionchange"));
          return node.textContent.slice(start, end);
        }
      }
      await (window as ReaderWindow).view?.next?.();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return null;
  });
  expect(selection).toBeTruthy();

  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as ReaderWindow).__readerEvents.find(
          (event) =>
            event.type === "selectionChanged" &&
            typeof event.text === "string" &&
            event.text.length > 0 &&
            typeof event.location === "string" &&
            event.location.startsWith("epubcfi("),
        ),
      ),
    )
    .toBeTruthy();

  const location = await page.evaluate(
    () =>
      (window as ReaderWindow).__readerEvents.find(
        (event) => event.type === "selectionChanged",
      )?.location,
  );

  await page.evaluate((value) => {
    window.postMessage(
      {
        type: "setAnnotations",
        annotations: [
          { id: "h1", value, color: "yellow" },
          { id: "h2", value, color: "underline" },
        ],
      },
      "*",
    );
  }, location);

  await expect
    .poll(() =>
      page.evaluate(() => {
        const content = (window as ReaderWindow).view?.renderer?.getContents?.()[0];
        return (
          content?.overlayer?.element?.querySelectorAll("rect, path").length ??
          0
        );
      }),
    )
    .toBeGreaterThan(0);

  await page.evaluate(() => {
    window.postMessage({ type: "setAnnotations", annotations: [] }, "*");
  });

  await expect
    .poll(() =>
      page.evaluate(() => {
        const content = (window as ReaderWindow).view?.renderer?.getContents?.()[0];
        return (
          content?.overlayer?.element?.querySelectorAll("rect, path").length ??
          0
        );
      }),
    )
    .toBe(0);
});
