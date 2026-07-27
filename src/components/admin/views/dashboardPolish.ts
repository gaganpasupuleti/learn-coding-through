/**
 * Shared faculty-admin product chrome — cool utilitarian SaaS tokens.
 * Canvas #F4F5F7 (shell), text #111827 / #4B5563 / #6B7280, border #E5E7EB,
 * accent #2563EB, nav #0A1020, radius 8px.
 */

export const ADMIN_PRODUCT = {
  canvas: '#F4F5F7',
  text: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  border: '#E5E7EB',
  accent: '#2563EB',
  nav: '#0A1020',
  radius: '8px',
} as const

/** Shared tokens for the admin operations dashboard — white cards, thin borders. */
export const reportCanvasClass =
  'rounded-[8px] border border-[#E5E7EB] bg-[#F4F5F7]/70 p-2 dark:border-border dark:bg-muted/25'

export const vizTileClass =
  'rounded-[8px] border border-[#E5E7EB] bg-white shadow-none ring-0 transition-colors duration-150 dark:border-border dark:bg-card'

export const vizTileInteractiveClass =
  `${vizTileClass} hover:border-[#2563EB]/30 hover:bg-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 focus-visible:ring-offset-1 dark:hover:border-primary/35 dark:hover:bg-muted/40`

/** Root wrapper for non-dashboard admin sections. */
export const adminSectionRootClass = `${reportCanvasClass} flex min-h-0 flex-1 flex-col gap-2 overflow-hidden`

/** Slim header strip above panes (title, counts, actions). */
export const adminToolbarClass = `${vizTileClass} flex shrink-0 flex-wrap items-center justify-between gap-2 px-2.5 py-2`

/** Card pane: column with optional header + scroll body. */
export const adminPaneCardClass = `${vizTileClass} flex min-h-0 min-w-0 flex-col overflow-hidden`

export const adminPaneHeaderClass =
  'shrink-0 border-b border-[#E5E7EB] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6B7280] dark:border-border dark:text-muted-foreground'

/** Scrollable body inside a pane (flex child). */
export const adminPaneScrollBodyClass = 'min-h-0 flex-1 overflow-auto p-2'

export const sectionLabelClass =
  'text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280] dark:text-muted-foreground'

export const adminPageEyebrowClass =
  'text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6B7280] dark:text-muted-foreground'

export const adminPageTitleClass =
  'truncate text-sm font-semibold text-[#111827] dark:text-foreground'

export const adminPageSubtitleClass = 'text-[11px] text-[#6B7280] dark:text-muted-foreground'

export const adminCountClass = 'font-semibold tabular-nums text-[#111827] dark:text-foreground'

/** Compact in-page tab strip — scrolls horizontally on narrow viewports. */
export const adminTabStripClass =
  'mb-2 flex gap-1 overflow-x-auto border-b border-[#E5E7EB] pb-2 [scrollbar-width:thin] dark:border-border'

export const adminTabButtonClass =
  'shrink-0 snap-start rounded-[8px] px-3 py-1.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#2563EB]/40'

export const adminTabButtonActiveClass = 'bg-[#0A1020] text-white'

export const adminTabButtonIdleClass =
  'bg-white text-[#4B5563] hover:bg-[#F4F5F7] hover:text-[#111827] dark:bg-card dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground'

/** Preview pane — visually distinct from commit / write surfaces. */
export const adminPreviewPanelClass =
  'rounded-[8px] border border-[#2563EB]/25 bg-[#EFF6FF] px-2.5 py-2 dark:border-primary/30 dark:bg-primary/10'

/** Commit / write success. */
export const adminSuccessPanelClass =
  'rounded-[8px] border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-900'

export const adminErrorPanelClass =
  'rounded-[8px] border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800'

export const adminWarningPanelClass =
  'rounded-[8px] border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-950'

export const adminEmptyPanelClass =
  'rounded-[8px] border border-dashed border-[#E5E7EB] bg-white/60 px-3 py-8 text-center text-[11px] text-[#6B7280] dark:border-border dark:bg-muted/20'

export const adminTableHeadClass =
  'border-b border-[#E5E7EB] text-[10px] uppercase tracking-[0.1em] text-[#6B7280] dark:border-border'

export const adminBatchCodeClass =
  'inline-block max-w-full break-all rounded-[6px] bg-[#F4F5F7] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#111827] dark:bg-muted dark:text-foreground'

export const adminActionLabelClass = 'h-7 px-2 text-[10px] font-medium'
