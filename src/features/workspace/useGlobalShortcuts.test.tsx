import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { isEditableTarget, useGlobalShortcuts } from '@/features/workspace/useGlobalShortcuts';

function TestHarness({
  onOpenCommandPalette,
  onCloseTransient,
}: {
  onOpenCommandPalette: () => void;
  onCloseTransient?: () => void;
}) {
  useGlobalShortcuts({ onOpenCommandPalette, onCloseTransient });
  return (
    <div>
      <input aria-label="text input" />
      <textarea aria-label="text area" />
      <select aria-label="select box">
        <option value="a">A</option>
      </select>
      <div contentEditable="true" suppressContentEditableWarning data-testid="editable">
        edit
      </div>
      <button type="button">plain button</button>
    </div>
  );
}

describe('useGlobalShortcuts', () => {
  it('identifies editable DOM elements accurately', () => {
    const { getByLabelText, getByTestId, getByRole } = render(
      <TestHarness onOpenCommandPalette={vi.fn()} />,
    );

    expect(isEditableTarget(getByLabelText('text input'))).toBe(true);
    expect(isEditableTarget(getByLabelText('text area'))).toBe(true);
    expect(isEditableTarget(getByLabelText('select box'))).toBe(true);
    expect(isEditableTarget(getByTestId('editable'))).toBe(true);
    expect(isEditableTarget(getByRole('button', { name: 'plain button' }))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('triggers command palette on Ctrl+K and Meta+K and prevents default', () => {
    const onOpen = vi.fn();
    render(<TestHarness onOpenCommandPalette={onOpen} />);

    const ctrlEvent = new KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(ctrlEvent);
    expect(ctrlEvent.defaultPrevented).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(1);

    const metaEvent = new KeyboardEvent('keydown', {
      key: 'K',
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(metaEvent);
    expect(metaEvent.defaultPrevented).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('calls onCloseTransient on Escape', () => {
    const onClose = vi.fn();
    render(<TestHarness onOpenCommandPalette={vi.fn()} onCloseTransient={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
