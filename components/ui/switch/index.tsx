'use client'

import { Switch as BaseSwitch } from '@base-ui/react/switch'
import cn from 'clsx'
import type { ComponentProps } from 'react'
import s from './switch.module.css'

type SwitchProps = Omit<ComponentProps<typeof BaseSwitch.Root>, 'children'> & {
  label?: string
  className?: string
  labelClassName?: string
}

function Switch({ label, className, labelClassName, ...props }: SwitchProps) {
  const switchElement = (
    <BaseSwitch.Root
      {...(cn(s.root, className) && { className: cn(s.root, className) })}
      {...props}
    >
      <BaseSwitch.Thumb {...(s.thumb && { className: s.thumb })} />
    </BaseSwitch.Root>
  )

  if (!label) {
    return switchElement
  }

  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Base UI switch is wrapped in label for accessibility
    <label className={cn(s.container, labelClassName)}>
      {switchElement}
      <span className={s.label}>{label}</span>
    </label>
  )
}

const Root = ({
  className,
  ...props
}: ComponentProps<typeof BaseSwitch.Root>) => (
  <BaseSwitch.Root className={cn(s.root, className)} {...props} />
)

const Thumb = ({
  className,
  ...props
}: ComponentProps<typeof BaseSwitch.Thumb>) => (
  <BaseSwitch.Thumb className={cn(s.thumb, className)} {...props} />
)

Switch.Root = Root
Switch.Thumb = Thumb

export { Switch }
