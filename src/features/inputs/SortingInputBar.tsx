'use client';

import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Check, Share2, Shuffle } from 'lucide-react';
import type { PivotStrategy, SortingPreset } from '@/algorithms/sorting/types';
import { Button } from '@/components/ui/Button';
import { encodeShareHash } from './shareUrl';

export interface SortingInputValues {
  preset: SortingPreset;
  size: number;
  seed: number;
  customValues: number[];
  pivotStrategy: PivotStrategy;
}

export interface SortingInputBarProps {
  algorithmId: string;
  maxElementsUi: number;
  requireIntegers?: boolean;
  maxRange?: number;
  hasPivotSelect?: boolean;
  current: SortingInputValues;
  onApply: (next: SortingInputValues) => void;
  onRandomize: () => void;
}

export function parseCustomArray(
  raw: string,
  maxElements: number,
  options?: { requireIntegers?: boolean; maxRange?: number },
): { ok: true; values: number[] } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { ok: true, values: [] };
  }
  const parts = trimmed.split(/[\s,]+/).filter(Boolean);
  if (parts.length > maxElements) {
    return {
      ok: false,
      error: `Too many elements (${parts.length}). This algorithm supports up to ${maxElements.toLocaleString()} elements.`,
    };
  }
  const values: number[] = [];
  let minVal = Number.POSITIVE_INFINITY;
  let maxVal = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < parts.length; i++) {
    const token = parts[i];
    if (!token) continue;
    const num = Number(token);
    if (!Number.isFinite(num)) {
      return {
        ok: false,
        error: `Invalid number "${token}" at position ${i}. Use comma- or space-separated numbers.`,
      };
    }
    if (options?.requireIntegers && !Number.isInteger(num)) {
      return {
        ok: false,
        error: `Counting Sort requires integers; "${token}" at position ${i} is not an integer.`,
      };
    }
    if (Math.abs(num) > 10_000) {
      return {
        ok: false,
        error: `Value ${num} is out of range. Enter values between -10,000 and 10,000.`,
      };
    }
    if (num < minVal) minVal = num;
    if (num > maxVal) maxVal = num;
    values.push(num);
  }

  if (options?.maxRange !== undefined && values.length > 0 && maxVal - minVal > options.maxRange) {
    return {
      ok: false,
      error: `Value range (${maxVal - minVal}) exceeds the maximum allowed range of ${options.maxRange.toLocaleString()}.`,
    };
  }

  return { ok: true, values };
}

export function validateSizeInput(
  rawSize: string,
  maxElements: number,
): { ok: true; size: number } | { ok: false; error: string } {
  const schema = z
    .string()
    .trim()
    .regex(/^\d+$/, 'Size must be a whole number.')
    .transform((v) => Number(v))
    .refine((n) => n >= 0 && n <= maxElements, {
      message: `Size must be between 0 and ${maxElements.toLocaleString()}.`,
    });

  const result = schema.safeParse(rawSize);
  if (!result.success) {
    return { ok: false, error: result.error.issues[0]?.message ?? 'Invalid array size.' };
  }
  return { ok: true, size: result.data };
}

