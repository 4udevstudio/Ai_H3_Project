import { Badge } from '@/components/ui/badge'
import type { Role } from '@/lib/auth-types'
import { cn } from '@/lib/utils'

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const admin = role === 'ADMIN'
  return (
    <Badge
      variant={admin ? 'default' : 'secondary'}
      className={cn(admin && 'bg-primary text-primary-foreground', className)}
      title={role}
    >
      {admin ? 'ผู้ดูแล' : 'ผู้ใช้'}
    </Badge>
  )
}

export function displayName(name: string | null | undefined, email: string): string {
  const trimmed = name?.trim()
  return trimmed ? trimmed : email
}

export function initials(name: string | null | undefined, email: string): string {
  const source = displayName(name, email)
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}
