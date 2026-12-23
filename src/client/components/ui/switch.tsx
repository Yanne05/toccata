import { Check } from 'lucide-react'
import { Switch as Primitive } from 'radix-ui'
import type { ComponentProps } from 'react'

export function Switch(props: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      className="inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-input bg-muted p-[3px] transition-colors data-[state=checked]:border-foreground data-[state=checked]:bg-primary"
      {...props}
    >
      <Primitive.Thumb className="group flex size-5 items-center justify-center rounded-full bg-input transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-[#14161f]">
        <Check className="size-3 text-white opacity-0 group-data-[state=checked]:opacity-100" strokeWidth={3} aria-hidden />
      </Primitive.Thumb>
    </Primitive.Root>
  )
}
