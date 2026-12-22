import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { useId } from 'react'
import { Link } from 'react-router-dom'

import { IconAlert, IconCheck, IconChevronRight, IconInfo, IconRefresh, IconTrash } from '@/components/icons'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'destructive'
type Size = 'sm' | 'md' | 'lg'
const variants: Record<Variant, string> = {
  // disabled is a clear "not yet" (neutral fill, readable text), never a washed-out primary
  primary:
    'bg-coat text-on-coat hover:bg-coat-hover disabled:border disabled:border-line disabled:bg-line-soft disabled:text-muted',
  secondary: 'border border-line bg-surface text-ink hover:border-field hover:bg-paper disabled:opacity-55',
  ghost: 'text-ink hover:bg-line-soft disabled:opacity-55',
  danger: 'border border-danger-line bg-surface text-danger hover:bg-danger-soft disabled:opacity-55',
  destructive: 'bg-danger text-on-coat hover:bg-danger/90 disabled:opacity-55',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-5 text-base',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat disabled:cursor-not-allowed ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {loading ? <Spinner className="size-4" /> : icon}
      {children}
    </button>
  )
}

/** Shared look of every text-like control (input, our Select trigger, date field). */
export const FIELD =
  'h-10 w-full rounded-md border border-field bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger disabled:bg-paper disabled:text-muted'

export const LABEL = 'text-sm font-medium text-ink'

export function TextField({
  label,
  error,
  hint,
  ref,
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
  ref?: React.Ref<HTMLInputElement>
}) {
  const id = useId()
  const errId = `${id}-err`
  const hintId = `${id}-hint`
  const describedBy = [error && errId, hint && hintId].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${FIELD} ${className}`}
        {...rest}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

type Tone = 'danger' | 'warn' | 'ok' | 'info'
const alertTones: Record<Tone, string> = {
  danger: 'border-danger-line bg-danger-soft text-danger',
  warn: 'border-warn-line bg-warn-soft text-warn',
  ok: 'border-ok/30 bg-ok-soft text-ok',
  info: 'border-coat-tint bg-coat-soft text-coat-strong',
}
const alertIcons: Record<Tone, ReactNode> = {
  danger: <IconAlert size={16} className="mt-0.5" />,
  warn: <IconAlert size={16} className="mt-0.5" />,
  ok: <IconCheck size={16} className="mt-0.5" />,
  info: <IconInfo size={16} className="mt-0.5" />,
}

/** Inline message. "danger" is announced (role=alert); the others are polite status text. */
export function Alert({ children, tone = 'danger' }: { children: ReactNode; tone?: Tone }) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${alertTones[tone]}`}
    >
      {alertIcons[tone]}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function Spinner({ className = 'size-6' }: { className?: string }) {
  return (
    <svg className={`animate-spin text-current ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

/** Suspense fallback inside a layout: announced to screen readers. */
export function PageSpinner({ label = 'Yuklanmoqda…', compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div className={`flex items-center justify-center gap-3 text-muted ${compact ? 'py-4' : 'py-16'}`} role="status">
      <Spinner />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function FullPageSpinner({ label = 'Yuklanmoqda…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center gap-3 text-muted" role="status">
      <Spinner />
      <span>{label}</span>
    </div>
  )
}

/** Placeholder rows while a table loads: keeps the layout still (no jump when data arrives). */
export function SkeletonRows({ rows = 5, label = 'Yuklanmoqda…' }: { rows?: number; label?: string }) {
  return (
    <div role="status" className="flex flex-col divide-y divide-line-soft rounded-lg border border-line bg-surface">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5" aria-hidden="true">
          <div className="h-3 w-1/4 animate-pulse rounded-full bg-line-soft" />
          <div className="h-3 w-1/3 animate-pulse rounded-full bg-line-soft" />
          <div className="ml-auto h-3 w-20 animate-pulse rounded-full bg-line-soft" />
        </div>
      ))}
    </div>
  )
}

/** A white panel: the one container style (8 px radius, hairline border, no shadow). */
export function Card({
  children,
  className = '',
  as: As = 'section',
  ...rest
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article' | 'aside' | 'form'
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={`rounded-lg border border-line bg-surface shadow-card ${className}`} {...rest}>
      {children}
    </As>
  )
}

/** Card heading row: title on the left, optional actions on the right. */
export function CardHeader({ title, id, actions, icon }: { title: ReactNode; id?: string; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-line-soft px-4 py-3">
      {icon && <span className="text-muted">{icon}</span>}
      <h2 id={id} className="text-sm font-semibold text-ink">
        {title}
      </h2>
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export interface Crumb {
  label: string
  to?: string
}

/** Every page starts the same way: breadcrumb (optional), title, one line of context, actions on the right. */
export function PageHeader({
  title,
  subtitle,
  crumbs,
  actions,
  titleId,
}: {
  title: ReactNode
  subtitle?: ReactNode
  crumbs?: Crumb[]
  actions?: ReactNode
  titleId?: string
}) {
  return (
    <header className="flex flex-col gap-1">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Sahifa yo'li">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-muted">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                {i > 0 && <IconChevronRight size={14} />}
                {c.to ? (
                  <Link to={c.to} className="rounded-sm hover:text-ink hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-ink">
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 id={titleId} className="text-xl font-bold tracking-tight text-ink">
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

/** Nothing to show yet: an icon, what it means, and (optionally) the next step. */
export function EmptyState({
  icon,
  title,
  hint,
  action,
  compact = false,
}: {
  icon?: ReactNode
  title: string
  hint?: ReactNode
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-surface text-center ${compact ? 'px-4 py-6' : 'px-6 py-12'}`}
    >
      {icon && (
        <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-coat-soft text-coat">{icon}</span>
      )}
      <p className="text-sm font-medium text-ink">{title}</p>
      {hint && <p className="max-w-sm text-xs text-muted">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/** A failed load: the server's message and a retry (never a silent empty table). */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-2 rounded-lg border border-danger-line bg-danger-soft px-6 py-8 text-center"
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-surface text-danger">
        <IconAlert size={20} />
      </span>
      <p className="text-sm font-medium text-danger">Ma'lumot yuklanmadi</p>
      <p className="max-w-md text-xs text-ink">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<IconRefresh size={14} />} onClick={onRetry} className="mt-1">
          Qayta urinish
        </Button>
      )}
    </div>
  )
}

