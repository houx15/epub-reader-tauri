import { useReadingStats } from "./useReadingStats";

interface Props {
  today: string;
}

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
            style={{
              height: `${Math.max(12, Math.round((d.seconds / max) * 100))}%`,
              minHeight: 12,
            }}
          />
        ))}
      </div>
    </section>
  );
}
