import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Badge, EmptyState, Table, Td, Th, cn } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import type { EvidenceCategory, PredictionEvidence } from '@/data/types';

export const CATEGORY_LABEL: Record<EvidenceCategory, string> = {
  company_event: 'Company event',
  workforce: 'Workforce intelligence',
  career_pattern: 'Career pattern',
  recruitment_outcome: 'Recruitment outcome',
};

export function Delta({ now, before, compact }: { now: number; before: number | null | undefined; compact?: boolean }) {
  if (before === null || before === undefined) return <span className="text-xs whitespace-nowrap text-ink-3">{compact ? 'New' : 'First assessment'}</span>;
  const d = now - before;
  const Icon = d > 0 ? ArrowUpRight : d < 0 ? ArrowDownRight : Minus;
  return (
    <span title={`${d > 0 ? '+' : ''}${d} since previous assessment`} className={cn('inline-flex items-center gap-0.5 text-xs whitespace-nowrap tabular', d > 0 ? 'text-good-ink' : d < 0 ? 'text-bad-ink' : 'text-ink-3')}>
      <Icon className="size-3" />
      {d > 0 ? '+' : ''}{d}{compact ? '' : ' since previous assessment'}
    </span>
  );
}

export function EvidenceTable({ evidence }: { evidence: PredictionEvidence[] }) {
  if (!evidence.length) return <EmptyState title="No contributing evidence recorded" description="The estimate rests on the base rate only, so confidence is low." />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Signal · category</Th>
          <Th>Evidence summary · source · date detected</Th>
          <Th title="How relevant the evidence is to this professional, after recency weighting (0–100%)">Relevance</Th>
          <Th title="Confidence in the underlying evidence itself">Evidence conf.</Th>
          <Th className="text-right" title="Points added to (or removed from) the raw score">Effect</Th>
        </tr>
      </thead>
      <tbody>
        {evidence.map((e) => (
          <tr key={e.id}>
            <Td className="min-w-40">
              <span className="block font-medium">{e.label}</span>
              <span className="text-xs text-ink-3">{CATEGORY_LABEL[e.category]}</span>
              <Badge className="ml-1.5" tone={e.evidence_type === 'observed' ? 'brand' : 'neutral'} title={e.evidence_type === 'observed' ? 'A recorded fact' : 'A pattern computed from recorded facts'}>
                {e.evidence_type === 'observed' ? 'Observed' : 'Derived'}
              </Badge>
            </Td>
            <Td className="min-w-64">
              <p className="text-ink-2">{e.evidence_summary}</p>
              <p className="mt-0.5 text-[11px] text-ink-3">{e.source_name} · {e.detected_at ? `detected ${fmtDate(e.detected_at)}` : 'no event date'}</p>
            </Td>
            <Td className="tabular text-xs">{Math.round(e.relevance * 100)}%</Td>
            <Td><Badge tone={e.evidence_confidence === 'low' ? 'bad' : 'neutral'}>{e.evidence_confidence}</Badge></Td>
            <Td className={cn('tabular text-right text-xs font-medium', e.contribution > 0 ? 'text-ink' : 'text-bad-ink')}>
              {e.contribution > 0 ? '+' : ''}{e.contribution.toFixed(1)}
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

