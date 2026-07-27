import type { ButtonHTMLAttributes, ReactNode } from 'react'

import {
  CQ_BODY,
  CQ_CANVAS,
  CQ_CARD,
  CQ_CARD_BODY,
  CQ_FOCUS,
  CQ_META,
  CQ_PAGE_CONTAINER,
  CQ_PAGE_PAD,
  CQ_PAGE_TITLE,
  CQ_RADIUS,
  CQ_SECTION_SUB,
} from '@/components/student-dashboard/cq/cqTheme'
import { cn } from '@/lib/utils'

type FrameProps = {
  children: ReactNode
  className?: string
  /** Wider workbench pages (resume builder, practice) can opt out of the max-width cap. */
  wide?: boolean
  /** Fill shell main without page pad (engine / iframe workspaces). */
  flush?: boolean
}

/**
 * Shared student content frame: fluid padding + centered max-width on large screens.
 * Does not change page business logic — layout only.
 */
export function StudentPageFrame({ children, className, wide = false, flush = false }: FrameProps) {
  if (flush) {
    return <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', CQ_CANVAS, className)}>{children}</div>
  }
  return (
    <div className={cn(CQ_CANVAS, 'min-h-full min-w-0 flex-1', className)}>
      <div
        className={cn(
          CQ_PAGE_PAD,
          wide ? 'mx-auto w-full min-w-0 max-w-[1600px] box-border' : CQ_PAGE_CONTAINER,
        )}
      >
        {children}
      </div>
    </div>
  )
}

type HeaderProps = {
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}

export function StudentPageHeader({ title, description, actions, className }: HeaderProps) {
  return (
    <header className={cn('mb-3 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h1 className={CQ_PAGE_TITLE}>{title}</h1>
        {description ? <p className={cn(CQ_SECTION_SUB, 'mt-1')}>{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

type StateProps = {
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function StudentEmptyState({ title, description, action, className }: StateProps) {
  return (
    <div
      className={cn(
        CQ_CARD,
        CQ_CARD_BODY,
        'flex flex-col items-start gap-2 text-left',
        className,
      )}
      role="status"
    >
      <p className="text-[14px] font-semibold text-[#111827]">{title}</p>
      {description ? <p className={CQ_BODY}>{description}</p> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  )
}

export function StudentErrorState({ title, description, action, className }: StateProps) {
  return (
    <div
      className={cn(
        CQ_CARD,
        CQ_CARD_BODY,
        'flex flex-col items-start gap-2 border-rose-200 bg-rose-50/40 text-left',
        className,
      )}
      role="alert"
    >
      <p className="text-[14px] font-semibold text-[#111827]">{title}</p>
      {description ? <p className={CQ_BODY}>{description}</p> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  )
}

export function StudentLoadingState({
  label = 'Loading…',
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      className={cn('flex min-h-[12rem] items-center justify-center', className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className={CQ_META}>{label}</p>
    </div>
  )
}

/** Lightweight surface for lists / tools — same card token as dashboard. */
export function StudentSurface({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={cn(CQ_CARD, CQ_CARD_BODY, className)}>{children}</div>
}

export function StudentPrimaryButton({
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-2 bg-[#2563EB] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50',
        CQ_RADIUS,
        CQ_FOCUS,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