type BadgeTone = 'neutral' | 'coat' | 'ok' | 'warn' | 'danger' | 'muted'
const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-line-soft text-ink',
  coat: 'bg-coat-soft text-coat-strong',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  muted: 'bg-paper text-muted ring-1 ring-line ring-inset',
}
const dotTones: Record<BadgeTone, string> = {
  neutral: 'bg-muted',
  coat: 'bg-coat',
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  muted: 'bg-field',
}

/** Status label: a coloured dot + text (colour is never the only signal). `dot={false}`: the text has its own icon. */
export function Badge({ tone = 'neutral', dot = true, children }: { tone?: BadgeTone; dot?: boolean; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap ${badgeTones[tone]}`}
    >
      {dot && <span className={`size-1.5 rounded-full ${dotTones[tone]}`} aria-hidden="true" />}
      {children}
    </span>
  )
}
export type { BadgeTone }

/** A long sum in a narrow card: the unit may go to the next line, the number itself never breaks. */
const looseUnit = (v: ReactNode) => (typeof v === 'string' ? v.replace(/\u00a0(?=so'm$)/, ' ') : v)

/** One KPI figure: label, the number, an optional line under it. With `to` the whole card opens that page
 * (the only element that grows and tints on hover; table rows never do). */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'coat',
  to,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: 'coat' | 'ok' | 'warn' | 'danger'
  to?: string
}) {
  const iconTone = {
    coat: 'bg-coat-soft text-coat',
    ok: 'bg-ok-soft text-ok',
    warn: 'bg-warn-soft text-warn',
    danger: 'bg-danger-soft text-danger',
  }[tone]
  const body = (
    <>
      {icon && <span className={`flex size-10 items-center justify-center rounded-md ${iconTone}`}>{icon}</span>}
      <div className="min-w-0">
        <dt className="text-xs font-semibold tracking-[0.1em] text-muted uppercase">{label}</dt>
        <dd className="mt-2 text-lg font-bold tracking-tight break-words tabular-nums text-ink 2xl:text-xl">
          {looseUnit(value)}
          {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
        </dd>
      </div>
    </>
  )
  const box = 'flex animate-rise items-start gap-3 rounded-lg border border-line bg-surface px-5 py-5 shadow-card'
  if (!to) return <div className={box}>{body}</div>
  // a stretched link keeps the <dt>/<dd> pair inside a plain <div> (valid <dl>), the whole card is the click target
  return (
    <div
      className={`group/kpi relative ${box} transition-[transform,box-shadow,background-color,border-color] duration-200 hover:scale-[1.02] hover:border-coat-tint hover:bg-coat-soft/40 hover:shadow-hover has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-coat motion-reduce:hover:scale-100`}
    >
      {body}
      <Link to={to} aria-label={label} className="absolute inset-0 rounded-lg focus-visible:outline-none" />
    </div>
  )
}

export function TextAreaField({
  label,
  error,
  hint,
  className = '',
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        className={`${FIELD.replace('h-10', 'min-h-20')} py-2 ${className}`}
        {...rest}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** A labelled checkbox (the label is the click target). */
export function Checkbox({
  label,
  hint,
  className = '',
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode; hint?: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-2.5 text-sm text-ink ${className}`}>
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-coat" {...rest} />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  )
}

/** Read-only "label: value" rows on detail pages. */
export function DefinitionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
      {items.map((i) => (
        <div key={i.label} className="contents">
          <dt className="text-muted">{i.label}</dt>
          <dd className="min-w-0 text-ink">{i.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The one delete / remove icon button: solid red everywhere (aria-label is required: it has no text). */
export function DeleteButton({
  'aria-label': ariaLabel,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string }) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-danger text-on-coat transition-colors hover:bg-danger/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...rest}
    >
      <IconTrash size={16} />
    </button>
  )
}
