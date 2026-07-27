import { useState } from 'react'
import {
  CalendarDays,
  LayoutDashboard,
  Briefcase,
  Map,
  Boxes,
  Code2,
  ClipboardList,
  LogOut,
  ChevronDown,
  BookOpen,
  MessageSquare,
  Database,
  Keyboard,
  TrendingUp,
  FileText,
  BarChart3,
  GraduationCap,
  FlaskConical,
  Settings,
  Menu,
  X,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  ClipboardCheck,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SubmitFeedbackDialog } from '@/components/feedback/SubmitFeedbackDialog'
import { useStudentNavCollapsed } from '@/hooks/useStudentNavCollapsed'
import { type AuthUser, clearAuth, isDemoUser } from '@/lib/auth'
import {
  STUDENT_NAV_GROUPS,
  isStudentNavItemActive,
  type StudentNavPage,
} from '@/lib/student-navigation'
import { cn } from '@/lib/utils'
import { CQ_CANVAS, CQ_FOCUS, CQ_NAV_BG, CQ_RADIUS, CQ_TOPBAR } from '@/components/student-dashboard/cq/cqTheme'

type StudentPage = StudentNavPage

interface StudentShellProps {
  currentPage: StudentPage
  user: AuthUser
  onNavigate: (page: StudentPage) => void
  onLogout: () => void
  children: React.ReactNode
  /** `fill` locks main scroll so child workspaces (e.g. resume builder) own the viewport. */
  contentMode?: 'scroll' | 'fill'
}

type SidebarItem = {
  page: StudentNavPage
  label: string
  icon: React.ReactNode
  locked?: boolean
}

const ICON = 16

const NAV_ICONS: Partial<Record<StudentNavPage, React.ReactNode>> = {
  dashboard: <LayoutDashboard size={ICON} aria-hidden />,
  calendar: <CalendarDays size={ICON} aria-hidden />,
  'live-classes': <GraduationCap size={ICON} aria-hidden />,
  'study-materials': <BookOpen size={ICON} aria-hidden />,
  assignments: <ClipboardList size={ICON} aria-hidden />,
  progress: <TrendingUp size={ICON} aria-hidden />,
  'practice-studio': <FlaskConical size={ICON} aria-hidden />,
  'practice-code': <Code2 size={ICON} aria-hidden />,
  'practice-sql': <Database size={ICON} aria-hidden />,
  'practice-typing': <Keyboard size={ICON} aria-hidden />,
  'practice-powerbi': <BarChart3 size={ICON} aria-hidden />,
  quiz: <ClipboardCheck size={ICON} aria-hidden />,
  roadmapper: <Map size={ICON} aria-hidden />,
  jobspy: <Briefcase size={ICON} aria-hidden />,
  resume: <FileText size={ICON} aria-hidden />,
  projects: <Boxes size={ICON} aria-hidden />,
  settings: <Settings size={ICON} aria-hidden />,
}

function navItemsWithIcons(): { label: string; items: SidebarItem[] }[] {
  return STUDENT_NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.map((item) => ({
      ...item,
      icon: NAV_ICONS[item.page] ?? <LayoutDashboard size={ICON} aria-hidden />,
    })),
  }))
}

function SidebarLink({
  item,
  active,
  onNavigate,
}: {
  item: SidebarItem
  active: boolean
  onNavigate: (page: StudentPage) => void
}) {
  const base = cn(
    'group relative flex w-full items-center gap-2.5 px-3 py-2 text-[13px] font-medium outline-none transition-colors',
    CQ_RADIUS,
    CQ_FOCUS,
  )

  if (item.locked) {
    return (
      <span aria-disabled title="Locked" className={cn(base, 'cursor-not-allowed text-white/35')}>
        {item.icon}
        <span className="truncate">{item.label}</span>
        <Lock size={12} className="ml-auto flex-shrink-0 text-white/35" aria-hidden />
      </span>
    )
  }

  const page = item.page
  return (
    <button
      type="button"
      onClick={() => onNavigate(page)}
      aria-current={active ? 'page' : undefined}
      className={cn(
        base,
        active ? 'bg-white/15 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white',
      )}
    >
      {item.icon}
      <span className="truncate">{item.label}</span>
    </button>
  )
}

