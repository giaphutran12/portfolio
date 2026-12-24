'use client'

import { AlertDialog as BaseAlertDialog } from '@base-ui/react/alert-dialog'
import cn from 'clsx'
import type { ComponentProps, ReactNode } from 'react'
import s from './alert-dialog.module.css'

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
    <BaseAlertDialog.Root>
      <BaseAlertDialog.Trigger
        render={(props) => {
          if (
            typeof trigger === 'object' &&
            trigger !== null &&
            'type' in trigger
          ) {
            const triggerEl = trigger as React.ReactElement<
              Record<string, unknown>
            >
            return <triggerEl.type {...triggerEl.props} {...props} />
          }
          return <button {...props}>{trigger}</button>
        }}
      />
      <BaseAlertDialog.Portal>
        <BaseAlertDialog.Backdrop
          {...(s.backdrop && { className: s.backdrop })}
        />
        <BaseAlertDialog.Popup
          {...(cn(s.popup, className) && { className: cn(s.popup, className) })}
        >
          <BaseAlertDialog.Title {...(s.title && { className: s.title })}>
            {title}
          </BaseAlertDialog.Title>
          {description && (
            <BaseAlertDialog.Description
              {...(s.description && { className: s.description })}
            >
              {description}
            </BaseAlertDialog.Description>
          )}
          <div className={s.actions}>
            <BaseAlertDialog.Close
              {...(s.cancel && { className: s.cancel })}
              onClick={onCancel}
            >
              {cancelLabel}
            </BaseAlertDialog.Close>
            <BaseAlertDialog.Close
              className={cn(s.confirm, destructive && s.destructive)}
              onClick={onConfirm}
            >
              {confirmLabel}
            </BaseAlertDialog.Close>
          </div>
        </BaseAlertDialog.Popup>
      </BaseAlertDialog.Portal>
    </BaseAlertDialog.Root>
  )
}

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

AlertDialog.Root = Root
AlertDialog.Trigger = Trigger
AlertDialog.Portal = Portal
AlertDialog.Backdrop = Backdrop
AlertDialog.Popup = Popup
AlertDialog.Title = Title
AlertDialog.Description = Description
AlertDialog.Close = Close

export { AlertDialog }
