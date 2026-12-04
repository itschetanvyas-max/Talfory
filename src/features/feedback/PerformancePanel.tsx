import { Link } from 'react-router-dom';
import { useMarket, useOutcomes } from '@/data/hooks';
import { Badge, Card, CardHeader, Skeleton, Table, Td, Th } from '@/components/ui';
import { BAND_LABEL } from '@/components/ui/Badge';
import { computePerformance, MIN_SAMPLE } from '@/lib/outcomes';

/** Back-testing view: recorded outcomes grouped by the estimate shown at the time. */
export function PerformancePanel() {
  const market = useMarket();
  const outcomes = useOutcomes();
  if (market.isLoading || outcomes.isLoading) return <Card className="p-4"><Skeleton className="h-24" /></Card>;
  if (!market.data || !outcomes.data) return null;
  const perf = computePerformance(outcomes.data, new Map(market.data.allPredictions.map((p) => [p.id, p])));
  return (
    <Card>
      <CardHeader
        title="Model performance (back-testing)"
        description="Recorded recruitment outcomes compared with the likelihood estimated at the time."
        actions={<Badge tone={perf.sufficient ? 'good' : 'warn'}>{perf.sufficient ? 'Sample sufficient for some bands' : 'Insufficient data'}</Badge>}
      />
      <Table>
        <thead><tr><Th>Estimated likelihood</Th><Th>Outcomes</Th><Th>Positive</Th><Th>Negative</Th><Th>Positive rate</Th></tr></thead>
        <tbody>
          {perf.rows.map((r) => (
            <tr key={r.band}>
              <Td>{BAND_LABEL[r.band]}</Td>
              <Td className="tabular-nums">{r.outcomes}</Td>
              <Td className="tabular-nums">{r.positive}</Td>
              <Td className="tabular-nums">{r.negative}</Td>
              <Td className="text-xs">{r.positiveRate === null ? <span className="text-ink-3">Needs {MIN_SAMPLE - r.outcomes} more</span> : `${Math.round(r.positiveRate * 100)}%`}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="border-t border-line px-4 py-2.5 text-xs text-ink-3">
        {perf.total} outcomes recorded · {perf.falsePositives} elevated estimates met with a negative or no response. Rates are hidden until a band has {MIN_SAMPLE} outcomes, because small samples mislead.
        {' '}Record outcomes from a <Link to="/talent" className="text-brand hover:underline">profile</Link> or a <Link to="/matching" className="text-brand hover:underline">shortlist</Link>.
      </p>
    </Card>
  );
}
