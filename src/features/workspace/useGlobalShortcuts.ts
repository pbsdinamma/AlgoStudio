'use client';

import { useEffect } from 'react';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return target.closest('[contenteditable="true"]') !== null;
}

export interface GlobalShortcutHandlers {
  onOpenCommandPalette: () => void;
  onCloseTransient?: () => void;
}

export function useGlobalShortcuts(handlers: GlobalShortcutHandlers): void {
  const { onOpenCommandPalette, onCloseTransient } = handlers;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenCommandPalette();
        return;
      }

      if (event.key === 'Escape' && onCloseTransient) {
        onCloseTransient();
        return;
      }

      if (isEditableTarget(event.target)) {
        return;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenCommandPalette, onCloseTransient]);
}
