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
    className={cn(s.positioner, className)}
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

function renderTrigger(children: ReactNode, props: ComponentProps<'span'>) {
  if (isValidElement<Record<string, unknown>>(children)) {
    return cloneElement(children, { ...props })
  }
  return <span {...props}>{children}</span>
}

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
    <Provider>
      <Root {...(delay !== undefined && { delay })}>
        <Trigger render={(props) => renderTrigger(children, props)} />
        <Portal>
          <Positioner side={side}>
            <Popup {...(className && { className })}>
              <Arrow />
              {content}
            </Popup>
          </Positioner>
        </Portal>
      </Root>
    </Provider>
  )
}

Tooltip.Provider = Provider
Tooltip.Root = Root
Tooltip.Trigger = Trigger
Tooltip.Portal = Portal
Tooltip.Positioner = Positioner
Tooltip.Popup = Popup
Tooltip.Arrow = Arrow

export { Tooltip }
