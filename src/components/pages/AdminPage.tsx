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
import { GovernanceView } from '@/components/admin/governance/GovernanceView'
import { ClassesView } from '@/components/admin/views/ClassesView'
import { DashboardView } from '@/components/admin/views/DashboardView'
import { EmailStationView } from '@/components/admin/views/EmailStationView'
import { JobSpyOpsView } from '@/components/admin/views/JobSpyOpsView'
import { QuizzesView } from '@/components/admin/views/QuizzesView'
import { StudentsView } from '@/components/admin/views/StudentsView'
import type { AuthUser } from '@/lib/auth'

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
                  <GovernanceView tab={activeGovernanceTab} onTabChange={setGovernanceTab} />
                )}
              </div>
            </div>
          </div>
        </div>
      </AdminShell>
    </AdminWorkspaceProvider>
  )
}
