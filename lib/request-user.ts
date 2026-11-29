/**
 * Auth integration point.
 *
 * `getRequestUser` is `getCurrentUser` narrowed to the id and role that
 * film queries already accept. Routes that mutate or list data should call
 * `requireRequestUser`, which rejects a missing or expired session.
 */

import { getCurrentUser } from '@/lib/auth'
import { DbError } from '@/lib/db/errors'

export type RequestUser = {
  id: string
  role: 'ADMIN' | 'USER'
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
