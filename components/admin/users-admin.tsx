'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { Loader2, Pencil, ShieldOff, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'

import { useAuth } from '@/components/auth/auth-provider'
import { PasswordField } from '@/components/auth/password-field'
import { displayName, RoleBadge } from '@/components/auth/role-badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { APP_NAME } from '@/lib/app-config'
import { createUser, listUsers, updateUser } from '@/lib/auth-api'
import { AuthRequestError, EMAIL_IN_USE_MESSAGE, newPasswordError, type AdminUser, type Role } from '@/lib/auth-types'
import { cn } from '@/lib/utils'

function formatWhen(iso: string | null): string {
  if (!iso) return 'ยังไม่เคยเข้า'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function Bone({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-muted motion-reduce:animate-none', className)} />
}

function AdminSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl gap-6">
      <Bone className="h-9 w-56" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Bone className="h-20" />
        <Bone className="h-20" />
        <Bone className="h-20" />
      </div>
      <Bone className="h-64" />
    </div>
  )
}

function Forbidden() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg items-center">
      <div className="w-full rounded-3xl border border-primary/20 bg-card/80 p-8 text-center shadow-xl">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <ShieldOff className="size-5" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-semibold">ไม่มีสิทธิ์เข้าหน้านี้</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          หน้าจัดการผู้ใช้ของ {APP_NAME} เปิดให้เฉพาะผู้ดูแลระบบ
          <span className="mt-1 block text-[11px] tracking-wide">Admins only</span>
        </p>
        <Button className="mt-6" render={<Link href="/" />}>
          กลับสู่แดชบอร์ด
        </Button>
      </div>
    </div>
  )
}

function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
        active
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          : 'border-destructive/30 bg-destructive/10 text-destructive'
      )}
    >
      {active ? 'ใช้งานอยู่' : 'ปิดใช้งาน'}
    </span>
  )
}

function RolePicker({
  role,
  onChange,
  disabled,
}: {
  role: Role
  onChange: (role: Role) => void
  disabled?: boolean
}) {
  const options: Array<{ value: Role; label: string; hint: string }> = [
    { value: 'ADMIN', label: 'ผู้ดูแล', hint: 'ADMIN' },
    { value: 'USER', label: 'ผู้ใช้', hint: 'USER' },
  ]
  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map((option) => {
        const selected = role === option.value
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-2xl border px-3 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              selected ? 'border-primary bg-primary/10' : 'border-border bg-muted/30 hover:bg-muted/60'
            )}
          >
            <span className="block text-sm font-medium">{option.label}</span>
            <span className="text-[11px] tracking-wide text-muted-foreground">{option.hint}</span>
          </button>
        )
      })}
    </div>
  )
}

