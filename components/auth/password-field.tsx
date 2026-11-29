'use client'

import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface PasswordFieldProps {
  id: string
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  autoComplete?: string
  disabled?: boolean
  placeholder?: string
  describedBy?: string
  testId?: string
}

export function PasswordField({
  id,
  label,
  hint,
  value,
  onChange,
  autoComplete,
  disabled,
  placeholder,
  describedBy,
  testId,
}: PasswordFieldProps) {
  const [visible, setVisible] = React.useState(false)

  return (
    <label htmlFor={id} className="grid gap-1.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        {hint ? <span className="text-[11px] tracking-wide text-muted-foreground">{hint}</span> : null}
      </span>
      <span className="relative">
        <Input
          id={id}
          data-testid={testId}
          type={visible ? 'text' : 'password'}
          value={value}
          disabled={disabled}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 bg-background/60"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
          aria-pressed={visible}
          className={cn(
            'absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors',
            'hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40'
          )}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </label>
  )
}
