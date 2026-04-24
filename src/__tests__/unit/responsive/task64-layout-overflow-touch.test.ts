import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

const srcRoot = resolve(__dirname, '../../..')

function readSource(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf-8')
}

describe('Task 64 responsive overflow and touch targets', () => {
  it('uses a viewport-safe mobile drawer for the authenticated header', () => {
    const src = readSource('components/navigation/AuthenticatedUserHeader.tsx')
    const notificationBell = readSource('components/notifications/NotificationBell.tsx')

    expect(src).toContain('hidden md:flex')
    expect(src).toContain('md:hidden')
    expect(src).toContain('data-testid="authenticated-mobile-nav"')
    expect(src).toContain('min-h-11 min-w-11')
    expect(src).toContain('fixed inset-x-0 bottom-0 top-14')
    expect(src).toContain('safe-area-inset-bottom')
    expect(notificationBell).toContain('min-h-11 min-w-11')
  })

  it('wraps list filters instead of forcing horizontal scrolling', () => {
    const projectList = readSource('components/projects/ProjectList.tsx')
    const jobPostingList = readSource('components/job-postings/JobPostingList.tsx')
    const applicationList = readSource('components/applications/ApplicationList.tsx')

    expect(projectList).toContain('flex-wrap')
    expect(projectList).not.toContain('overflow-x-auto')
    expect(projectList).toContain('min-h-11')

    expect(jobPostingList).toContain('flex-wrap')
    expect(jobPostingList).not.toContain('overflow-x-auto')
    expect(jobPostingList).toContain('min-h-11')

    expect(applicationList).toContain('flex-wrap')
    expect(applicationList).not.toContain('overflow-x-auto')
    expect(applicationList).toContain('min-h-11')
  })

  it('lets long project and job-posting card content wrap inside the card', () => {
    const projectCard = readSource('components/projects/ProjectCard.tsx')
    const jobPostingCard = readSource('components/job-postings/JobPostingCard.tsx')

    expect(projectCard).toContain('flex-col gap-2 sm:flex-row')
    expect(projectCard).toContain('min-w-0')
    expect(projectCard).toContain('break-words')
    expect(projectCard).not.toContain('truncate')

    expect(jobPostingCard).toContain('flex-col gap-2 sm:flex-row')
    expect(jobPostingCard).toContain('min-w-0')
    expect(jobPostingCard).toContain('break-words')
    expect(jobPostingCard).not.toContain('truncate')
  })

  it('keeps application actions stacked on mobile with 44px targets', () => {
    const applicationCard = readSource('components/applications/ApplicationCard.tsx')

    expect(applicationCard).toContain('flex-col gap-2 pt-1 sm:flex-row')
    expect(applicationCard).toContain('min-h-11')
    expect(applicationCard).toContain('break-words')
  })

  it('uses a mobile drawer for admin navigation and keeps content full-width', () => {
    const adminShell = readSource('components/admin/AdminShell.tsx')
    const adminHeader = readSource('components/admin/AdminHeader.tsx')
    const adminSidebar = readSource('components/admin/AdminSidebar.tsx')

    expect(adminShell).toContain('lg:grid')
    expect(adminShell).toContain('lg:grid-cols-[18rem_minmax(0,1fr)]')
    expect(adminHeader).toContain('min-h-11 min-w-11')
    expect(adminHeader).toContain('lg:hidden')
    expect(adminSidebar).toContain('data-testid="admin-mobile-nav"')
    expect(adminSidebar).toContain('max-w-[calc(100vw-2rem)]')
    expect(adminSidebar).toContain('export function AdminDesktopSidebar')
    expect(adminSidebar).toContain('hidden h-screen')
    expect(adminSidebar).toContain('border-r border-stone-200 bg-stone-900 text-white')
    expect(adminSidebar).toContain('lg:flex')
    expect(adminSidebar).toContain('if (!isMobileOpen)')
  })

  it('prevents public project cards and pagination from forcing overflow on mobile', () => {
    const publicHeader = readSource('components/public/PublicHeader.tsx')
    const projectListCard = readSource('components/public/ProjectListCard.tsx')
    const pagination = readSource('components/public/Pagination.tsx')

    expect(publicHeader).toContain('min-h-11 min-w-11')
    expect(projectListCard).toContain('break-words')
    expect(projectListCard).toContain('min-w-0')
    expect(projectListCard).not.toContain('truncate font-semibold')
    expect(pagination).toContain('flex-wrap')
    expect(pagination).toContain('min-h-11')
  })

  it('shows message participants in an overlay drawer with touch-safe controls', () => {
    const chatRoomPage = readSource('app/messages/[chatRoomId]/page.tsx')
    const participantList = readSource('components/messages/ParticipantList.tsx')
    const messageThread = readSource('components/messages/MessageThread.tsx')
    const messageInput = readSource('components/messages/MessageInput.tsx')

    expect(chatRoomPage).toContain('fixed inset-y-0 right-0')
    expect(chatRoomPage).toContain('lg:static')
    expect(chatRoomPage).toContain('min-h-11 min-w-11')
    expect(chatRoomPage).toContain('supports-[height:100dvh]:h-[100dvh]')
    expect(chatRoomPage).toContain('supports-[height:100dvh]:min-h-[100dvh]')
    expect(chatRoomPage).toContain('relative flex min-h-0 flex-1 overflow-hidden')
    expect(chatRoomPage).toContain('flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden')
    expect(chatRoomPage).toContain('min-h-0 overflow-y-auto p-4')
    expect(participantList).toContain('min-h-11')
    expect(messageThread).toContain('flex min-h-0 flex-1 flex-col overflow-hidden')
    expect(messageThread).toContain('min-h-0 flex-1 overflow-y-auto p-4 space-y-2')
    expect(messageInput).toContain('safe-area-inset-left')
    expect(messageInput).toContain('safe-area-inset-right')
    expect(messageInput).toContain('safe-area-inset-bottom')
    expect(messageInput).toContain('flex min-w-0 items-end gap-2')
    expect(messageInput).toContain('min-w-0 flex-1 resize-none')
    expect(messageInput).toContain('min-h-11 min-w-11 flex-shrink-0')
    expect(messageInput).toContain('max-h-[min(30vh,9rem)]')
  })
})
