/**
 * Code Quest dashboard design tokens.
 *
 * Adapted (not imported) from the `codequest-frontend-kit` sample
 * (branch: codequest-dashboard-sample). The kit defines these as Tailwind
 * theme colors; here they are expressed as scoped arbitrary-value classes so
 * the dashboard gets the sample look WITHOUT changing the global Tailwind
 * config or the shared `dashboard-styles.ts` tokens used by frozen pages
 * (Progress, Calendar, Resume).
 *
 * Palette contract (matches kit tailwind.config.js):
 *   cream #FAF3E0 / cream-soft #FFF9EA · navy #0A1020 / navy-elevated #121A2E
 *   charcoal #111827 · slate #708090 · cta #2563EB / hover #1D4ED8
 *   progress(teal) #14B8A6 · gold #FBBF24
 *   card: yellow #F3DFA0 · pink #F5D0DE · sage #C2CDB0 · blue #B8C9E8 · lavender #DDD0F5
 */

export type CQTone = 'yellow' | 'pink' | 'sage' | 'blue' | 'lavender' | 'cream'

export const CQ_TONE_BG: Record<CQTone, string> = {
  yellow: 'bg-[#F3DFA0]',
  pink: 'bg-[#F5D0DE]',
  sage: 'bg-[#C2CDB0]',
  blue: 'bg-[#B8C9E8]',
  lavender: 'bg-[#DDD0F5]',
  cream: 'bg-[#FFF9EA]',
}

/** Soft tints used for inset chips / timeline pills inside cards. */
export const CQ_TONE_SOFT: Record<CQTone, string> = {
  yellow: 'bg-[#F3DFA0]/45',
  pink: 'bg-[#F5D0DE]/50',
  sage: 'bg-[#C2CDB0]/50',
  blue: 'bg-[#B8C9E8]/45',
  lavender: 'bg-[#DDD0F5]/50',
  cream: 'bg-[#FFF9EA]',
}

/**
 * Page background — one warm canvas for the whole dashboard. Slightly deeper
 * cream than the cards so cards read as cards (no muddy same-tone banding).
 * Scoped to the dashboard page wrapper only.
 */
export const CQ_PAGE_BG = 'min-h-full bg-[#F2EBD6] text-[#111827]'

/** Base card surface — near-white warm cream on a slate hairline. */
export const CQ_CARD =
  'rounded-2xl border border-[#708090]/18 bg-[#FFFDF6] shadow-[0_8px_22px_-18px_rgba(10,16,32,0.5)] transition-shadow'

export const CQ_CARD_HOVER =
  'hover:shadow-[0_14px_30px_-18px_rgba(10,16,32,0.55)]'

/** Compact card padding — SaaS density, not landing-page spacing. */
export const CQ_CARD_BODY = 'p-3.5 md:p-4'

/** Section heading — editorial serif, charcoal. One size across all sections. */
export const CQ_SECTION_TITLE =
  'font-serif text-[15px] font-semibold tracking-tight text-[#111827]'

export const CQ_SECTION_SUB = 'mt-0.5 text-[12px] text-[#708090]'

/** Inline link styling (cta blue). */
export const CQ_LINK =
  'text-[13px] font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8]'

/** Border + muted helpers. */
export const CQ_HAIRLINE = 'border-[#708090]/20'
export const CQ_MUTED = 'text-[#708090]'
export const CQ_INK = 'text-[#111827]'

/** Focus ring consistent with cta accent. */
export const CQ_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/45 focus-visible:ring-offset-1 focus-visible:ring-offset-[#FFF9EA]'

/** Outer pad; pair with CQ_PAGE_CONTAINER for large-screen centering. */
export const CQ_PAGE_PAD = 'w-full min-w-0 px-3 py-3 sm:px-4 sm:py-4 md:px-5'

/** Centered content rail — stops stretch on ≥1920px displays. */
export const CQ_PAGE_CONTAINER = 'mx-auto w-full min-w-0 max-w-[1440px] box-border'

/** Consistent gap between panels / rows. */
export const CQ_STACK_GAP = 'gap-3'

export const CQ_GRID_2 = 'grid grid-cols-1 min-w-0 gap-3 sm:grid-cols-2'
export const CQ_GRID_3 = 'grid grid-cols-1 min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3'
export const CQ_GRID_4 =
  'grid grid-cols-1 min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'

export const CQ_SECTION_HEAD = 'mb-2.5 flex items-center justify-between gap-2'

export const CQ_PAGE_TITLE =
  'text-[20px] font-semibold tracking-normal text-[#111827] sm:text-[22px]'

export const CQ_BODY = 'text-[13px] leading-snug text-[#4B5563]'

export const CQ_BODY_STRONG = 'text-[13px] font-semibold leading-snug text-[#111827]'

export const CQ_META = 'text-[12px] leading-snug text-[#6B7280]'

export const CQ_LABEL = 'text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]'

export const CQ_CHIP =
  'inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold'

export const CQ_METRIC =
  'text-[22px] font-bold leading-none tabular-nums tracking-normal text-[#111827]'

export const CQ_METRIC_LG =
  'text-[26px] font-bold leading-none tabular-nums tracking-normal text-[#111827]'

export const CQ_CANVAS = 'bg-[#F2EBD6]'
export const CQ_TOPBAR = 'border-[#708090]/20 bg-[#FFFDF6]'
