import type { ReactNode } from 'react';
import type { ConfidenceLevel, ForecastWindow, LikelihoodBand } from '@/data/types';
import { cn } from './cn';

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'brand';
const tones: Record<Tone, string> = {
  neutral: 'bg-canvas text-ink-2 border-line',
  good: 'bg-good-soft text-good-ink border-good/25',
  warn: 'bg-warn-soft text-warn-ink border-warn/40',
  bad: 'bg-bad-soft text-bad-ink border-bad/25',
  brand: 'bg-brand-soft text-brand border-brand/20',
};

export function Badge({ tone = 'neutral', children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn('inline-flex items-center gap-1 rounded border px-1.5 py-px text-[11px] font-medium whitespace-nowrap shrink-0', tones[tone], className)}>
      {children}
    </span>
  );
}

const dot: Record<Tone, string> = { neutral: 'bg-ink-3', good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', brand: 'bg-brand' };
export function Dot({ tone }: { tone: Tone }) {
  return <span className={cn('inline-block size-1.5 rounded-full', dot[tone])} aria-hidden />;
}

export const BAND_LABEL: Record<LikelihoodBand, string> = { high: 'Elevated', emerging: 'Emerging', low: 'Low' };
const bandTone: Record<LikelihoodBand, Tone> = { high: 'good', emerging: 'warn', low: 'neutral' };

/** Mobility likelihood band. Text label always present — colour is never the only cue. */
export function LikelihoodBadge({ band, score, title }: { band: LikelihoodBand; score?: number; title?: string }) {
  return (
    <Badge tone={bandTone[band]} title={title ?? 'Estimated mobility likelihood (baseline estimate, not a confirmed intention)'}>
      <Dot tone={bandTone[band]} />
      {BAND_LABEL[band]}
      {score !== undefined && <span className="tabular opacity-80">· {score}</span>}
    </Badge>
  );
}

const confTone: Record<ConfidenceLevel, Tone> = { high: 'neutral', medium: 'neutral', low: 'bad' };
const bars: Record<ConfidenceLevel, number> = { low: 1, medium: 2, high: 3 };
export function ConfidencePill({ level }: { level: ConfidenceLevel }) {
  return (
    <Badge tone={confTone[level]} title="Confidence reflects how much evidence there is, how varied and how recent it is.">
      <span className="flex items-end gap-px" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn('w-[3px] rounded-[1px]', i <= bars[level] ? 'bg-current' : 'bg-current/25')} style={{ height: 3 + i * 2 }} />
        ))}
      </span>
      {level[0].toUpperCase() + level.slice(1)}
    </Badge>
  );
}

export const WINDOW_LABEL: Record<ForecastWindow, string> = { '30': '≤ 30 days', '60': '31–60 days', '90': '61–90 days', beyond_90: '90+ days' };
export function WindowBadge({ window }: { window: ForecastWindow }) {
  return <Badge tone={window === 'beyond_90' ? 'neutral' : 'brand'}>{WINDOW_LABEL[window]}</Badge>;
}

export function SyntheticTag() {
  return <Badge tone="neutral" title="Fictional record generated for demonstration">Synthetic</Badge>;
}
