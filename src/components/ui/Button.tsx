import { forwardRef, type ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-fg border border-primary hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed',
  secondary:
    'bg-bg text-text border border-border hover:bg-surface-elevated hover:border-border-strong disabled:opacity-45 disabled:cursor-not-allowed',
  ghost:
    'bg-transparent text-text-muted border border-transparent hover:text-text hover:bg-surface-elevated disabled:opacity-45 disabled:cursor-not-allowed',
  icon:
    'bg-bg text-text-muted border border-border hover:text-text hover:bg-surface-elevated hover:border-border-strong disabled:opacity-45 disabled:cursor-not-allowed',
};

const SIZE_CLASSES: Record<ButtonVariant, Record<ButtonSize, string>> = {
  primary: {
    sm: 'h-7 px-2.5 text-[12px] font-medium gap-1.5',
    md: 'h-8 px-3 text-[12px] font-medium gap-1.5',
  },
  secondary: {
    sm: 'h-7 px-2.5 text-[12px] font-medium gap-1.5',
    md: 'h-8 px-3 text-[12px] font-medium gap-1.5',
  },
  ghost: {
    sm: 'h-7 px-2 text-[12px] font-medium gap-1.5',
    md: 'h-8 px-2.5 text-[12px] font-medium gap-1.5',
  },
  icon: {
    sm: 'h-7 w-7 p-0',
    md: 'h-8 w-8 p-0',
  },
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { variant = 'secondary', size = 'sm', type = 'button', className = '', ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        className={`inline-flex shrink-0 items-center justify-center rounded-[6px] whitespace-nowrap transition-colors duration-100 ease-out cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[variant][size]} ${className}`}
        {...props}
      />
    );
  },
);
