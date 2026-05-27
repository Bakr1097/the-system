'use client';

import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from 'recharts';

export type RadarPoint = {
  dimension: string;
  current: number;
  baseline: number;
};

export default function DimensionRadar({
  data,
  maxDomain,
}: {
  data: RadarPoint[];
  maxDomain: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={290}>
      <RadarChart data={data} outerRadius="72%" margin={{ top: 16, right: 44, bottom: 16, left: 44 }}>
        <PolarGrid stroke="#374151" gridType="polygon" />

        <PolarAngleAxis
          dataKey="dimension"
          tick={{ fill: '#f59e0b', fontSize: 11, fontWeight: 600 }}
        />

        <PolarRadiusAxis
          domain={[0, maxDomain]}
          tick={false}
          axisLine={false}
          tickLine={false}
        />

        {/* Day 1 baseline — faint gray dashed polygon */}
        <Radar
          name="Day 1"
          dataKey="baseline"
          stroke="#4b5563"
          fill="#1f2937"
          fillOpacity={0.55}
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />

        {/* Current — solid amber polygon */}
        <Radar
          name="Now"
          dataKey="current"
          stroke="#f59e0b"
          fill="#f59e0b"
          fillOpacity={0.22}
          strokeWidth={2}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}
