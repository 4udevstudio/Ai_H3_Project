export type Role = 'ADMIN' | 'USER'

/** Session user. GET /api/auth/me does not include disabled. */
export interface AuthUser {
  id: string
  email: string
  name: string | null
  role: Role
}

export interface AdminUser {
  id: string
  email: string
  name: string | null
  role: Role
  is_active: boolean
  created_at: string
  last_login_at: string | null
}

export interface CreateUserInput {
  email: string
  name?: string
  password: string
  role: Role
}

export interface UpdateUserInput {
  name?: string
  role?: Role
  is_active?: boolean
  password?: string
}

export class AuthRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly retryAfterSec?: number

  constructor(status: number, code: string, message: string, retryAfterSec?: number) {
    super(message)
    this.name = 'AuthRequestError'
    this.status = status
    this.code = code
    this.retryAfterSec = retryAfterSec
  }
}

export function isRole(value: unknown): value is Role {
  return value === 'ADMIN' || value === 'USER'
}

export function loginErrorCopy(code: string): { title: string; hint: string } {
  switch (code) {
    case 'invalid_credentials':
      return { title: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', hint: 'Invalid email or password' }
    case 'account_disabled':
      return { title: 'บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ', hint: 'Account disabled' }
    case 'too_many_attempts':
      return { title: 'พยายามเข้าสู่ระบบบ่อยเกินไป', hint: 'Too many attempts' }
    default:
      return { title: 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง', hint: 'Could not sign in' }
  }
}

/** Client check matching change-password: min 8 characters, and not the reserved password. */
export function newPasswordError(password: string): string | null {
  if (password.length < 8) return 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร'
  if (password === 'changeme') return 'ไม่สามารถใช้รหัสผ่าน changeme ได้'
  return null
}

export const EMAIL_IN_USE_MESSAGE = 'อีเมลนี้ถูกใช้แล้ว'

export function changePasswordErrorCopy(code: string): string {
  switch (code) {
    case 'password_too_short':
    case 'new_password_too_short':
      return 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร หรือเป็นรหัสที่ห้ามใช้'
    case 'invalid_password':
    case 'invalid_current_password':
    case 'current_password_invalid':
    case 'wrong_password':
      return 'รหัสผ่านปัจจุบันไม่ถูกต้อง'
    default:
      if (code && code !== 'request_failed') return code
      return 'เปลี่ยนรหัสผ่านไม่สำเร็จ'
  }
}

export function adminErrorCopy(status: number, code: string): string {
  if (status === 409 || code === 'email_exists' || code === 'email_taken') {
    return EMAIL_IN_USE_MESSAGE
  }
  if (status === 400) {
    if (
      code === 'cannot_change_self' ||
      code === 'cannot_change_own_access' ||
      code === 'cannot_disable_self' ||
      code === 'cannot_demote_self'
    ) {
      return 'ไม่สามารถปิดใช้งานหรือลดสิทธิ์ของบัญชีตัวเองได้'
    }
    if (code && code !== 'request_failed') return code
    return 'บันทึกไม่สำเร็จ'
  }
  if (status === 403) return 'เฉพาะผู้ดูแลระบบเท่านั้นที่จัดการผู้ใช้ได้'
  if (code && code !== 'request_failed') return code
  return 'ดำเนินการไม่สำเร็จ'
}
