/**
 * Auth integration point used by the database routes.
 * Admin sees every row. A user sees only their own. Null means no session.
 */
import { getCurrentUser, type UserRole } from '@/lib/auth'

export type RequestUser = {
  id: string
  role: UserRole
}

export async function getRequestUser(req?: Request): Promise<RequestUser | null> {
  const user = await getCurrentUser(req)
  if (!user) return null
  return { id: user.id, role: user.role }
}

/**
 * null or ADMIN: no extra filter. USER: only rows they own.
 * Apply this to Project, Job, and FinalRender. Scenes and scripts are
 * reached through a film that already passed this check.
 */
export function ownerWhere(
  user: RequestUser | null
): { userId: string } | Record<string, never> {
  if (user === null || user.role === 'ADMIN') return {}
  return { userId: user.id }
}
