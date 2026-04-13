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
      totalSeconds: 3600,
      daysRead: 2,
      last7: Array.from({ length: 7 }, (_, i) => ({ day: `d${i}`, seconds: i * 60 })),
    });
    render(
      <Wrap>
        <StatsWidget today="2026-04-13" />
      </Wrap>,
    );
    expect(await screen.findByText(/60 min/i)).toBeInTheDocument();
    expect(screen.getByText(/2 days/i)).toBeInTheDocument();
  });

  it("renders fallback when no data", async () => {
    vi.mocked(ipc.getReadingStats).mockResolvedValue({ totalSeconds: 0, daysRead: 0, last7: [] });
    render(
      <Wrap>
        <StatsWidget today="2026-04-13" />
      </Wrap>,
    );
    expect(await screen.findByText(/0 min/i)).toBeInTheDocument();
  });
});
