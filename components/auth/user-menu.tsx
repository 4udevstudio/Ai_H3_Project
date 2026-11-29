'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown, KeyRound, Loader2, LogIn, LogOut, Shield } from 'lucide-react'

import { useAuth } from '@/components/auth/auth-provider'
import { ChangePasswordDialog } from '@/components/auth/change-password-dialog'
import { displayName, initials, RoleBadge } from '@/components/auth/role-badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { safeNextPath } from '@/lib/safe-next'

export function UserMenu() {
  const router = useRouter()
  const pathname = usePathname()
  const { user, loading, signOut } = useAuth()
  const [passwordOpen, setPasswordOpen] = React.useState(false)
  const [signingOut, setSigningOut] = React.useState(false)
  const loginHref = `/login?next=${encodeURIComponent(safeNextPath(pathname))}`

  if (loading) {
    return <div aria-hidden className="size-10 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
  }

  if (!user) {
    return (
      <Link
        href={loginHref}
        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-primary/25 bg-card/80 px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent"
      >
        <LogIn className="size-4 text-primary" />
        <span className="hidden sm:inline">เข้าสู่ระบบ</span>
      </Link>
    )
  }

  const label = displayName(user.name, user.email)

  const handleLogout = async () => {
    setSigningOut(true)
    try {
      await signOut()
      router.push('/login')
      router.refresh()
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          data-testid="user-menu-trigger"
          className="flex h-10 max-w-[70vw] items-center gap-2 rounded-full border border-primary/25 bg-card/80 py-1 pr-2 pl-1 text-left shadow-sm outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold tracking-wide text-primary-foreground">
            {initials(user.name, user.email)}
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block max-w-32 truncate text-xs font-medium leading-tight">{label}</span>
            <span className="block text-[10px] leading-tight text-muted-foreground">
              {user.role === 'ADMIN' ? 'ผู้ดูแล' : 'ผู้ใช้'}
            </span>
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          data-testid="user-menu"
          className="w-72 border-primary/20"
          style={{ width: '18rem', minWidth: '18rem' }}
        >
          <div className="px-2 py-2">
            <span className="block truncate text-sm font-medium text-foreground">{label}</span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{user.email}</span>
            <span className="mt-2 inline-flex">
              <RoleBadge role={user.role} />
            </span>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setPasswordOpen(true)}>
            <KeyRound />
            เปลี่ยนรหัสผ่าน
          </DropdownMenuItem>
          {user.role === 'ADMIN' ? (
            <DropdownMenuItem onClick={() => router.push('/admin/users')}>
              <Shield />
              จัดการผู้ใช้
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={signingOut} onClick={() => void handleLogout()}>
            {signingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
            ออกจากระบบ
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </>
  )
}
