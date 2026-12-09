import * as React from 'react'
import { cn } from '@/lib/utils'

const field = 'flex w-full text-foreground rounded-xl border border-input bg-background px-3 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(field, 'h-10', className)} {...p} />
))
Input.displayName = 'Input'

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(field, 'min-h-24 py-2', className)} {...p} />
))
Textarea.displayName = 'Textarea'

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} className={cn(field, 'h-10', className)} {...p} />
))
Select.displayName = 'Select'

export const Label = ({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className={cn('text-sm font-semibold text-foreground', className)} {...p} />
)

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  const id = React.useId()
  const control = React.isValidElement<{ id?: string }>(children) ? children : null
  const controlId = control?.props.id ?? id
  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label htmlFor={control ? controlId : undefined}>{label}</Label>
      {control ? React.cloneElement(control, { id: controlId }) : children}
    </div>
  )
}

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-2xl border bg-card shadow-xs', className)} {...p} />
)

export const Badge = ({ className, ...p }: React.HTMLAttributes<HTMLSpanElement>) => (
  <span className={cn('inline-flex items-center rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white', className)} {...p} />
)