function CreateUserForm({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (user: AdminUser) => void
}) {
  const reduce = useReducedMotion()
  const [email, setEmail] = React.useState('')
  const [name, setName] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [role, setRole] = React.useState<Role>('USER')
  const [error, setError] = React.useState<string | null>(null)
  const [emailError, setEmailError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setEmailError(null)
    if (!email.trim().includes('@')) {
      setEmailError('กรุณากรอกอีเมลให้ถูกต้อง')
      return
    }
    const passwordError = newPasswordError(password)
    if (passwordError) {
      setError(passwordError)
      return
    }
    setPending(true)
    try {
      const created = await createUser({
        email: email.trim(),
        name: name.trim() || undefined,
        password,
        role,
      })
      toast.success('สร้างผู้ใช้แล้ว')
      onCreated(created)
      onClose()
    } catch (err) {
      if (err instanceof AuthRequestError && (err.status === 409 || err.code === 'email_taken')) {
        setEmailError(EMAIL_IN_USE_MESSAGE)
        return
      }
      setError(err instanceof AuthRequestError ? err.message : 'สร้างผู้ใช้ไม่สำเร็จ')
    } finally {
      setPending(false)
    }
  }

  return (
    <motion.form
      onSubmit={submit}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.28, ease: 'easeOut' }}
      className="grid gap-4"
    >
      <DialogHeader>
        <DialogTitle className="pr-8 font-display text-lg">สร้างผู้ใช้</DialogTitle>
        <DialogDescription>
          เพิ่มบัญชีใหม่ให้ทีม {APP_NAME}
          <span className="mt-0.5 block text-[11px] tracking-wide">Create a studio account</span>
        </DialogDescription>
      </DialogHeader>
      <label className="grid gap-1.5 text-sm font-medium" htmlFor="create-email">
        <span className="flex items-baseline justify-between">
          อีเมล
          <span className="text-[11px] font-normal tracking-wide text-muted-foreground">Email</span>
        </span>
        <Input
          id="create-email"
          type="email"
          required
          value={email}
          disabled={pending}
          autoComplete="off"
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? 'create-email-error' : undefined}
          onChange={(event) => {
            setEmail(event.target.value)
            setEmailError(null)
          }}
          className="h-11"
        />
        {emailError ? (
          <span id="create-email-error" role="alert" className="text-xs font-normal text-destructive">
            {emailError}
          </span>
        ) : null}
      </label>
      <label className="grid gap-1.5 text-sm font-medium" htmlFor="create-name">
        <span className="flex items-baseline justify-between">
          ชื่อ
          <span className="text-[11px] font-normal tracking-wide text-muted-foreground">Name · optional</span>
        </span>
        <Input id="create-name" value={name} disabled={pending} onChange={(event) => setName(event.target.value)} className="h-11" />
      </label>
      <PasswordField id="create-password" label="รหัสผ่าน" hint="min 8" value={password} onChange={setPassword} autoComplete="new-password" disabled={pending} />
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">สิทธิ์</span>
        <RolePicker role={role} onChange={setRole} disabled={pending} />
      </div>
      {error ? <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>ยกเลิก</Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
          สร้างผู้ใช้
        </Button>
      </DialogFooter>
    </motion.form>
  )
}

function EditUserForm({
  user,
  isSelf,
  onClose,
  onUpdated,
}: {
  user: AdminUser
  isSelf: boolean
  onClose: () => void
  onUpdated: (user: AdminUser) => void
}) {
  const reduce = useReducedMotion()
  const [name, setName] = React.useState(user.name ?? '')
  const [role, setRole] = React.useState<Role>(user.role)
  const [password, setPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const [confirmDisable, setConfirmDisable] = React.useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (password) {
      const passwordError = newPasswordError(password)
      if (passwordError) {
        setError(passwordError)
        return
      }
    }
    const patch: { name?: string; role?: Role; password?: string } = {}
    if (name.trim() !== (user.name ?? '')) patch.name = name.trim()
    if (!isSelf && role !== user.role) patch.role = role
    if (password) patch.password = password
    if (Object.keys(patch).length === 0) {
      onClose()
      return
    }
    setPending(true)
    try {
      const updated = await updateUser(user.id, patch)
      toast.success('บันทึกผู้ใช้แล้ว')
      onUpdated(updated)
      onClose()
    } catch (err) {
      setError(err instanceof AuthRequestError ? err.message : 'บันทึกไม่สำเร็จ')
    } finally {
      setPending(false)
    }
  }

  const applyAccess = async () => {
    if (isSelf) return
    setPending(true)
    setError(null)
    try {
      const updated = await updateUser(user.id, { is_active: !user.is_active })
      toast.success(updated.is_active ? 'เปิดใช้งานบัญชีแล้ว' : 'ปิดใช้งานบัญชีแล้ว')
      onUpdated(updated)
      onClose()
    } catch (err) {
      setError(err instanceof AuthRequestError ? err.message : 'เปลี่ยนสถานะไม่สำเร็จ')
      setConfirmDisable(false)
    } finally {
      setPending(false)
    }
  }

  return (
    <motion.form
      onSubmit={submit}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.28, ease: 'easeOut' }}
      className="grid gap-4"
    >
      <DialogHeader>
        <DialogTitle className="pr-8 font-display text-lg">แก้ไขผู้ใช้</DialogTitle>
        <DialogDescription>
          {user.email}
          <span className="mt-0.5 block text-[11px] tracking-wide">Name, role, password, access</span>
        </DialogDescription>
      </DialogHeader>
      <label className="grid gap-1.5 text-sm font-medium" htmlFor="edit-name">
        ชื่อ
        <Input id="edit-name" value={name} disabled={pending} onChange={(event) => setName(event.target.value)} className="h-11" />
      </label>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">สิทธิ์</span>
        <RolePicker role={role} onChange={setRole} disabled={pending || isSelf} />
        {isSelf ? <p className="text-xs text-muted-foreground">ไม่สามารถลดสิทธิ์ของบัญชีที่กำลังใช้งานอยู่ได้</p> : null}
      </div>
      <PasswordField id="edit-password" label="ตั้งรหัสผ่านใหม่" hint="เว้นว่างถ้าไม่เปลี่ยน" value={password} onChange={setPassword} autoComplete="new-password" disabled={pending} placeholder="อย่างน้อย 8 ตัวอักษร" />
      <div className="rounded-2xl border border-border bg-muted/30 p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">สถานะบัญชี</p>
            <p className="text-xs text-muted-foreground">{user.is_active ? 'ใช้งานอยู่' : 'ปิดใช้งานอยู่'}</p>
          </div>
          <StatusPill active={user.is_active} />
        </div>
        {confirmDisable ? (
          <div className="mt-3 grid gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">
            <p>{user.is_active ? `ปิดใช้งาน ${user.email}? บัญชีนี้จะเข้าสู่ระบบไม่ได้` : `เปิดใช้งาน ${user.email} อีกครั้ง?`}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setConfirmDisable(false)}>ยกเลิก</Button>
              <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={() => void applyAccess()}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : null}
                ยืนยัน
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant={user.is_active ? 'destructive' : 'outline'} className="mt-3" disabled={pending || isSelf} onClick={() => setConfirmDisable(true)}>
            {user.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
          </Button>
        )}
        {isSelf ? <p className="mt-2 text-xs text-muted-foreground">ไม่สามารถปิดใช้งานบัญชีของตัวเองได้</p> : null}
      </div>
      {error ? <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>ปิด</Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          บันทึก
        </Button>
      </DialogFooter>
    </motion.form>
  )
}

