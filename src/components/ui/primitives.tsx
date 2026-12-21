import React from 'react';
import { ChevronDown } from 'lucide-react';
import { buttonClasses, cn, type ButtonSize, type ButtonVariant } from './styles';

/* ---------------------------------------------------------
   Brand mark
--------------------------------------------------------- */
export function LeafMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--color-brand)" />
      {/* LeafSight mark: a leaf that is also an eye. Keep in step with public/favicon.svg. */}
      <path d="M8 40C17 20 39 12 56 18C51 38 31 50 8 40Z" fill="var(--color-lime)" />
      <path d="M8 40L4.5 43.5" stroke="var(--color-lime)" strokeWidth="3" strokeLinecap="round" />
      <path d="M11 38.5C24 32 38 25 52 19.5" stroke="var(--color-brand)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="32" cy="30" r="9" fill="var(--color-brand)" />
      <circle cx="32" cy="30" r="4.2" fill="var(--color-brand-ink)" />
      <circle cx="35" cy="27" r="2.2" fill="#fff" />
    </svg>
  );
}

/* ---------------------------------------------------------
   Button
--------------------------------------------------------- */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', className, type = 'button', ...props }, ref) => (
    <button ref={ref} type={type} className={buttonClasses(variant, size, className)} {...props} />
  )
);
Button.displayName = 'Button';

/* ---------------------------------------------------------
   Surfaces
--------------------------------------------------------- */
export function Card({
  className,
  children,
  as: Tag = 'div',
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: 'div' | 'section' | 'article' }) {
  return (
    <Tag className={cn('bg-surface border border-line rounded-3xl', className)} {...props}>
      {children}
    </Tag>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-4 mb-8', className)}>
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <Eyebrow className="mb-2">{eyebrow}</Eyebrow>}
        <h1 className="text-[28px] sm:text-[34px] leading-[1.1] font-bold text-ink">{title}</h1>
        {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3', className)}>
      {children}
    </p>
  );
}

export function SectionTitle({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-end justify-between gap-3 mb-4', className)}>
      <div>
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        {subtitle && <p className="text-sm text-ink-2 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ---------------------------------------------------------
   Status pill
--------------------------------------------------------- */
export type Tone = 'neutral' | 'brand' | 'warn' | 'danger' | 'info';

const toneClasses: Record<Tone, string> = {
  neutral: 'bg-subtle text-ink-2',
  brand: 'bg-brand-soft text-brand-ink',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

const dotClasses: Record<Tone, string> = {
  neutral: 'bg-ink-3',
  brand: 'bg-brand',
  warn: 'bg-warn',
  danger: 'bg-danger',
  info: 'bg-info',
};

export function Pill({
  tone = 'neutral',
  dot = false,
  children,
  className,
}: {
  tone?: Tone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap',
        toneClasses[tone],
        className
      )}
    >
      {dot && <span className={cn('w-1.5 h-1.5 rounded-full', dotClasses[tone])} />}
      {children}
    </span>
  );
}

export function Notice({
  tone = 'neutral',
  icon: Icon,
  title,
  children,
  className,
}: {
  tone?: Tone;
  icon?: React.ComponentType<{ className?: string }>;
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl p-4 text-sm leading-relaxed', toneClasses[tone], className)}>
      {Icon && <Icon className="w-[18px] h-[18px] shrink-0 mt-0.5" />}
      <div className="min-w-0">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        {children && <div className="opacity-90">{children}</div>}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   Disclosure (native <details> for accessibility)
--------------------------------------------------------- */
export function Disclosure({
  title,
  subtitle,
  icon: Icon,
  children,
  defaultOpen = false,
  onToggle,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  defaultOpen?: boolean;
  /** Called with the new open state whenever the user opens or closes the panel. */
  onToggle?: (open: boolean) => void;
  className?: string;
}) {
  return (
    <details
      open={defaultOpen}
      onToggle={onToggle ? (e) => onToggle((e.currentTarget as HTMLDetailsElement).open) : undefined}
      className={cn('group bg-surface border border-line rounded-3xl overflow-hidden', className)}>
      <summary className="flex items-center gap-3 px-5 sm:px-6 py-4 cursor-pointer list-none select-none hover:bg-subtle/50 transition-colors [&::-webkit-details-marker]:hidden">
        {Icon && (
          <span className="w-9 h-9 rounded-xl bg-subtle text-ink-2 flex items-center justify-center shrink-0">
            <Icon className="w-[18px] h-[18px]" />
          </span>
        )}
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-ink text-[15px]">{title}</span>
          {subtitle && <span className="block text-xs text-ink-3 mt-0.5">{subtitle}</span>}
        </span>
        <ChevronDown className="w-5 h-5 text-ink-3 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-line">{children}</div>
    </details>
  );
}

/* ---------------------------------------------------------
   Image with graceful fallback (remote thumbnails can 404)
--------------------------------------------------------- */
export function Thumb({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const [failed, setFailed] = React.useState(!src);
  React.useEffect(() => setFailed(!src), [src]);
  if (failed) {
    return (
      <div className={cn('bg-brand-soft flex items-center justify-center', className)} aria-label={alt} role="img">
        <LeafMark size={20} className="opacity-70" />
      </div>
    );
  }
  return <img src={src} alt={alt} className={cn('object-cover', className)} onError={() => setFailed(true)} loading="lazy" />;
}
