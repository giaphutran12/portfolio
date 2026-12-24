'use client'

import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog'
import cn from 'clsx'
import {
  type ComponentProps,
  cloneElement,
  isValidElement,
  type ReactNode,
} from 'react'
import s from './alert-dialog.module.css'

const Root = BaseAlertDialog.Root
const Trigger = BaseAlertDialog.Trigger
const Portal = BaseAlertDialog.Portal

const Backdrop = ({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Backdrop>) => (
  <BaseAlertDialog.Backdrop className={cn(s.backdrop, className)} {...props} />
)

const Popup = ({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Popup>) => (
  <BaseAlertDialog.Popup className={cn(s.popup, className)} {...props} />
)

const Title = ({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Title>) => (
  <BaseAlertDialog.Title className={cn(s.title, className)} {...props} />
)

const Description = ({
  className,
  ...props
}: ComponentProps<typeof BaseAlertDialog.Description>) => (
  <BaseAlertDialog.Description
    className={cn(s.description, className)}
    {...props}
  />
)

const Close = BaseAlertDialog.Close

function renderTrigger(trigger: ReactNode, props: ComponentProps<'button'>) {
  if (isValidElement<Record<string, unknown>>(trigger)) {
    return cloneElement(trigger, { ...props })
  }
  return <button {...props}>{trigger}</button>
}

type AlertDialogProps = {
  trigger: ReactNode
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm?: () => void
  onCancel?: () => void
  destructive?: boolean
  className?: string
}

function AlertDialog({
  trigger,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  destructive = false,
  className,
}: AlertDialogProps) {
  return (
    <Root>
      <Trigger render={(props) => renderTrigger(trigger, props)} />
      <Portal>
        <Backdrop />
        <Popup {...(className && { className })}>
          <Title>{title}</Title>
          {description && <Description>{description}</Description>}
          <div className={s.actions}>
            <Close className={cn(s.cancel)} onClick={onCancel}>
              {cancelLabel}
            </Close>
            <Close
              className={cn(s.confirm, destructive && s.destructive)}
              onClick={onConfirm}
            >
              {confirmLabel}
            </Close>
          </div>
        </Popup>
      </Portal>
    </Root>
  )
}

AlertDialog.Root = Root
AlertDialog.Trigger = Trigger
AlertDialog.Portal = Portal
AlertDialog.Backdrop = Backdrop
AlertDialog.Popup = Popup
AlertDialog.Title = Title
AlertDialog.Description = Description
AlertDialog.Close = Close

export { AlertDialog }
