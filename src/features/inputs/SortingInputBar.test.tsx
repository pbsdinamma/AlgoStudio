import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  SortingInputBar,
  parseCustomArray,
  validateSizeInput,
} from '@/features/inputs/SortingInputBar';

describe('SortingInputBar validation', () => {
  it('validates custom arrays including empty, single, negatives, duplicates, and cap', () => {
    expect(parseCustomArray('   ', 100)).toEqual({ ok: true, values: [] });
    expect(parseCustomArray('42', 100)).toEqual({ ok: true, values: [42] });
    expect(parseCustomArray('-5, 10, 10, 0 3', 100)).toEqual({
      ok: true,
      values: [-5, 10, 10, 0, 3],
    });
    expect(parseCustomArray('1, abc, 3', 100).ok).toBe(false);
    expect(parseCustomArray('1, 2.5, 3', 100, { requireIntegers: true }).ok).toBe(false);
    expect(parseCustomArray('0, 1001', 100, { requireIntegers: true, maxRange: 1000 }).ok).toBe(false);
    expect(parseCustomArray('-500, 500', 100, { requireIntegers: true, maxRange: 1000 }).ok).toBe(true);
    expect(parseCustomArray(Array(101).fill('1').join(','), 100).ok).toBe(false);
    expect(validateSizeInput('101', 100).ok).toBe(false);
    expect(validateSizeInput('-1', 100).ok).toBe(false);
    expect(validateSizeInput('0', 100)).toEqual({ ok: true, size: 0 });
  });

  it('shows inline error on invalid size and calls onApply on valid custom input', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();

    render(
      <SortingInputBar
        algorithmId="bubble-sort"
        maxElementsUi={100}
        current={{ preset: 'random', size: 24, seed: 42, customValues: [], pivotStrategy: 'random' }}
        onApply={onApply}
        onRandomize={vi.fn()}
      />,
    );

    const sizeInput = screen.getByTestId('input-size');
    await user.clear(sizeInput);
    await user.type(sizeInput, '150');
    await user.click(screen.getByTestId('btn-apply-input'));

    expect(screen.getByTestId('input-error')).toHaveTextContent(/0 and 100/i);
    expect(onApply).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByTestId('input-preset'), 'custom');
    await user.type(screen.getByTestId('input-custom'), '5, -2, 5, 1');
    await user.click(screen.getByTestId('btn-apply-input'));

    expect(onApply).toHaveBeenCalledWith({
      preset: 'custom',
      size: 4,
      seed: 42,
      customValues: [5, -2, 5, 1],
      pivotStrategy: 'random',
    });
  });
});