function SidebarBody({
  currentPage,
  onToggleHidden,
  onNavigate,
  user,
  isDemo,
  onLogout,
  onOpenFeedback,
}: {
  currentPage: StudentPage
  onToggleHidden: () => void
  onNavigate: (page: StudentPage) => void
  user: AuthUser
  isDemo: boolean
  onLogout: () => void
  onOpenFeedback: () => void
}) {
  const initials =
    user.full_name
      ?.split(' ')
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U'

  const groups = navItemsWithIcons()

  return (
    <div className="flex h-full w-60 flex-col">
      <div className="flex items-center gap-1 px-3 py-3">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 py-1 outline-none',
            CQ_RADIUS,
            CQ_FOCUS,
          )}
          aria-label="CodeQuest dashboard"
        >
          <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center bg-blue-600 shadow-sm', CQ_RADIUS)}>
            <Code2 size={17} className="text-white" strokeWidth={2.5} />
          </div>
          <span className="truncate text-[15px] font-bold tracking-tight text-white">CodeQuest</span>
          {isDemo && (
            <Badge
              variant="outline"
              className="h-4 shrink-0 rounded-full border-amber-400/60 bg-amber-400/10 px-1.5 text-[10px] font-medium text-amber-300"
            >
              Demo
            </Badge>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleHidden}
          className={cn(
            'shrink-0 p-2 text-white/60 outline-none hover:bg-white/10 hover:text-white',
            CQ_RADIUS,
            CQ_FOCUS,
          )}
          aria-label="Hide menu"
          title="Hide menu"
        >
          <PanelLeftClose size={ICON} aria-hidden />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Primary">
        {groups.map((group) => (
          <div key={group.label} className="mb-1">
            <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
              {group.label}
            </p>
            {group.items.map((item) => (
              <SidebarLink
                key={item.page}
                item={item}
                active={isStudentNavItemActive(item.page, currentPage)}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={onOpenFeedback}
          className={cn(
            'mb-2 flex w-full items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-white/65 outline-none transition-colors hover:bg-white/10 hover:text-white',
            CQ_RADIUS,
            CQ_FOCUS,
          )}
        >
          <MessageSquare size={ICON} aria-hidden />
          <span>Feedback</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger
            type="button"
            className={cn(
              'flex w-full items-center gap-2.5 px-2 py-2 text-left outline-none transition-colors hover:bg-white/10',
              CQ_RADIUS,
              CQ_FOCUS,
            )}
            aria-label="Account menu"
          >
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-semibold text-white">
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-white">{user.full_name}</span>
              <span className="block truncate text-[11px] text-white/45">{user.email}</span>
            </span>
            <ChevronDown size={14} className="flex-shrink-0 text-white/45" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col gap-0.5">
                <span className="truncate text-sm font-medium text-slate-900">{user.full_name}</span>
                <span className="truncate text-xs text-slate-500">{user.email}</span>
                {isDemo && (
                  <Badge
                    variant="outline"
                    className="mt-1 w-fit border-amber-400/70 bg-amber-50 text-[10px] text-amber-700"
                  >
                    Demo session
                  </Badge>
                )}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onNavigate('settings')}
              className="cursor-pointer"
            >
              <Settings size={14} className="mr-2" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={onLogout}
              className="cursor-pointer text-red-600 focus:text-red-600"
            >
              <LogOut size={14} className="mr-2" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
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
        'inline-flex items-center gap-1.5 border border-[#0A1020]/12 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#0A1020] shadow-sm transition-colors hover:bg-[#F4F5F7]',
        CQ_RADIUS,
        CQ_FOCUS,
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

export function StudentShell({
  currentPage,
  user,
  onNavigate,
  onLogout,
  children,
  contentMode = 'scroll',
}: StudentShellProps) {
  const isDemo = isDemoUser()
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const fillMode = contentMode === 'fill'
  const { hidden, toggleHidden } = useStudentNavCollapsed()

  const handleLogout = () => {
    clearAuth()
    onLogout()
  }

  const go = (page: StudentPage) => {
    setMobileOpen(false)
    onNavigate(page)
  }

  const sidebar = (
    <SidebarBody
      currentPage={currentPage}
      onToggleHidden={toggleHidden}
      onNavigate={go}
      user={user}
      isDemo={isDemo}
      onLogout={handleLogout}
      onOpenFeedback={() => setFeedbackOpen(true)}
    />
  )

  return (
    <div className={cn('flex h-dvh max-h-dvh min-h-0 overflow-hidden', CQ_CANVAS)}>
      <aside
        className={cn(
          'hidden flex-shrink-0 overflow-hidden transition-[width,margin] duration-200 lg:block',
          CQ_NAV_BG,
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
          'fixed inset-y-0 left-0 z-50 w-60 transition-transform duration-200 lg:hidden',
          CQ_NAV_BG,
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className={cn(
            'absolute right-2 top-3 p-1.5 text-white/60 outline-none hover:bg-white/10 hover:text-white',
            CQ_RADIUS,
            CQ_FOCUS,
          )}
          aria-label="Close menu"
        >
          <X size={18} aria-hidden />
        </button>
        {sidebar}
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col">
        <div
          className={cn(
            'flex h-12 flex-shrink-0 items-center gap-2 border-b px-3 pt-[env(safe-area-inset-top)] lg:h-11',
            CQ_TOPBAR,
          )}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className={cn(
              'p-1.5 text-[#0A1020] outline-none hover:bg-[#0A1020]/5 lg:hidden',
              CQ_RADIUS,
              CQ_FOCUS,
            )}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <Menu size={20} aria-hidden />
          </button>

          <NavToggleButton hidden={hidden} onToggle={toggleHidden} className="hidden lg:inline-flex" />

          <button
            type="button"
            onClick={() => go('dashboard')}
            className={cn('flex items-center gap-2 outline-none lg:hidden', CQ_FOCUS)}
            aria-label="CodeQuest dashboard"
          >
            <div className={cn('flex h-6 w-6 items-center justify-center bg-blue-600', 'rounded-md')}>
              <Code2 size={13} className="text-white" strokeWidth={2.5} />
            </div>
            <span className="text-sm font-bold tracking-tight text-[#0A1020]">CodeQuest</span>
          </button>
        </div>
        <main
          id="main-content"
          className={cn(
            'flex min-h-0 flex-1 flex-col overflow-x-hidden',
            CQ_CANVAS,
            fillMode
              ? 'overflow-hidden'
              : 'overflow-y-auto overscroll-y-contain pb-[max(1rem,env(safe-area-inset-bottom))]',
          )}
          tabIndex={-1}
        >
          {fillMode ? <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div> : children}
        </main>
      </div>

      <SubmitFeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </div>
  )
}

export { NavToggleButton }
