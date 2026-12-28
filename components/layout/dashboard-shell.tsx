'use client'

import { Sidebar } from './sidebar'
import { MobileSidebar } from './mobile-sidebar'
import { Header } from './header'
import { SidebarProvider } from './sidebar-context'
import { AIProvider } from '@/components/ai/ai-provider'
import { CommandBar } from '@/components/ai/command-bar'
import { ChatWidget } from '@/components/ai/chat-widget'
import { isOnHold } from '@/config/nav'
import { cn } from '@/lib/utils'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { KeyboardShortcutHelp } from '@/components/layout/keyboard-shortcut-help'

interface DashboardShellProps {
  children: React.ReactNode
  user: {
    name: string
    email: string
    role: string
  }
  hospital?: {
    name: string
    plan: string
    logo?: string | null
  }
}

export function DashboardShell({ children, user, hospital }: DashboardShellProps) {
  const chatShown = !isOnHold('/chat')
  return (
    <AIProvider>
      <SidebarProvider>
        <div className="flex h-screen overflow-hidden">
          {/* Sidebar - hidden on mobile */}
          <aside className="hidden md:flex">
            <Sidebar
              role={user.role}
              hospitalName={hospital?.name}
              hospitalLogo={hospital?.logo}
              plan={hospital?.plan}
            />
          </aside>

          {/* Mobile sidebar overlay */}
          <MobileSidebar
            role={user.role}
            hospitalName={hospital?.name}
            hospitalLogo={hospital?.logo}
            plan={hospital?.plan}
          />

          {/* Main content */}
          <div className="flex flex-1 flex-col overflow-hidden">
            <Header user={user} />
            <main
              className={cn(
                'flex-1 overflow-auto bg-muted/30 p-4 md:p-6',
                // Room for the chat button, so it never covers a page's last button.
                chatShown && 'pb-24 md:pb-24'
              )}
            >
              <Breadcrumb className="mb-4" />
              {children}
            </main>
          </div>
        </div>
      </SidebarProvider>
      <CommandBar />
      {chatShown && <ChatWidget />}
      <KeyboardShortcutHelp />
    </AIProvider>
  )
}
