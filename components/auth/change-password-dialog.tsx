'use client'

import * as React from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { PasswordField } from '@/components/auth/password-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { changePassword } from '@/lib/auth-api'
import { AuthRequestError, newPasswordError } from '@/lib/auth-types'

function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const reduce = useReducedMotion()
  const [currentPassword, setCurrentPassword] = React.useState('')
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    const passwordError = newPasswordError(newPassword)
    if (passwordError) {
      setError(passwordError)
      return
    }
    if (newPassword !== confirmPassword) {
      setError('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน')
      return
    }
    setPending(true)
    try {
      await changePassword(currentPassword, newPassword)
      toast.success('เปลี่ยนรหัสผ่านแล้ว')
      onClose()
    } catch (err) {
      setError(err instanceof AuthRequestError ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ')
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
        <DialogTitle className="flex items-center gap-2 pr-8 font-display text-lg">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary/15 text-primary">
            <KeyRound className="size-4" />
          </span>
          เปลี่ยนรหัสผ่าน
        </DialogTitle>
        <DialogDescription>
          รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร
          <span className="mt-0.5 block text-[11px] tracking-wide">Change password · min 8 characters</span>
        </DialogDescription>
      </DialogHeader>
      <PasswordField id="current-password" label="รหัสผ่านปัจจุบัน" hint="Current" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" disabled={pending} />
      <PasswordField id="new-password" label="รหัสผ่านใหม่" hint="New · min 8" value={newPassword} onChange={setNewPassword} autoComplete="new-password" disabled={pending} />
      <PasswordField id="confirm-password" label="ยืนยันรหัสผ่านใหม่" hint="Confirm" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" disabled={pending} />
      {error ? (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>ยกเลิก</Button>
        <Button type="submit" disabled={pending} className="min-w-28">
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          บันทึก
        </Button>
      </DialogFooter>
    </motion.form>
  )
}

export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent overlayClassName="bg-black/70" className="border-primary/25 bg-popover shadow-2xl sm:max-w-md">
        {open ? <ChangePasswordForm onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}