export function UsersAdmin() {
  const router = useRouter()
  const reduce = useReducedMotion()
  const { user, loading } = useAuth()
  const [users, setUsers] = React.useState<AdminUser[] | null>(null)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [createKey, setCreateKey] = React.useState(0)
  const [editing, setEditing] = React.useState<AdminUser | null>(null)

  React.useEffect(() => {
    if (loading || user) return
    router.replace(`/login?next=${encodeURIComponent('/admin/users')}`)
  }, [loading, user, router])

  const load = React.useCallback(() => {
    setLoadError(null)
    listUsers()
      .then((rows) => setUsers(rows))
      .catch((err: unknown) => {
        setUsers([])
        setLoadError(err instanceof AuthRequestError ? err.message : 'โหลดรายชื่อไม่สำเร็จ')
      })
  }, [])

  React.useEffect(() => {
    if (!user || user.role !== 'ADMIN') return
    let active = true
    listUsers()
      .then((rows) => {
        if (active) setUsers(rows)
      })
      .catch((err: unknown) => {
        if (!active) return
        setUsers([])
        setLoadError(err instanceof AuthRequestError ? err.message : 'โหลดรายชื่อไม่สำเร็จ')
      })
    return () => {
      active = false
    }
  }, [user])

  if (loading || !user) return <AdminSkeleton />
  if (user.role !== 'ADMIN') return <Forbidden />

  const rows = users ?? []
  const adminCount = rows.filter((item) => item.role === 'ADMIN').length
  const inactiveCount = rows.filter((item) => !item.is_active).length

  return (
    <div className="mx-auto grid max-w-6xl gap-6">
      <motion.header
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.4, ease: 'easeOut' }}
        className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <p className="text-[11px] font-medium tracking-[0.28em] text-primary uppercase">{APP_NAME}</p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">จัดการผู้ใช้</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            สร้างบัญชี กำหนดสิทธิ์ และปิดการใช้งานได้จากที่นี่ ไม่มีการลบบัญชี
            <span className="mt-0.5 block text-[11px] tracking-wide">Team access for the studio</span>
          </p>
        </div>
        <Button type="button" data-testid="create-user-trigger" className="h-10" onClick={() => { setCreateKey((value) => value + 1); setCreateOpen(true) }}>
          <UserPlus className="size-4" />
          สร้างผู้ใช้
        </Button>
      </motion.header>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'ทั้งหมด', value: users ? String(rows.length) : '—' },
          { label: 'ผู้ดูแล', value: users ? String(adminCount) : '—' },
          { label: 'ปิดใช้งาน', value: users ? String(inactiveCount) : '—' },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-primary/15 bg-card/70 px-4 py-3 shadow-[0_18px_40px_-28px_color-mix(in_oklch,var(--foreground)_40%,transparent)]">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{stat.label}</p>
            <p className="mt-1 font-display text-2xl font-semibold">{stat.value}</p>
          </div>
        ))}
      </div>

      {loadError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <p>{loadError}</p>
          <Button type="button" variant="outline" size="sm" onClick={load}>ลองใหม่</Button>
        </div>
      ) : null}

      {users === null ? (
        <AdminSkeleton />
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-primary/30 px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Users className="size-5" /></span>
          <h3 className="mt-4 font-display text-xl">ยังไม่มีผู้ใช้</h3>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">สร้างบัญชีแรกให้ทีม แล้วกำหนดสิทธิ์ผู้ดูแลหรือผู้ใช้</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-3xl border border-primary/15 bg-card/70 md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/40 text-[11px] tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">อีเมล</th>
                  <th className="px-4 py-3 font-medium">ชื่อ</th>
                  <th className="px-4 py-3 font-medium">สิทธิ์</th>
                  <th className="px-4 py-3 font-medium">สถานะ</th>
                  <th className="px-4 py-3 font-medium">สร้างเมื่อ</th>
                  <th className="px-4 py-3 font-medium">เข้าใช้ล่าสุด</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id} className="border-b border-border/70 last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium">{item.email}</div>
                      {item.id === user.id ? <div className="text-[11px] text-primary">บัญชีนี้</div> : null}
                    </td>
                    <td className="px-4 py-3">{displayName(item.name, '—')}</td>
                    <td className="px-4 py-3"><RoleBadge role={item.role} /></td>
                    <td className="px-4 py-3"><StatusPill active={item.is_active} /></td>
                    <td className="px-4 py-3 text-muted-foreground">{formatWhen(item.created_at)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatWhen(item.last_login_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button type="button" variant="outline" size="sm" onClick={() => setEditing(item)}>
                        <Pencil className="size-3.5" />
                        แก้ไข
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:hidden">
            {rows.map((item, index) => (
              <motion.article
                key={item.id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.3, delay: index * 0.04 }}
                className="rounded-3xl border border-primary/15 bg-card/80 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{displayName(item.name, item.email)}</p>
                    <p className="truncate text-xs text-muted-foreground">{item.email}</p>
                  </div>
                  <RoleBadge role={item.role} />
                </div>
                <div className="mt-3"><StatusPill active={item.is_active} /></div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div><dt>สร้างเมื่อ</dt><dd className="text-foreground">{formatWhen(item.created_at)}</dd></div>
                  <div><dt>เข้าใช้ล่าสุด</dt><dd className="text-foreground">{formatWhen(item.last_login_at)}</dd></div>
                </dl>
                <Button type="button" variant="outline" className="mt-4 w-full" onClick={() => setEditing(item)}>
                  <Pencil className="size-3.5" />
                  แก้ไข
                </Button>
              </motion.article>
            ))}
          </div>
        </>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent data-testid="create-user-dialog" overlayClassName="bg-black/70" className="border-primary/25 bg-popover shadow-2xl sm:max-w-md">
          {createOpen ? (
            <CreateUserForm
              key={createKey}
              onClose={() => setCreateOpen(false)}
              onCreated={(created) => setUsers((current) => [created, ...(current ?? [])])}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent overlayClassName="bg-black/70" className="border-primary/25 bg-popover shadow-2xl sm:max-w-lg">
          {editing ? (
            <EditUserForm
              key={editing.id}
              user={editing}
              isSelf={editing.id === user.id}
              onClose={() => setEditing(null)}
              onUpdated={(updated) => setUsers((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)))}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
