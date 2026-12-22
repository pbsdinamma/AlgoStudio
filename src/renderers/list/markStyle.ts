import type { MarkFlag } from '@/core';

export interface MarkVisual {
  readonly flag: MarkFlag;
  readonly tag: string;
  readonly boxClass: string;
  readonly textClass: string;
  readonly patternClass: string;
  readonly svgFill: string;
  readonly svgStroke: string;
  readonly svgText: string;
  readonly svgPatternId: string | null;
}

const DEFAULT_VISUAL: MarkVisual = {
  flag: 'active',
  tag: '',
  boxClass: 'border-border bg-panel',
  textClass: 'text-text',
  patternClass: '',
  svgFill: 'var(--panel)',
  svgStroke: 'var(--border-strong)',
  svgText: 'var(--text)',
  svgPatternId: null,
};

const EMPTY_VISUAL: MarkVisual = {
  flag: 'active',
  tag: '',
  boxClass: 'border-border bg-bg border-dashed',
  textClass: 'text-text-muted',
  patternClass: '',
  svgFill: 'var(--bg)',
  svgStroke: 'var(--border)',
  svgText: 'var(--text-muted)',
  svgPatternId: null,
};

/**
 * Priority order strictly for visual display when multiple independent
 * boolean mark flags are active on the same slot or node.
 */
const FLAG_PRIORITY: readonly MarkFlag[] = [
  'error',
  'swap',
  'write',
  'compare',
  'done',
  'visited',
  'active',
];

export function resolveMarkVisual(
  flags: ReadonlySet<MarkFlag> | undefined,
  occupied: boolean,
): MarkVisual {
  if (!flags || flags.size === 0) {
    return occupied ? DEFAULT_VISUAL : EMPTY_VISUAL;
  }

  let primary: MarkFlag | null = null;
  for (const f of FLAG_PRIORITY) {
    if (flags.has(f)) {
      primary = f;
      break;
    }
  }

  switch (primary) {
    case 'error':
      return {
        flag: 'error',
        tag: 'ERR',
        boxClass: 'border-error bg-error-bg',
        textClass: 'text-error',
        patternClass: 'state-pattern-swap',
        svgFill: 'var(--state-error-bg)',
        svgStroke: 'var(--state-error)',
        svgText: 'var(--state-error)',
        svgPatternId: 'pat-swap',
      };
    case 'swap':
      return {
        flag: 'swap',
        tag: 'SWP',
        boxClass: 'border-swap bg-swap-bg',
        textClass: 'text-swap',
        patternClass: 'state-pattern-swap',
        svgFill: 'var(--state-swap-bg)',
        svgStroke: 'var(--state-swap)',
        svgText: 'var(--state-swap)',
        svgPatternId: 'pat-swap',
      };
    case 'write':
      return {
        flag: 'write',
        tag: 'WRT',
        boxClass: 'border-swap bg-swap-bg',
        textClass: 'text-swap',
        patternClass: 'state-pattern-swap',
        svgFill: 'var(--state-swap-bg)',
        svgStroke: 'var(--state-swap)',
        svgText: 'var(--state-swap)',
        svgPatternId: 'pat-swap',
      };
    case 'compare':
      return {
        flag: 'compare',
        tag: 'CMP',
        boxClass: 'border-compare bg-compare-bg',
        textClass: 'text-compare',
        patternClass: 'state-pattern-compare',
        svgFill: 'var(--state-compare-bg)',
        svgStroke: 'var(--state-compare)',
        svgText: 'var(--state-compare)',
        svgPatternId: 'pat-compare',
      };
    case 'done':
      return {
        flag: 'done',
        tag: 'HIT',
        boxClass: 'border-done bg-done-bg',
        textClass: 'text-done',
        patternClass: 'state-pattern-done',
        svgFill: 'var(--state-done-bg)',
        svgStroke: 'var(--state-done)',
        svgText: 'var(--state-done)',
        svgPatternId: 'pat-done',
      };
    case 'visited':
      return {
        flag: 'visited',
        tag: 'VIS',
        boxClass: 'border-visited bg-visited-bg',
        textClass: 'text-visited',
        patternClass: 'state-pattern-visited',
        svgFill: 'var(--state-visited-bg)',
        svgStroke: 'var(--state-visited)',
        svgText: 'var(--state-visited)',
        svgPatternId: 'pat-visited',
      };
    default:
      return occupied ? DEFAULT_VISUAL : EMPTY_VISUAL;
  }
}
