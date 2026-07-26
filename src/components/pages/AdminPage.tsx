import { useEffect, useState } from 'react'

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { AdminShell } from '@/components/shells/AdminShell'
import { AdminWorkspaceProvider } from '@/components/admin/AdminWorkspaceContext'
import { adminNavItemDefs, adminNavItems } from '@/components/admin/navConfig'
import { useAdminWorkspace } from '@/components/admin/hooks/useAdminWorkspace'
import { AdminHeroBar } from '@/components/admin/layout/AdminHeroBar'
import { ActivityView } from '@/components/admin/views/ActivityView'
import { FeedbackView } from '@/components/admin/views/FeedbackView'
import { AccessView } from '@/components/admin/views/AccessView'
import { ClassesView } from '@/components/admin/views/ClassesView'
import { DashboardView } from '@/components/admin/views/DashboardView'
import { EmailStationView } from '@/components/admin/views/EmailStationView'
import { JobSpyOpsView } from '@/components/admin/views/JobSpyOpsView'
import { QuizzesView } from '@/components/admin/views/QuizzesView'
import { StudentsView } from '@/components/admin/views/StudentsView'
import type { AuthUser } from '@/lib/auth'
import { cn } from '@/lib/utils'

import {
  governanceTabFromSection,
  resolveAdminSection,
  type AdminSection,
  type GovernanceTab,
} from '@/components/admin/types'

interface AdminPageProps {
  user: AuthUser
  onLogout: () => void
}

const GOVERNANCE_TABS: Array<{ id: GovernanceTab; label: string }> = [
  { id: 'activity', label: 'Activity' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'access', label: 'Access' },
]

/** Minimal Governance host — Agent F owns richer tab UI. */
function GovernanceSection({
  tab,
  onTabChange,
}: {
  tab: GovernanceTab
  onTabChange: (tab: GovernanceTab) => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        role="tablist"
        aria-label="Governance areas"
        className="mb-2 flex flex-wrap gap-1 border-b border-slate-200 pb-2"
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
                  : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900',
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
        {tab === 'activity' && <ActivityView />}
        {tab === 'feedback' && <FeedbackView />}
        {tab === 'access' && <AccessView />}
      </div>
    </div>
  )
}

export function AdminPage({ user, onLogout }: AdminPageProps) {
  const ws = useAdminWorkspace()
  const [governanceTab, setGovernanceTab] = useState<GovernanceTab>('activity')

  const goToSection = (raw: AdminSection) => {
    const tab = governanceTabFromSection(raw)
    if (tab) setGovernanceTab(tab)
    ws.setSection(resolveAdminSection(raw))
  }

  // Compat: dashboard deep-links / stale state using demoted section keys
  useEffect(() => {
    const tab = governanceTabFromSection(ws.section)
    const resolved = resolveAdminSection(ws.section)
    if (tab) setGovernanceTab(tab)
    if (resolved !== ws.section) ws.setSection(resolved)
  }, [ws.section, ws.setSection])

  const activeSection = resolveAdminSection(ws.section)
  const activeGovernanceTab = governanceTabFromSection(ws.section) ?? governanceTab

  return (
    <AdminWorkspaceProvider value={ws}>
      <AdminShell
        user={user}
        onLogout={onLogout}
        currentSection={activeSection}
        sectionNav={adminNavItemDefs.map((item) => ({ id: item.key, label: item.label }))}
        onSectionChange={(id) => goToSection(id as AdminSection)}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <CommandDialog
            open={ws.commandOpen}
            onOpenChange={ws.setCommandOpen}
            title="Admin command palette"
            description="Jump to a section or run a system action"
            overlayClassName="bg-background/50 backdrop-blur-sm"
          >
            <CommandInput placeholder="Search sections and actions…" className="border-border/60 bg-background/40" />
            <CommandList className="bg-background/30">
              <CommandEmpty>No matches.</CommandEmpty>
              <CommandGroup heading="Navigation">
                {adminNavItems.map((item) => (
                  <CommandItem
                    key={item.key}
                    value={`${item.label} ${item.key}`}
                    onSelect={() => {
                      goToSection(item.key)
                      ws.setCommandOpen(false)
                    }}
                  >
                    {item.icon}
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading="System Actions">
                <CommandItem
                  value="refresh data reload"
                  onSelect={() => {
                    void ws.loadAdminData()
                    ws.setCommandOpen(false)
                  }}
                >
                  Refresh Data
                </CommandItem>
                <CommandItem
                  value="check database health db"
                  onSelect={() => {
                    void ws.checkDbHealth()
                    ws.setCommandOpen(false)
                  }}
                >
                  Check Database Health
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </CommandDialog>

          <div className="flex min-h-0 flex-1 flex-col bg-[#F4F5F7] dark:bg-background">
            <AdminHeroBar
              user={user}
              section={activeSection}
              compact
              isLoading={ws.isLoading}
              search={ws.search}
              onSearchChange={(v) => ws.setSearch(v)}
              onRefresh={ws.loadAdminData}
              onOpenCommand={() => ws.setCommandOpen(true)}
            />

            <div className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col overflow-hidden px-3 pb-3 pt-2 md:px-4 md:pb-4">
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                {activeSection === 'dashboard' && <DashboardView />}
                {activeSection === 'students' && <StudentsView />}
                {activeSection === 'classes' && <ClassesView />}
                {activeSection === 'jobspy-ops' && <JobSpyOpsView />}
                {activeSection === 'email-station' && <EmailStationView />}
                {activeSection === 'quizzes' && <QuizzesView />}
                {activeSection === 'governance' && (
                  <GovernanceSection tab={activeGovernanceTab} onTabChange={setGovernanceTab} />
                )}
              </div>
            </div>
          </div>
        </div>
      </AdminShell>
    </AdminWorkspaceProvider>
  )
}
