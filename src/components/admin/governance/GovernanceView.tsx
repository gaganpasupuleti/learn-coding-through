import { cn } from '@/lib/utils'

import {
  adminPageEyebrowClass,
  adminPageTitleClass,
  adminTabButtonActiveClass,
  adminTabButtonClass,
  adminTabButtonIdleClass,
  adminTabStripClass,
  adminToolbarClass,
} from '../views/dashboardPolish'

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
      <div className={cn(adminToolbarClass, 'mb-2')}>
        <div className="min-w-0">
          <p className={adminPageEyebrowClass}>Trust &amp; oversight</p>
          <h2 className={adminPageTitleClass}>Governance</h2>
        </div>
      </div>
      <div
        role="tablist"
        aria-label="Governance areas"
        className={cn(adminTabStripClass, 'snap-x snap-mandatory')}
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
                adminTabButtonClass,
                selected ? adminTabButtonActiveClass : adminTabButtonIdleClass,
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
