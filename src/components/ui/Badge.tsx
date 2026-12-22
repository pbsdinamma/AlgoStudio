import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'compare' | 'swap' | 'visited' | 'done' | 'planned';

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-elevated border-border text-text-muted',
  planned: 'bg-bg border-border text-text-muted',
  compare: 'bg-compare-bg border-compare-border text-compare',
  swap: 'bg-swap-bg border-swap-border text-swap',
  visited: 'bg-visited-bg border-visited-border text-visited',
  done: 'bg-done-bg border-done-border text-done',
};

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 font-mono text-[11px] leading-[14px] whitespace-nowrap tabular-nums ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