export function SortingInputBar({
  algorithmId,
  maxElementsUi,
  requireIntegers = false,
  maxRange,
  hasPivotSelect = false,
  current,
  onApply,
  onRandomize,
}: SortingInputBarProps) {
  const [preset, setPreset] = useState<SortingPreset>(current.preset);
  const [sizeText, setSizeText] = useState(String(current.size));
  const [seedText, setSeedText] = useState(String(current.seed));
  const [customText, setCustomText] = useState(current.customValues.join(', '));
  const [pivotStrategy, setPivotStrategy] = useState<PivotStrategy>(current.pivotStrategy);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<'idle' | 'copied' | 'too-large'>('idle');
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
    };
  }, []);

  const scheduleShareReset = (ms: number): void => {
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      shareTimerRef.current = null;
      setShareNote('idle');
    }, ms);
  };

  const handleApply = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setError(null);

    const parsedSeed = Number(seedText.trim());
    if (!Number.isInteger(parsedSeed) || parsedSeed < 0 || parsedSeed > 0xffffffff) {
      setError('Seed must be an integer between 0 and 4,294,967,295.');
      return;
    }

    if (preset === 'custom') {
      const parsed = parseCustomArray(customText, maxElementsUi, {
        requireIntegers,
        maxRange,
      });
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      onApply({
        preset: 'custom',
        size: parsed.values.length,
        seed: parsedSeed,
        customValues: parsed.values,
        pivotStrategy,
      });
      return;
    }

    const parsedSize = validateSizeInput(sizeText, maxElementsUi);
    if (!parsedSize.ok) {
      setError(parsedSize.error);
      return;
    }

    onApply({
      preset,
      size: parsedSize.size,
      seed: parsedSeed,
      customValues: [],
      pivotStrategy,
    });
  };

  const handleShare = async (): Promise<void> => {
    const encoded = encodeShareHash({
      algo: algorithmId,
      preset: current.preset,
      size: current.size,
      seed: current.seed,
      pivotStrategy: hasPivotSelect ? current.pivotStrategy : undefined,
      custom: current.customValues,
    });
    if (encoded.tooLarge || !encoded.hash) {
      setShareNote('too-large');
      scheduleShareReset(3000);
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}${encoded.hash}`;
    window.history.replaceState(null, '', encoded.hash);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard may be unavailable outside HTTPS/user focus.
    }
    setShareNote('copied');
    scheduleShareReset(2000);
  };

  return (
    <div className="border-b border-border bg-panel px-3 py-2 sm:px-4">
      <form
        onSubmit={handleApply}
        className="flex flex-wrap items-center gap-2"
        noValidate
        data-testid="sorting-input-form"
      >
        <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
          <span className="font-mono text-[11px] uppercase">Input</span>
          <select
            value={preset}
            onChange={(event) => {
              const nextPreset = event.target.value as SortingPreset;
              setPreset(nextPreset);
              setError(null);
            }}
            aria-label="Input distribution preset"
            data-testid="input-preset"
            className="h-7 rounded-[6px] border border-border bg-bg px-2 text-[12px] text-text focus:border-border-strong focus:outline-none"
          >
            <option value="random">Random</option>
            <option value="nearly-sorted">Nearly sorted</option>
            <option value="reversed">Reversed</option>
            <option value="many-duplicates">Many duplicates</option>
            <option value="custom">Custom array</option>
          </select>
        </label>

        {hasPivotSelect && (
          <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
            <span className="font-mono text-[11px]">pivot=</span>
            <select
              value={pivotStrategy}
              onChange={(event) => {
                const nextPivot = event.target.value as PivotStrategy;
                setPivotStrategy(nextPivot);
                setError(null);
              }}
              aria-label="Quick Sort pivot strategy"
              data-testid="input-pivot"
              className="h-7 rounded-[6px] border border-border bg-bg px-2 text-[12px] text-text focus:border-border-strong focus:outline-none"
            >
              <option value="random">Random</option>
              <option value="last">Last element</option>
              <option value="median-of-three">Median of three</option>
            </select>
          </label>
        )}

        {preset !== 'custom' ? (
          <>
            <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
              <span className="font-mono text-[11px]">n=</span>
              <input
                type="text"
                inputMode="numeric"
                value={sizeText}
                onChange={(event) => setSizeText(event.target.value)}
                aria-label="Array size"
                data-testid="input-size"
                className="h-7 w-16 rounded-[6px] border border-border bg-bg px-2 font-mono text-[12px] tabular-nums text-text focus:border-border-strong focus:outline-none"
              />
            </label>

            <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
              <span className="font-mono text-[11px]">seed=</span>
              <input
                type="text"
                inputMode="numeric"
                value={seedText}
                onChange={(event) => setSeedText(event.target.value)}
                aria-label="Random seed"
                data-testid="input-seed"
                className="h-7 w-24 rounded-[6px] border border-border bg-bg px-2 font-mono text-[12px] tabular-nums text-text focus:border-border-strong focus:outline-none"
              />
            </label>
          </>
        ) : (
          <label className="flex min-w-[200px] flex-1 items-center gap-1.5 text-[12px] text-text-muted">
            <span className="sr-only">Custom numbers</span>
            <input
              type="text"
              value={customText}
              onChange={(event) => setCustomText(event.target.value)}
              placeholder={
                requireIntegers
                  ? 'e.g. 4, -2, 4, 0, 7 (integers, range ≤ 1,000)'
                  : 'e.g. 42, -5, 19, 19, 0, 7 (empty allowed)'
              }
              aria-label="Custom array values"
              data-testid="input-custom"
              className="h-7 min-w-0 flex-1 rounded-[6px] border border-border bg-bg px-2 font-mono text-[12px] tabular-nums text-text placeholder:text-text-muted focus:border-border-strong focus:outline-none"
            />
          </label>
        )}

        <Button type="submit" variant="primary" size="sm" data-testid="btn-apply-input">
          Apply
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setError(null);
            onRandomize();
          }}
          data-testid="btn-randomize"
        >
          <Shuffle className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
          <span>Randomize</span>
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void handleShare();
          }}
          aria-label="Share run URL"
          data-testid="btn-share"
        >
          {shareNote === 'copied' ? (
            <>
              <Check className="h-3.5 w-3.5 stroke-[1.75] text-done" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
              <span>Share</span>
            </>
          )}
        </Button>
      </form>

      {error && (
        <p
          role="alert"
          data-testid="input-error"
          className="mt-2 rounded-[4px] border border-error-border bg-error-bg px-2.5 py-1.5 font-mono text-[11px] text-error"
        >
          {error}
        </p>
      )}

      {shareNote === 'too-large' && (
        <p
          role="status"
          className="mt-2 rounded-[4px] border border-compare-border bg-compare-bg px-2.5 py-1.5 font-mono text-[11px] text-compare"
        >
          Input exceeds the 2 KB URL hash limit — shorten the array to share via link.
        </p>
      )}
    </div>
  );
}
