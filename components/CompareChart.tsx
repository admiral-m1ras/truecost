"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { OfferAnalysis } from "@/lib/contracts";
import { usd } from "@/lib/client/format";
import { Segmented } from "./ui";

const SERIES_COLORS = ["var(--color-series-1)", "var(--color-series-2)", "var(--color-series-3)", "var(--color-series-4)"];
const SERIES_SWATCH = ["bg-series-1", "bg-series-2", "bg-series-3", "bg-series-4"];

type View = "year" | "total";

const compactUsd = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`);

export default function CompareChart({ analyses }: { analyses: OfferAnalysis[] }) {
  const [view, setView] = useState<View>("year");
  const years = Math.max(...analyses.map((a) => a.fourYear.netPriceByYear.length));

  // Series keys are s0, s1, ...: file names or schools may contain dots, which recharts reads as a path.
  const data = Array.from({ length: years }, (_, y) => {
    const row: Record<string, number | string> = { year: `Year ${y + 1}` };
    analyses.forEach((a, i) => {
      const upTo = a.fourYear.netPriceByYear.slice(0, y + 1);
      row[`s${i}`] = view === "year" ? (a.fourYear.netPriceByYear[y] ?? 0) : upTo.reduce((s, n) => s + n, 0);
    });
    return row;
  });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Chart view"
          value={view}
          onChange={setView}
          options={[
            { value: "year", label: "Each year" },
            { value: "total", label: "Running total" },
          ]}
        />
        <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Colleges">
          {analyses.map((a, i) => (
            <li key={a.id} className="flex items-center gap-2 text-sm">
              <span className={`size-3 rounded-sm ${SERIES_SWATCH[i % SERIES_SWATCH.length]}`} aria-hidden="true" />
              {a.school}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 h-72 w-full sm:h-80" role="img" aria-label={`Net price by year for ${analyses.map((a) => a.school).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey="year" padding={{ left: 16, right: 16 }} tickLine={false} axisLine={{ stroke: "var(--color-line-strong)" }} tick={{ fontSize: 12, fill: "var(--color-muted)" }} />
            <YAxis
              width={48}
              tickLine={false}
              axisLine={false}
              tickFormatter={compactUsd}
              tick={{ fontSize: 12, fill: "var(--color-muted)" }}
              domain={[0, "auto"]}
            />
            <Tooltip
              formatter={(value, name) => [typeof value === "number" ? usd(value) : String(value), name]}
              contentStyle={{ borderRadius: 8, border: "1px solid var(--color-line)", fontSize: 13, boxShadow: "none" }}
              cursor={{ stroke: "var(--color-line-strong)" }}
            />
            {analyses.map((a, i) => (
              <Line
                key={a.id}
                name={a.school}
                dataKey={`s${i}`}
                type="monotone"
                stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                strokeWidth={2.5}
                dot={{ r: 3.5, strokeWidth: 0, fill: SERIES_COLORS[i % SERIES_COLORS.length] }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
