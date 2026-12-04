/** Chart palette: validated reference palette (categorical slots 1–2, blue sequential ramp). */
export const chart = {
  series1: '#257de0',
  series2: '#f47230',
  seq: { '30': '#0f4a96', '60': '#2370cd', '90': '#338ced', beyond_90: '#84b9f3' } as Record<string, string>,
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  ink: '#191919',
  ink2: '#666666',
  surface: '#ffffff',
  font: 11,
};
export const axisProps = {
  tick: { fill: chart.ink2, fontSize: chart.font },
  tickLine: false,
  axisLine: { stroke: chart.axis },
} as const;
