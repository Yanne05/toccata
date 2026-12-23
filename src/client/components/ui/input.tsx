import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const controlClass =
  'h-11 w-full rounded-md border border-input bg-card px-3 text-base text-foreground transition-colors placeholder:text-muted-foreground hover:border-foreground aria-invalid:border-destructive aria-invalid:border-2'

export const Input = ({ className, ...props }: ComponentProps<'input'>) => (
  <input className={cn(controlClass, className)} {...props} />
)
