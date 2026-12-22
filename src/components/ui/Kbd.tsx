import type { ReactNode } from 'react';

export interface KbdProps {
  children: ReactNode;
  className?: string;
}

export function Kbd({ children, className = '' }: KbdProps) {
  return (
    <kbd
      className={`inline-flex items-center rounded-[4px] border border-border bg-bg px-1 py-0.5 font-mono text-[11px] leading-none text-text-muted ${className}`}
    >
      {children}
    </kbd>
  );
}
