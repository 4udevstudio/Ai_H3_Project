/**
 * New passwords use bcryptjs cost 12.
 * The database seed hashes admin@reelfire.local with cost 10.
 * bcryptjs.compare verifies either cost.
 */
import bcrypt from 'bcryptjs'

export const BCRYPT_COST = 12

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST)
}

export function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash)
}
