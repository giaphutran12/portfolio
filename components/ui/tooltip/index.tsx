'use client'

import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import cn from 'clsx'
import {
  type ComponentProps,
  cloneElement,
  isValidElement,
  type ReactNode,
} from 'react'
import s from './tooltip.module.css'

type TooltipProps = {
  content: ReactNode
  children: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
  className?: string
  delay?: number
}

function Tooltip({
  content,
  children,
  side = 'top',
  className,
  delay,
}: TooltipProps) {
  return (
    <BaseTooltip.Provider>
      <BaseTooltip.Root {...(delay !== undefined ? { delay } : {})}>
        <BaseTooltip.Trigger
          render={(triggerProps) => {
            if (isValidElement(children)) {
              return cloneElement(children, {
                ...triggerProps,
              } as Record<string, unknown>)
            }
            return <span {...triggerProps}>{children}</span>
          }}
        />
        <BaseTooltip.Portal>
          <BaseTooltip.Positioner
            side={side}
            sideOffset={8}
            {...(s.positioner && { className: s.positioner })}
          >
            <BaseTooltip.Popup
              {...(cn(s.popup, className) && {
                className: cn(s.popup, className),
              })}
            >
              <BaseTooltip.Arrow {...(s.arrow && { className: s.arrow })} />
              {content}
            </BaseTooltip.Popup>
          </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
      </BaseTooltip.Root>
    </BaseTooltip.Provider>
  )
}

const Provider = BaseTooltip.Provider
const Root = BaseTooltip.Root
const Trigger = BaseTooltip.Trigger
const Portal = BaseTooltip.Portal
const Positioner = ({
  className,
  sideOffset = 8,
  ...props
}: ComponentProps<typeof BaseTooltip.Positioner>) => (
  <BaseTooltip.Positioner
    {...(cn(s.positioner, className) && {
      className: cn(s.positioner, className),
    })}
    sideOffset={sideOffset}
    {...props}
  />
)
const Popup = ({
  className,
  ...props
}: ComponentProps<typeof BaseTooltip.Popup>) => (
  <BaseTooltip.Popup className={cn(s.popup, className)} {...props} />
)
const Arrow = ({
  className,
  ...props
}: ComponentProps<typeof BaseTooltip.Arrow>) => (
  <BaseTooltip.Arrow className={cn(s.arrow, className)} {...props} />
)

Tooltip.Provider = Provider
Tooltip.Root = Root
Tooltip.Trigger = Trigger
Tooltip.Portal = Portal
Tooltip.Positioner = Positioner
Tooltip.Popup = Popup
Tooltip.Arrow = Arrow

export { Tooltip }
