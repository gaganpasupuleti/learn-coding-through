import { useState } from 'react'
import { LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'

import { AdminSidebarBody } from '@/components/admin/shell/AdminSidebar'
import {
  groupAdminSectionNav,
  type AdminShellSectionNavItem,
} from '@/components/admin/shell/adminNavGroups'
import { useAdminNavCollapsed } from '@/hooks/useAdminNavCollapsed'
import { type AuthUser, clearAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'

export type { AdminShellSectionNavItem }

interface AdminShellProps {
  user: AuthUser
  onLogout: () => void
  children: React.ReactNode
  currentSection?: string
  sectionNav?: AdminShellSectionNavItem[]
  onSectionChange?: (sectionId: string) => void
}

function NavToggleButton({
  hidden,
  onToggle,
  className,
}: {
  hidden: boolean
  onToggle: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border border-[#0A1020]/12 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#0A1020] shadow-sm transition-colors hover:bg-[#FAF3E0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40',
        className,
      )}
      aria-label={hidden ? 'Show navigation menu' : 'Hide navigation menu'}
      title={hidden ? 'Show menu' : 'Hide menu'}
    >
      {hidden ? <PanelLeftOpen className="h-4 w-4" aria-hidden /> : <PanelLeftClose className="h-4 w-4" aria-hidden />}
      <span>{hidden ? 'Show menu' : 'Hide menu'}</span>
    </button>
  )
}

export function AdminShell({
  user,
  onLogout,
  children,
  currentSection,
  sectionNav,
  onSectionChange,
}: AdminShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { hidden, toggleHidden } = useAdminNavCollapsed()

  const handleLogout = () => {
    clearAuth()
    onLogout()
  }

  const hasNav = Boolean(sectionNav?.length && onSectionChange)
  const groups = hasNav ? groupAdminSectionNav(sectionNav!) : []

  const go = (sectionId: string) => {
    setMobileOpen(false)
    onSectionChange?.(sectionId)
  }

  const sidebar = hasNav ? (
    <AdminSidebarBody
      groups={groups}
      currentSection={currentSection}
      onToggleHidden={toggleHidden}
      onSectionChange={go}
      user={user}
      onLogout={handleLogout}
    />
  ) : null

  return (
    <div className="admin-theme flex h-dvh max-h-dvh min-h-0 overflow-hidden bg-[#F4F5F7]">
      {hasNav ? (
        <>
          <aside
            className={cn(
              'hidden flex-shrink-0 overflow-hidden bg-[#0A1020] transition-[width,margin] duration-200 lg:block',
              hidden ? 'w-0' : 'w-60',
            )}
            aria-hidden={hidden}
          >
            {!hidden ? sidebar : null}
          </aside>

          {mobileOpen && (
            <div
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              onClick={() => setMobileOpen(false)}
              aria-hidden
            />
          )}
          <aside
            className={cn(
              'fixed inset-y-0 left-0 z-50 w-60 overflow-hidden bg-[#0A1020] transition-transform duration-200 lg:hidden',
              mobileOpen ? 'translate-x-0' : '-translate-x-full',
            )}
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-2 top-3 z-10 rounded-lg p-1.5 text-white/60 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-400/50"
              aria-label="Close menu"
            >
              <X size={18} aria-hidden />
            </button>
            {sidebar}
          </aside>
        </>
      ) : null}

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-12 flex-shrink-0 items-center gap-2 border-b border-slate-200 bg-[#FFFDF6] px-3 pt-[env(safe-area-inset-top)] lg:h-11">
          {hasNav ? (
            <>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-1.5 text-[#0A1020] outline-none hover:bg-[#0A1020]/5 focus-visible:ring-2 focus-visible:ring-blue-400/50 lg:hidden"
                aria-label="Open menu"
                aria-expanded={mobileOpen}
              >
                <Menu size={20} aria-hidden />
              </button>

              <NavToggleButton hidden={hidden} onToggle={toggleHidden} className="hidden lg:inline-flex" />
            </>
          ) : null}

          <button
            type="button"
            onClick={() => go('dashboard')}
            className="flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50 lg:hidden"
            aria-label="CodeQuest admin dashboard"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-600">
              <LayoutDashboard size={13} className="text-white" strokeWidth={2.5} />
            </div>
            <span className="text-sm font-bold tracking-tight text-[#0A1020]">CodeQuest</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#0A1020]/55">Admin</span>
          </button>
        </div>

        <main
          id="admin-main-content"
          className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain bg-[#F4F5F7] outline-none"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>
    </div>
  )
}
