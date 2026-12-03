import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: Parameters<typeof clsx>) {
  return twMerge(clsx(inputs));
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'dark' | 'soft';
export type ButtonSize = 'sm' | 'md' | 'lg';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-strong shadow-[0_1px_0_rgb(255_255_255/0.15)_inset,0_1px_2px_rgb(14_58_36/0.25)]',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-subtle/60',
  ghost: 'text-ink-2 hover:text-ink hover:bg-subtle',
  dark: 'bg-ink text-white hover:bg-ink/90',
  soft: 'bg-brand-soft text-brand-ink hover:bg-brand-soft/70',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-[13px] gap-1.5 rounded-xl',
  md: 'h-11 px-5 text-sm gap-2 rounded-xl',
  lg: 'h-13 px-6 text-[15px] gap-2.5 rounded-2xl',
};

/** Button styling, also usable on non-button elements such as download links. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none select-none',
    buttonVariants[variant],
    buttonSizes[size],
    className
  );
}
