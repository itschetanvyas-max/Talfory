import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axisProps, chart } from './theme';
import { TooltipCard } from './Tooltip';
import { fmtShortDate } from '@/lib/format';

type TipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }>; label?: unknown };

/** Two-series line chart over assessment dates (counts). */
export function MobilityTrendChart({ data }: { data: Array<{ date: string; elevated: number; emerging: number }> }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 12, right: 96, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={chart.grid} />
        <XAxis dataKey="date" tickFormatter={fmtShortDate} {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} axisLine={false} width={40} />
        <Tooltip
          cursor={{ stroke: chart.axis, strokeWidth: 1 }}
          content={({ active, payload, label }: TipProps) =>
            active && payload?.length ? (
              <TooltipCard
                title={`Assessment ${fmtShortDate(String(label))}`}
                rows={[
                  { label: 'Elevated likelihood', value: String((payload[0].payload as Record<string, number | string>).elevated), color: chart.series1 },
                  { label: 'Emerging likelihood', value: String((payload[0].payload as Record<string, number | string>).emerging), color: chart.series2 },
                ]}
              />
            ) : null
          }
        />
        {(['elevated', 'emerging'] as const).map((k, i) => (
          <Line
            key={k}
            type="monotone"
            dataKey={k}
            stroke={i === 0 ? chart.series1 : chart.series2}
            strokeWidth={2}
            dot={{ r: 3, strokeWidth: 0, fill: i === 0 ? chart.series1 : chart.series2 }}
            activeDot={{ r: 5, stroke: chart.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          >
            <LabelList
              dataKey={k}
              content={(p: { x?: number | string; y?: number | string; index?: number; value?: unknown }) =>
                p.index === data.length - 1 ? (
                  <text x={Number(p.x) + 8} y={Number(p.y) + 4} fontSize={11} fill={chart.ink2}>
                    {k === 'elevated' ? 'Elevated' : 'Emerging'} {String(p.value)}
                  </text>
                ) : null
              }
            />
          </Line>
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Horizontal stacked bars: elevated + emerging per category. */
export function StackedHBar({ data, onSelect }: { data: Array<{ label: string; elevated: number; emerging: number }>; onSelect?: (label: string) => void }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 28, left: 4, bottom: 0 }} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke={chart.grid} />
        <XAxis type="number" allowDecimals={false} {...axisProps} />
        <YAxis type="category" dataKey="label" width={118} {...axisProps} axisLine={false} />
        <Tooltip
          cursor={{ fill: 'rgba(17,24,39,0.04)' }}
          content={({ active, payload }: TipProps) =>
            active && payload?.length ? (
              <TooltipCard
                title={String((payload[0].payload as Record<string, number | string>).label)}
                rows={[
                  { label: 'Elevated', value: String((payload[0].payload as Record<string, number | string>).elevated), color: chart.series1 },
                  { label: 'Emerging', value: String((payload[0].payload as Record<string, number | string>).emerging), color: chart.series2 },
                ]}
              />
            ) : null
          }
        />
        <Bar dataKey="elevated" stackId="a" fill={chart.series1} stroke={chart.surface} strokeWidth={1} isAnimationActive={false} onClick={(d) => onSelect?.(String((d as { label?: string }).label))} className={onSelect ? 'cursor-pointer' : ''} />
        <Bar dataKey="emerging" stackId="a" fill={chart.series2} stroke={chart.surface} strokeWidth={1} radius={[0, 4, 4, 0]} isAnimationActive={false} onClick={(d) => onSelect?.(String((d as { label?: string }).label))} className={onSelect ? 'cursor-pointer' : ''}>
          <LabelList
            content={(p: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; index?: number }) => {
              const row = p.index === undefined ? undefined : data[p.index];
              if (!row) return null;
              return <text x={Number(p.x) + Number(p.width) + 6} y={Number(p.y) + Number(p.height) / 2 + 4} fontSize={11} fill={chart.ink2}>{row.elevated + row.emerging}</text>;
            }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Single-series horizontal bar with value labels. */
export function HBar({ data, valueLabel, onSelect }: { data: Array<{ id: string; label: string; value: number }>; valueLabel: string; onSelect?: (id: string) => void }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 28, left: 4, bottom: 0 }} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke={chart.grid} />
        <XAxis type="number" allowDecimals={false} {...axisProps} />
        <YAxis type="category" dataKey="label" width={150} {...axisProps} axisLine={false} />
        <Tooltip
          cursor={{ fill: 'rgba(17,24,39,0.04)' }}
          content={({ active, payload }: TipProps) =>
            active && payload?.length ? <TooltipCard title={String((payload[0].payload as Record<string, number | string>).label)} rows={[{ label: valueLabel, value: String((payload[0].payload as Record<string, number | string>).value), color: chart.series1 }]} /> : null
          }
        />
        <Bar dataKey="value" fill={chart.series1} radius={[0, 4, 4, 0]} isAnimationActive={false} onClick={(d) => onSelect?.(String((d as { id?: string }).id))} className={onSelect ? 'cursor-pointer' : ''}>
          <LabelList dataKey="value" position="right" fontSize={11} fill={chart.ink2} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Forecast-window distribution: ordinal blue ramp, darker = sooner. */
export function WindowDistributionChart({ data, highlight }: { data: Array<{ window: string; label: string; count: number }>; highlight?: string[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 18, right: 8, left: -12, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={chart.grid} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} axisLine={false} width={40} />
        <Tooltip
          cursor={{ fill: 'rgba(17,24,39,0.04)' }}
          content={({ active, payload }: TipProps) =>
            active && payload?.length ? <TooltipCard title={`Forecast window: ${String((payload[0].payload as Record<string, number | string>).label)}`} rows={[{ label: 'professionals', value: String((payload[0].payload as Record<string, number | string>).count) }]} /> : null
          }
        />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.window} fill={chart.seq[d.window]} fillOpacity={!highlight || highlight.includes(d.window) ? 1 : 0.35} />
          ))}
          <LabelList dataKey="count" position="top" fontSize={11} fill={chart.ink2} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** One professional's mobility index across assessments, with band thresholds. */
export function ScoreHistoryChart({ data }: { data: Array<{ date: string; score: number; confidence: string }> }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={chart.grid} />
        <XAxis dataKey="date" tickFormatter={fmtShortDate} {...axisProps} />
        <YAxis domain={[0, 100]} ticks={[0, 40, 65, 100]} {...axisProps} axisLine={false} width={40} />
        <ReferenceLine y={65} stroke={chart.axis} strokeDasharray="3 3" label={{ value: 'Elevated', position: 'insideTopRight', fontSize: 10, fill: chart.ink2 }} />
        <ReferenceLine y={40} stroke={chart.axis} strokeDasharray="3 3" label={{ value: 'Emerging', position: 'insideTopRight', fontSize: 10, fill: chart.ink2 }} />
        <Tooltip
          cursor={{ stroke: chart.axis }}
          content={({ active, payload, label }: TipProps) =>
            active && payload?.length ? (
              <TooltipCard title={`Assessed ${fmtShortDate(String(label))}`} rows={[{ label: `mobility index · ${String((payload[0].payload as Record<string, number | string>).confidence)} confidence`, value: String((payload[0].payload as Record<string, number | string>).score), color: chart.series1 }]} />
            ) : null
          }
        />
        <Line type="monotone" dataKey="score" stroke={chart.series1} strokeWidth={2} dot={{ r: 4, fill: chart.series1, strokeWidth: 0 }} activeDot={{ r: 6, stroke: chart.surface, strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Average outlook (30/60/90) over assessment dates, three windows — Forecasting page. */
export function AverageOutlookChart({ data }: { data: Array<{ date: string; o30: number; o60: number; o90: number }> }) {
  const series = [
    { key: 'o90', label: '90-day', color: chart.seq['90'] },
    { key: 'o60', label: '60-day', color: chart.seq['60'] },
    { key: 'o30', label: '30-day', color: chart.seq['30'] },
  ] as const;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 12, right: 96, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={chart.grid} />
        <XAxis dataKey="date" tickFormatter={fmtShortDate} {...axisProps} />
        <YAxis domain={[0, 'auto']} {...axisProps} axisLine={false} width={40} />
        <Tooltip
          cursor={{ stroke: chart.axis }}
          content={({ active, payload, label }: TipProps) =>
            active && payload?.length ? (
              <TooltipCard
                title={`Assessment ${fmtShortDate(String(label))} · average outlook index`}
                rows={series.map((s) => ({ label: s.label, value: String((payload[0].payload as Record<string, number>)[s.key]), color: s.color }))}
              />
            ) : null
          }
        />
        {series.map((s) => (
          <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: s.color }} isAnimationActive={false}>
            <LabelList
              dataKey={s.key}
              content={(p: { x?: number | string; y?: number | string; index?: number; value?: unknown }) =>
                p.index === data.length - 1 ? <text x={Number(p.x) + 8} y={Number(p.y) + 4} fontSize={11} fill={chart.ink2}>{s.label} {String(p.value)}</text> : null
              }
            />
          </Line>
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
