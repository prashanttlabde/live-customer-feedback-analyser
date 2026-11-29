/** Okabe-Ito palette with a pattern per series, so meaning never depends on colour alone. */
export const SERIES = [
  { id: "p0", color: "#D55E00", pattern: "solid" },
  { id: "p1", color: "#E69F00", pattern: "stripes" },
  { id: "p2", color: "#009E73", pattern: "dots" },
  { id: "p3", color: "#999999", pattern: "cross" },
  { id: "p4", color: "#56B4E9", pattern: "solid" },
  { id: "p5", color: "#CC79A7", pattern: "stripes" },
  { id: "p6", color: "#F0E442", pattern: "dots" },
] as const;

export function PatternDefs() {
  return (
    <defs>
      {SERIES.map((s) => (
        <pattern
          key={s.id}
          id={s.id}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <rect width="6" height="6" fill={s.color} />
          {s.pattern === "stripes" ? (
            <path
              d="M0 6 L6 0"
              stroke="#0b0b0d"
              strokeWidth="1.4"
              opacity="0.55"
            />
          ) : null}
          {s.pattern === "dots" ? (
            <circle cx="3" cy="3" r="1.1" fill="#0b0b0d" opacity="0.6" />
          ) : null}
          {s.pattern === "cross" ? (
            <path
              d="M0 0 L6 6 M6 0 L0 6"
              stroke="#0b0b0d"
              strokeWidth="1"
              opacity="0.5"
            />
          ) : null}
        </pattern>
      ))}
    </defs>
  );
}

export type StackRow = {
  label: string;
  total: number;
  parts: { name: string; value: number }[];
};

/** Horizontal stacked bars: one row per theme, segments per rating band. Counts are printed. */
export function StackedBars({
  rows,
  seriesNames,
  title,
}: {
  rows: StackRow[];
  seriesNames: string[];
  title: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  const rowH = 30;
  const width = 620;
  const labelW = 210;
  const height = rows.length * rowH + 8;
  return (
    <figure>
      <svg
        role="img"
        aria-label={title}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
      >
        <PatternDefs />
        {rows.map((r, i) => {
          let x = labelW;
          return (
            <g key={r.label} transform={`translate(0 ${i * rowH + 4})`}>
              <text
                x={labelW - 8}
                y={14}
                textAnchor="end"
                fontSize="12"
                fill="#e8e8ea"
              >
                {r.label.length > 30 ? `${r.label.slice(0, 29)}…` : r.label}
              </text>
              {r.parts.map((p, k) => {
                const w = ((width - labelW - 40) * p.value) / max;
                const rect = (
                  <rect
                    key={p.name}
                    x={x}
                    y={2}
                    width={Math.max(0, w)}
                    height={18}
                    fill={`url(#${SERIES[k % SERIES.length].id})`}
                  >
                    <title>{`${p.name}: ${p.value}`}</title>
                  </rect>
                );
                x += w;
                return rect;
              })}
              <text x={x + 6} y={15} fontSize="12" fill="#9a9aa0">
                {r.total}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
        {seriesNames.map((name, k) => (
          <span key={name} className="inline-flex items-center gap-1">
            <svg width="14" height="14" aria-hidden="true">
              <PatternDefs />
              <rect
                width="14"
                height="14"
                fill={`url(#${SERIES[k % SERIES.length].id})`}
              />
            </svg>
            {name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

export type Slice = { label: string; value: number };

/** Donut with a printed legend (label, count, share). */
export function Donut({ slices, title }: { slices: Slice[]; title: string }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = 60;
  const c = 2 * Math.PI * r;
  const offsets = slices.map((_, i) =>
    slices
      .slice(0, i)
      .reduce((sum, x) => sum + (total === 0 ? 0 : (x.value / total) * c), 0),
  );
  return (
    <figure className="flex flex-wrap items-center gap-6">
      <svg
        role="img"
        aria-label={title}
        viewBox="0 0 160 160"
        className="h-40 w-40"
      >
        <PatternDefs />
        <g transform="rotate(-90 80 80)">
          {total === 0 ? (
            <circle
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke="#1f1f21"
              strokeWidth="26"
            />
          ) : null}
          {slices.map((s, i) => {
            const len = (s.value / total) * c;
            return (
              <circle
                key={s.label}
                cx="80"
                cy="80"
                r={r}
                fill="none"
                stroke={`url(#${SERIES[i % SERIES.length].id})`}
                strokeWidth="26"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offsets[i]}
              >
                <title>{`${s.label}: ${s.value}`}</title>
              </circle>
            );
          })}
        </g>
        <text x="80" y="84" textAnchor="middle" fontSize="16" fill="#e8e8ea">
          n={total}
        </text>
      </svg>
      <figcaption>
        <ul className="space-y-1 text-xs text-muted">
          {slices.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2">
              <svg width="14" height="14" aria-hidden="true">
                <PatternDefs />
                <rect
                  width="14"
                  height="14"
                  fill={`url(#${SERIES[i % SERIES.length].id})`}
                />
              </svg>
              {s.label}: {s.value} (
              {total === 0 ? 0 : Math.round((s.value / total) * 100)}%)
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

export type TrendPoint = { label: string; value: number };

/** Items per month as bars with the count printed above each bar. */
export function TrendBars({
  points,
  title,
}: {
  points: TrendPoint[];
  title: string;
}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const w = 28;
  const gap = 8;
  const width = Math.max(300, points.length * (w + gap) + 20);
  return (
    <figure
      className="overflow-x-auto"
      tabIndex={0}
      aria-label={`${title} (scrollable)`}
    >
      <svg
        role="img"
        aria-label={title}
        viewBox={`0 0 ${width} 150`}
        className="min-w-full"
        style={{ minWidth: width }}
      >
        <PatternDefs />
        {points.map((p, i) => {
          const h = (100 * p.value) / max;
          const x = 10 + i * (w + gap);
          return (
            <g key={p.label}>
              <rect x={x} y={115 - h} width={w} height={h} fill="url(#p4)">
                <title>{`${p.label}: ${p.value}`}</title>
              </rect>
              <text
                x={x + w / 2}
                y={110 - h}
                textAnchor="middle"
                fontSize="10"
                fill="#e8e8ea"
              >
                {p.value}
              </text>
              <text
                x={x + w / 2}
                y={132}
                textAnchor="middle"
                fontSize="9"
                fill="#9a9aa0"
              >
                {p.label.slice(2)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
