import {
  Briefcase,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  History,
  Kanban,
  LayoutDashboard,
  LogOut,
  Mail,
  MessageSquare,
  PanelLeftClose,
  ScanSearch,
  Shield,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { type AuthUser } from '@/lib/auth'
import { cn } from '@/lib/utils'

import { type AdminNavGroup, type AdminShellSectionNavItem } from './adminNavGroups'

const ICON = 16

const SECTION_ICONS: Record<string, ReactNode> = {
  dashboard: <LayoutDashboard size={ICON} aria-hidden />,
  board: <Kanban size={ICON} aria-hidden />,
  students: <Users size={ICON} aria-hidden />,
  classes: <CalendarDays size={ICON} aria-hidden />,
  'jobspy-ops': <Briefcase size={ICON} aria-hidden />,
  'job-enrichment': <ScanSearch size={ICON} aria-hidden />,
  quizzes: <ClipboardList size={ICON} aria-hidden />,
  'email-station': <Mail size={ICON} aria-hidden />,
  activity: <History size={ICON} aria-hidden />,
  feedback: <MessageSquare size={ICON} aria-hidden />,
  access: <Shield size={ICON} aria-hidden />,
}

function SidebarLink({
  item,
  active,
  onSelect,
}: {
  item: AdminShellSectionNavItem
  active: boolean
  onSelect: (sectionId: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-400/50',
        active ? 'bg-white/15 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white',
      )}
    >
      {SECTION_ICONS[item.id] ?? <LayoutDashboard size={ICON} aria-hidden />}
      <span className="truncate">{item.label}</span>
    </button>
  )
}

export function AdminSidebarBody({
  groups,
  currentSection,
  onToggleHidden,
  onSectionChange,
  user,
  onLogout,
}: {
  groups: AdminNavGroup[]
  currentSection?: string
  onToggleHidden: () => void
  onSectionChange: (sectionId: string) => void
  user: AuthUser
  onLogout: () => void
}) {
  const initials =
    user.full_name
      ?.split(' ')
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'A'

  return (
    <div className="flex h-full w-60 flex-col">
      <div className="flex items-center gap-1 px-3 py-3">
        <button
          type="button"
          onClick={() => onSectionChange('dashboard')}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50"
          aria-label="CodeQuest admin dashboard"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 shadow-sm">
            <LayoutDashboard size={17} className="text-white" strokeWidth={2.5} />
          </div>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-bold tracking-tight text-white">CodeQuest</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
              Admin
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onToggleHidden}
          className="shrink-0 rounded-lg p-2 text-white/60 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-400/50"
          aria-label="Hide menu"
          title="Hide menu"
        >
          <PanelLeftClose size={ICON} aria-hidden />
        </button>
      </div>

      <nav
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Admin sections"
      >
        {groups.map((group) => (
          <div key={group.label} className="mb-1">
            <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
              {group.label}
            </p>
            {group.items.map((item) => (
              <SidebarLink
                key={item.id}
                item={item}
                active={currentSection === item.id}
                onSelect={onSectionChange}
              />
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger
            type="button"
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-blue-400/50"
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
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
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
