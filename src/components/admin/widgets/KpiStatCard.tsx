import type { ReactNode } from 'react'

import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function KpiStatCard({
  label,
  value,
  hint,
  icon,
  accent,
  onClick,
  className,
  compact = false,
}: {
  label: string
  value: string | number
  hint?: string
  icon?: ReactNode
  accent?: string
  onClick?: () => void
  className?: string
  compact?: boolean
}) {
  const interactive = Boolean(onClick)

  return (
    <Card
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      className={cn(
        'bg-white text-card-foreground flex items-start gap-2 border border-slate-200/80 shadow-none transition-colors duration-150 dark:border-border dark:bg-card',
        compact ? 'rounded-lg p-2.5' : 'admin-bento-tile gap-3 rounded-2xl p-6',
        interactive &&
          'group cursor-pointer hover:border-primary/35 hover:bg-slate-50/90 active:scale-[0.99] dark:hover:bg-muted/40',
        interactive &&
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1',
        accent,
        className,
      )}
      onClick={onClick}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
    >
      {icon ? (
        <div className={cn('text-slate-400 transition-colors group-hover:text-primary dark:text-muted-foreground')}>
          {icon}
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-muted-foreground', compact ? 'text-[10px] font-medium leading-tight' : 'text-xs')}>
          {label}
        </p>
        <p
          className={cn(
            'font-semibold tracking-tight text-slate-900 tabular-nums dark:text-foreground',
            compact ? 'mt-0.5 text-base leading-tight' : 'mt-0.5 text-2xl font-bold',
          )}
        >
          {value}
        </p>
        {hint ? (
          <p className="mt-0.5 truncate text-[10px] leading-snug text-slate-500 dark:text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    </Card>
  )
}
