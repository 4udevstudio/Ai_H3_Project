/**
 * Auth integration point used by the film and project routes.
 * Admin sees every row. A signed-in user sees only their own.
 * A missing session matches nothing, and requireRequestUser rejects it.
 */
import { getCurrentUser, type UserRole } from '@/lib/auth'
import { DbError } from '@/lib/db/errors'

export type RequestUser = {
  id: string
  role: UserRole
}

export async function getRequestUser(req?: Request): Promise<RequestUser | null> {
  const user = await getCurrentUser(req)
  if (!user) return null
  return { id: user.id, role: user.role }
}

export async function requireRequestUser(req?: Request): Promise<RequestUser> {
  const user = await getRequestUser(req)
  if (!user) throw new DbError('unauthorized', 401)
  return user
}

/**
 * ADMIN: no extra filter. USER: only rows they own.
 * A missing user matches nothing. Apply this to Project, Job, and FinalRender.
 * Scenes and scripts are reached through a film that already passed this check.
 */
export function ownerWhere(
  user: RequestUser | null
): { userId: string } | Record<string, never> {
  if (user?.role === 'ADMIN') return {}
  if (user) return { userId: user.id }
  return { userId: '__anonymous__' }
}
