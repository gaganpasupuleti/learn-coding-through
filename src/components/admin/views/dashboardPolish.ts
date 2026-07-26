/** Shared tokens for the admin operations dashboard — white cards, thin borders. */
export const reportCanvasClass =
  'rounded-md border border-slate-200/70 bg-slate-50/70 p-2 dark:border-border dark:bg-muted/25'

export const vizTileClass =
  'rounded-lg border border-slate-200/80 bg-white shadow-none ring-0 transition-colors duration-150 dark:border-border dark:bg-card'

export const vizTileInteractiveClass =
  `${vizTileClass} hover:border-primary/30 hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-1 dark:hover:border-primary/35 dark:hover:bg-muted/40`

/** Root wrapper for non-dashboard admin sections (Power View canvas). */
export const adminSectionRootClass = `${reportCanvasClass} flex min-h-0 flex-1 flex-col gap-2 overflow-hidden`

/** Slim header strip above panes (title, counts, actions). */
export const adminToolbarClass = `${vizTileClass} flex shrink-0 flex-wrap items-center justify-between gap-2 px-2.5 py-2`

/** Card pane: column with optional header + scroll body. */
export const adminPaneCardClass = `${vizTileClass} flex min-h-0 min-w-0 flex-col overflow-hidden`

export const adminPaneHeaderClass =
  'shrink-0 border-b border-slate-200/80 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:border-border dark:text-muted-foreground'

/** Scrollable body inside a pane (flex child). */
export const adminPaneScrollBodyClass = 'min-h-0 flex-1 overflow-auto p-2'

export const sectionLabelClass =
  'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-muted-foreground'
