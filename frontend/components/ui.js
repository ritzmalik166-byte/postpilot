'use client';

import { Children, forwardRef, isValidElement, useRef, useState } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { X, Loader2, ChevronDown, Check, Search, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

// ---- Button ------------------------------------------------------------------

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-all active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-sm shadow-primary/25 hover:bg-primary/90',
        brand: 'bg-primary text-primary-foreground shadow-sm shadow-primary/30 hover:bg-primary/90',
        outline: 'border bg-card text-foreground shadow-card hover:bg-muted/70 hover:border-input',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: { default: 'h-9 px-3.5', sm: 'h-8 px-2.5 text-xs', lg: 'h-11 px-5 text-[15px]', icon: 'h-9 w-9' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
);

/** True when the caller set its own height (`h-8`, `size-7`, `h-auto`…): then the phone touch size must not fight it. */
const sized = (className) => typeof className === 'string' && /(^|\s)(h|size)-/.test(className);
// Below the desktop breakpoint, controls grow to a comfortable 40px touch target.
const TOUCH = { default: 'max-lg:min-h-10', sm: 'max-lg:min-h-9 max-lg:px-3 max-lg:text-[13px]', icon: 'max-lg:min-h-10 max-lg:min-w-10', lg: '' };

export const Button = forwardRef(({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp ref={ref} className={cn(buttonVariants({ variant, size }), variant !== 'link' && !sized(className) && TOUCH[size || 'default'], className)} disabled={disabled || loading} {...props}>
      {asChild ? children : <>{loading && <Loader2 className="animate-spin" />}{children}</>}
    </Comp>
  );
});
Button.displayName = 'Button';

// ---- Form fields -------------------------------------------------------------

const field = 'flex w-full rounded-lg border border-input bg-card px-3 text-sm shadow-card transition-colors placeholder:text-muted-foreground/80 hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/15 disabled:opacity-50';

export const Input = forwardRef(({ className, ...props }, ref) => <input ref={ref} className={cn(field, 'h-9', !sized(className) && 'max-lg:h-10', className)} {...props} />);
Input.displayName = 'Input';

/** A password box with an eye button to show or hide what was typed. */
export const PasswordInput = forwardRef(({ className, ...props }, ref) => {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} {...props} type={shown ? 'text' : 'password'} className={cn('pr-10', className)} />
      <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export const Textarea = forwardRef(({ className, ...props }, ref) => <textarea ref={ref} className={cn(field, 'min-h-[90px] py-2.5 leading-relaxed', className)} {...props} />);
Textarea.displayName = 'Textarea';

/** Flattens <option> children (arrays, fragments, conditionals) into [{ value, label, disabled }]. */
function readOptions(children, out = []) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === 'option') out.push({ value: String(c.props.value ?? ''), label: c.props.children, disabled: c.props.disabled });
    else readOptions(c.props.children, out);
  });
  return out;
}
const textOf = (node) => (node == null || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(textOf).join('') : isValidElement(node) ? textOf(node.props.children) : String(node));

/**
 * Custom dropdown with the same API as a native <select>: pass <option> children, `value`, and `onChange(e)`
 * that reads `e.target.value` (always a string). Long lists get a search box.
 */
export const Select = forwardRef(({ className, children, value, onChange, disabled, placeholder = 'Select…', name, id, 'aria-label': ariaLabel }, ref) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listRef = useRef(null);
  const options = readOptions(children);
  const current = String(value ?? '');
  const selected = options.find((o) => o.value === current);
  const searchable = options.length > 8;
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => textOf(o.label).toLowerCase().includes(q)) : options;

  const pick = (o) => {
    setOpen(false);
    if (o.value !== current) onChange?.({ target: { value: o.value, name } });
  };
  const move = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(listRef.current?.querySelectorAll('[role="option"]:not(:disabled)') || [])];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    items[e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length].focus();
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(''); }}>
      <PopoverPrimitive.Trigger asChild disabled={disabled}>
        <button ref={ref} id={id} type="button" role="combobox" aria-expanded={open} aria-label={ariaLabel}
          className={cn(field, 'h-9 items-center justify-between gap-2 text-left', !sized(className) && 'max-lg:h-10', 'data-[state=open]:border-primary data-[state=open]:ring-[3px] data-[state=open]:ring-primary/15', className)}>
          <span className={cn('min-w-0 truncate', !selected && 'text-muted-foreground')}>{selected ? selected.label : placeholder}</span>
          <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align="start" sideOffset={6} collisionPadding={8} onKeyDown={move}
          onOpenAutoFocus={(e) => { if (!searchable) { e.preventDefault(); (listRef.current?.querySelector('[aria-selected="true"]') || listRef.current?.querySelector('[role="option"]'))?.focus(); } }}
          className="z-50 min-w-[var(--radix-popover-trigger-width)] max-w-[min(24rem,calc(100vw-1rem))] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl outline-none dark:shadow-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          {searchable && (
            <div className="flex items-center gap-2 border-b px-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…"
                onKeyDown={(e) => { if (e.key === 'Enter' && shown.length) { e.preventDefault(); pick(shown.find((o) => !o.disabled) || shown[0]); } }}
                className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground/80" />
            </div>
          )}
          <div ref={listRef} role="listbox" className="max-h-[min(16rem,var(--radix-popover-content-available-height,16rem))] overflow-y-auto overscroll-contain p-1 scrollbar-thin">
            {shown.map((o) => {
              const active = o.value === current;
              return (
                <button key={o.value} type="button" role="option" aria-selected={active} disabled={o.disabled} onClick={() => pick(o)}
                  className={cn('flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm outline-none transition-colors hover:bg-muted focus-visible:bg-muted disabled:pointer-events-none disabled:opacity-50 max-lg:min-h-10', active && 'bg-primary/10 font-semibold text-primary hover:bg-primary/15 focus-visible:bg-primary/15')}>
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {active && <Check className="size-4 shrink-0" />}
                </button>
              );
            })}
            {!shown.length && <p className="px-2.5 py-4 text-center text-sm text-muted-foreground">No matches</p>}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
});
Select.displayName = 'Select';

