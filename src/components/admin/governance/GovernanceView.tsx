import { cn } from '@/lib/utils'

import { AccessView } from './AccessView'
import { ActivityView } from './ActivityView'
import { FeedbackView } from './FeedbackView'
import { GOVERNANCE_TABS, type GovernanceTab } from './governanceModel'

export type { GovernanceTab }

export type GovernanceViewProps = {
  tab: GovernanceTab
  onTabChange: (tab: GovernanceTab) => void
}

/** Single Governance page hosting Activity | Feedback | Access. */
export function GovernanceView({ tab, onTabChange }: GovernanceViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        role="tablist"
        aria-label="Governance areas"
        className="mb-2 flex flex-wrap gap-1 border-b border-slate-200 pb-2 dark:border-border"
      >
        {GOVERNANCE_TABS.map((item) => {
          const selected = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              id={`governance-tab-${item.id}`}
              onClick={() => onTabChange(item.id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-400/50',
                selected
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:bg-card dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      <div
        role="tabpanel"
        aria-labelledby={`governance-tab-${tab}`}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {tab === 'activity' ? <ActivityView /> : null}
        {tab === 'feedback' ? <FeedbackView /> : null}
        {tab === 'access' ? <AccessView /> : null}
      </div>
    </div>
  )
}
