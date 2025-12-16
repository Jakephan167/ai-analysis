import { ComponentProps, forwardRef } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { clsx } from 'clsx'

export function cn(...inputs: unknown[]) {
  return clsx(inputs)
}

// Button
const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:pointer-events-none shadow-soft',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:opacity-90',
        outline: 'border border-border hover:bg-accent',
        ghost: 'hover:bg-accent',
      },
      size: {
        sm: 'h-8 px-3',
        md: 'h-10 px-4',
        lg: 'h-12 px-6',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  }
)

export interface ButtonProps extends ComponentProps<'button'> {
  asChild?: boolean
  variant?: 'default' | 'outline' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild, ...props },
  ref
) {
  const Comp: any = asChild ? Slot : 'button'
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
})

// Card
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl border bg-card text-card-foreground shadow-soft', className)} {...props} />
}
export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-6 pb-3', className)} {...props} />
}
export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-6 pt-0', className)} {...props} />
}

// Tabs (simple)
import * as React from 'react'

export function Tabs({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) {
  return <div data-value={value}>{children}</div>
}
export function TabsList({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('inline-flex gap-2 rounded-xl border p-1 bg-muted', className)} {...props} />
}
export function TabsTrigger({ value, active, onClick, children }: { value: string; active: boolean; onClick: (v: string) => void; children: React.ReactNode }) {
  return (
    <button onClick={() => onClick(value)} className={cn('px-4 py-2 rounded-lg text-sm', active ? 'bg-background shadow-soft' : 'opacity-70 hover:opacity-100')}>
      {children}
    </button>
  )
}
export function TabsContent({ hidden, children }: { hidden: boolean; children: React.ReactNode }) {
  if (hidden) return null
  return <div className="mt-6">{children}</div>
}

// Input
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn('h-10 w-full rounded-xl border bg-background px-3 text-sm', className)} {...props} />
}

// Table (simplified, accessible)
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table className={cn('w-full text-sm', className)} {...props} />
}
export function Thead(props: ComponentProps<'thead'>) { return <thead {...props} /> }
export function Tbody(props: ComponentProps<'tbody'>) { return <tbody {...props} /> }
export function Tr(props: ComponentProps<'tr'>) { return <tr className="border-b last:border-0" {...props} /> }
export function Th({ className, ...props }: ComponentProps<'th'>) { return <th className={cn('text-left py-2 font-semibold', className)} {...props} /> }
export function Td({ className, ...props }: ComponentProps<'td'>) { return <td className={cn('py-2 align-top', className)} {...props} /> }

// Slider (simple)
export function Slider({ value, onChange, step = 0.05, min = 0, max = 1 }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  return (
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
  )
}

// Switch (simple)
export function Switch({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn('h-6 w-10 rounded-full p-1 transition-colors', checked ? 'bg-primary' : 'bg-muted')}
    >
      <span className={cn('block h-4 w-4 rounded-full bg-white transition-transform', checked ? 'translate-x-4' : 'translate-x-0')} />
    </button>
  )
}

// Tooltip (very simple)
export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="relative group">
      {children}
      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 mt-1 hidden group-hover:block rounded-md bg-foreground text-background text-xs px-2 py-1 whitespace-nowrap">{label}</span>
    </span>
  )
}

// Sheet/Drawer (simple)
export function Sheet({ open, onOpenChange, children }: { open: boolean; onOpenChange: (v: boolean) => void; children: React.ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={() => onOpenChange(false)} />
      <div className="absolute right-0 top-0 h-full w-full max-w-xl bg-background shadow-xl p-6 overflow-y-auto">{children}</div>
    </div>
  )
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs', className)}>{children}</span>
}