export const Label = ({ className, ...props }) => <label className={cn('text-[13px] font-semibold leading-none text-foreground/90', className)} {...props} />;

export function Field({ label, hint, error, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <Label>{label}</Label>}
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

// ---- Card --------------------------------------------------------------------

export const Card = forwardRef(({ className, ...props }, ref) => <div ref={ref} className={cn('rounded-xl border bg-card text-card-foreground shadow-card', className)} {...props} />);
Card.displayName = 'Card';
export const CardHeader = ({ className, ...props }) => <div className={cn('flex flex-col gap-1 px-5 pb-3 pt-4 [&>div]:min-w-0', className)} {...props} />;
export const CardTitle = ({ className, ...props }) => <h3 className={cn('text-[15px] font-bold leading-tight', className)} {...props} />;
export const CardDescription = ({ className, ...props }) => <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
export const CardContent = ({ className, ...props }) => <div className={cn('p-5 pt-0', className)} {...props} />;

// ---- Badge -------------------------------------------------------------------

const TONES = {
  muted: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/15',
  success: 'bg-success/10 text-success ring-1 ring-inset ring-success/15',
  warning: 'bg-warning/10 text-warning ring-1 ring-inset ring-warning/20',
  destructive: 'bg-destructive/10 text-destructive ring-1 ring-inset ring-destructive/15',
  outline: 'bg-card text-muted-foreground ring-1 ring-inset ring-border',
};
export const Badge = ({ tone = 'muted', className, ...props }) => (
  <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold [&_svg]:size-3', TONES[tone], className)} {...props} />
);

export const Skeleton = ({ className }) => <div className={cn('animate-pulse rounded-lg bg-muted', className)} />;

// ---- Switch ------------------------------------------------------------------

export const Switch = ({ className, ...props }) => (
  <SwitchPrimitive.Root className={cn('peer relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors after:absolute after:-inset-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input', className)} {...props}>
    <SwitchPrimitive.Thumb className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
  </SwitchPrimitive.Root>
);

// ---- Tabs --------------------------------------------------------------------

export const Tabs = TabsPrimitive.Root;
export const TabsList = ({ className, ...props }) => <TabsPrimitive.List className={cn('flex h-10 w-full items-end gap-5 overflow-x-auto overflow-y-hidden border-b text-muted-foreground scrollbar-none', className)} {...props} />;
export const TabsTrigger = ({ className, ...props }) => (
  <TabsPrimitive.Trigger className={cn('-mb-px inline-flex h-10 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-0.5 text-sm font-semibold transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary [&_svg]:size-4', className)} {...props} />
);
export const TabsContent = ({ className, ...props }) => <TabsPrimitive.Content className={cn('mt-4 focus-visible:outline-none', className)} {...props} />;

/** Segmented control for a small set of options. */
export function Segmented({ value, onChange, options, className }) {
  return (
    <div role="group" className={cn('inline-flex max-w-full overflow-x-auto rounded-lg border bg-card p-0.5 shadow-card scrollbar-none', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-semibold transition-all max-lg:min-h-9 [&_svg]:size-4',
            value === o.value ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  );
}

// ---- Dialog ------------------------------------------------------------------

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({ className, children, title, description, side, ...props }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 dark:bg-black/70" />
      {/* Centred with `inset-0 m-auto` (no transform), so the enter animation cannot push it off-centre.
          Phones (below `sm`): a sheet that rises from the bottom edge, full width, within thumb reach. */}
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 flex flex-col border bg-card shadow-2xl focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
          side === 'right'
            ? 'inset-y-0 right-0 h-dvh w-full max-w-xl data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right max-sm:border-0'
            : 'inset-0 m-auto h-fit max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-2xl data-[state=open]:fade-in-0 sm:data-[state=open]:zoom-in-95 max-sm:bottom-0 max-sm:top-auto max-sm:m-0 max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:slide-out-to-bottom',
          className
        )}
        {...props}
      >
        {side !== 'right' && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/25 sm:hidden" />}
        <div className={cn('flex items-start justify-between gap-4 border-b px-4 py-3.5 sm:px-5 sm:py-4', side === 'right' && 'pt-[max(0.875rem,env(safe-area-inset-top))]')}>
          <div className="min-w-0">
            <DialogPrimitive.Title className="font-semibold [overflow-wrap:anywhere]">{title}</DialogPrimitive.Title>
            {description ? <DialogPrimitive.Description className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">{description}</DialogPrimitive.Description> : <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>}
          </div>
          <DialogPrimitive.Close className="-mr-1.5 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="size-4" /><span className="sr-only">Close</span></DialogPrimitive.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] scrollbar-thin sm:p-5">{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

// ---- Dropdown ----------------------------------------------------------------

export const DropdownMenu = DropdownPrimitive.Root;
export const DropdownMenuTrigger = DropdownPrimitive.Trigger;
export function DropdownMenuContent({ className, align = 'end', ...props }) {
  return (
    <DropdownPrimitive.Portal>
      <DropdownPrimitive.Content align={align} sideOffset={6} collisionPadding={8}
        className={cn('z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[12rem] max-w-[calc(100vw-1rem)] overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 dark:shadow-black/60', className)} {...props} />
    </DropdownPrimitive.Portal>
  );
}
export const DropdownMenuItem = ({ className, destructive, ...props }) => (
  <DropdownPrimitive.Item className={cn('relative flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none transition-colors focus:bg-muted data-[disabled]:pointer-events-none data-[disabled]:opacity-50 max-lg:min-h-10 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground', destructive && 'text-destructive [&_svg]:text-destructive', className)} {...props} />
);
export const DropdownMenuLabel = ({ className, ...props }) => <DropdownPrimitive.Label className={cn('px-2.5 py-1.5 text-xs font-medium text-muted-foreground', className)} {...props} />;
export const DropdownMenuSeparator = () => <DropdownPrimitive.Separator className="-mx-1 my-1 h-px bg-border" />;

// ---- Popover / Tooltip -------------------------------------------------------

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverContent = ({ className, align = 'end', ...props }) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content align={align} sideOffset={8} collisionPadding={8} className={cn('z-50 w-80 max-w-[calc(100vw-1rem)] rounded-xl border bg-popover p-0 text-popover-foreground shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 dark:shadow-black/60', className)} {...props} />
  </PopoverPrimitive.Portal>
);

export function Tip({ content, children, side = 'top' }) {
  if (!content) return children;
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content side={side} sideOffset={6} className="z-50 max-w-[min(20rem,calc(100vw-1rem))] rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background shadow-md animate-in fade-in-0 [overflow-wrap:anywhere] dark:bg-popover dark:text-popover-foreground dark:ring-1 dark:ring-border">
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

// ---- Misc --------------------------------------------------------------------

export function Avatar({ src, name = '?', className }) {
  const initials = name.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase() || '?';
  return src
    ? <img src={src} alt={name} className={cn('size-8 shrink-0 rounded-full object-cover', className)} />
    : <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-fuchsia-400 text-xs font-semibold text-white', className)}>{initials}</span>;
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/60 px-5 py-10 text-center sm:px-6 sm:py-14', className)}>
      {Icon && <div className="mb-4 rounded-full bg-accent p-3.5 text-primary ring-8 ring-accent/40"><Icon className="size-6" /></div>}
      <h3 className="font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</div>}
        <h1 className="text-xl font-extrabold leading-tight [overflow-wrap:anywhere] sm:text-[22px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
    </div>
  );
}

/** KPI tile: label, big number, coloured icon chip, optional delta / footnote. */
export function Kpi({ icon: Icon, label, value, hint, color = 'blue', className, loading }) {
  const chip = {
    blue: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    green: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    red: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    sky: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400',
    slate: 'bg-slate-500/10 text-slate-600 dark:bg-slate-400/15 dark:text-slate-300',
  }[color];
  return (
    <div className={cn('min-w-0 rounded-xl border bg-card p-3.5 shadow-card sm:p-4', className)}>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <span className="min-w-0 text-[13px] font-medium text-muted-foreground">{label}</span>
        {Icon && <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4', chip)}><Icon /></span>}
      </div>
      {loading ? <Skeleton className="mt-2 h-8 w-20" /> : <div className="tabular mt-1 truncate font-display text-2xl font-extrabold leading-none sm:text-[28px]">{value}</div>}
      {hint && <div className="mt-2 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}
