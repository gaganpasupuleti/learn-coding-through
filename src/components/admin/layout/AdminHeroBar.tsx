import { ArrowClockwise, MagnifyingGlass } from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AuthUser } from '@/lib/auth'

import { sectionMeta } from '../sectionMeta'
import type { AdminSection } from '../types'

export interface AdminHeroBarProps {
  user: AuthUser
  section: AdminSection
  /** @deprecated Always renders the compact workspace header. Kept for callers. */
  compact?: boolean
  isLoading: boolean
  search: string
  onSearchChange: (value: string) => void
  onRefresh: () => void | Promise<void>
  onOpenCommand: () => void
}

export function AdminHeroBar({
  user: _user,
  section,
  compact: _compact = false,
  isLoading,
  search,
  onSearchChange,
  onRefresh,
  onOpenCommand,
}: AdminHeroBarProps) {
  const meta = sectionMeta[section]

  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-[#E5E7EB] bg-white dark:border-border dark:bg-background">
      <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-2.5 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3 md:px-4">
        <div className="min-w-0 sm:max-w-[16rem] md:max-w-xs lg:max-w-sm">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-[#2563EB] dark:text-primary [&_svg]:size-[18px]" aria-hidden>
              {meta.icon}
            </span>
            <h1 className="truncate text-sm font-semibold tracking-tight text-[#111827] md:text-base dark:text-foreground">
              {meta.title}
            </h1>
          </div>
          <p className="mt-0.5 truncate text-xs text-[#6B7280] dark:text-muted-foreground">
            {meta.description}
          </p>
        </div>

        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] dark:text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void onRefresh()
            }}
            placeholder={meta.searchPlaceholder}
            aria-label={meta.searchLabel}
            className="h-8 rounded-md border-[#E5E7EB] bg-white pl-8 text-xs text-[#111827] shadow-none placeholder:text-[#6B7280] focus-visible:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB]/25 dark:border-border dark:bg-background dark:text-foreground dark:placeholder:text-muted-foreground"
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:ml-auto">
          <Button
            type="button"
            size="sm"
            className="h-8 rounded-md bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            onClick={() => void onRefresh()}
            disabled={isLoading}
          >
            <ArrowClockwise size={14} className="mr-1" weight="bold" />
            {isLoading ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-md border-[#E5E7EB] px-2.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] dark:border-border dark:text-foreground dark:hover:bg-muted/40"
            onClick={onOpenCommand}
            aria-label="Open command palette"
          >
            ⌘K
          </Button>
        </div>
      </div>
    </header>
  )
}
