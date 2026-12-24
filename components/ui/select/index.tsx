'use client'

import { Select as BaseSelect } from '@base-ui/react/select'
import cn from 'clsx'
import type { ComponentProps, ReactNode } from 'react'
import s from './select.module.css'

const Root = BaseSelect.Root
const Trigger = ({
  className,
  ...props
}: ComponentProps<typeof BaseSelect.Trigger>) => (
  <BaseSelect.Trigger className={cn(s.trigger, className)} {...props} />
)
const Value = BaseSelect.Value
const Icon = BaseSelect.Icon
const Portal = BaseSelect.Portal
const Positioner = BaseSelect.Positioner
const Popup = ({
  className,
  ...props
}: ComponentProps<typeof BaseSelect.Popup>) => (
  <BaseSelect.Popup className={cn(s.popup, className)} {...props} />
)
const Item = ({
  className,
  ...props
}: ComponentProps<typeof BaseSelect.Item>) => (
  <BaseSelect.Item className={cn(s.option, className)} {...props} />
)
const ItemIndicator = BaseSelect.ItemIndicator
const ItemText = BaseSelect.ItemText
const Group = BaseSelect.Group
const GroupLabel = BaseSelect.GroupLabel
const Separator = BaseSelect.Separator
const Arrow = BaseSelect.Arrow

function ChevronIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 4.5L6 7.5L9 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

type Option<T = string> = {
  value: T
  label: string
  disabled?: boolean
}

function OptionItem({ value, label, disabled }: Option) {
  return (
    <Item
      className="grid select-none items-center gap-2 py-2 pr-4 pl-2.5 outline-none"
      value={value}
      {...(disabled !== undefined && { disabled })}
    >
      <ItemIndicator className="col-start-1">✓</ItemIndicator>
      <ItemText className="col-start-2">{label}</ItemText>
    </Item>
  )
}

type SelectProps<T = string> = {
  className?: string
  label?: string
  options?: Option<T>[]
  placeholder?: string
  icon?: ReactNode
  value?: T
  defaultValue?: T
  onValueChange?: (value: T) => void
  disabled?: boolean
  name?: string
  required?: boolean
}

function Select<T extends string = string>({
  className,
  label,
  options = [],
  placeholder = 'Select an option',
  icon,
  value,
  defaultValue,
  onValueChange,
  disabled,
  name,
  required,
}: SelectProps<T>) {
  return (
    <Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next as T)
      }}
      {...(disabled !== undefined && { disabled })}
      {...(name && { name })}
      {...(required !== undefined && { required })}
    >
      {label && (
        <span className={s.label}>
          {label}
          {required && <span aria-hidden="true"> *</span>}
        </span>
      )}
      <Trigger
        className={cn(
          'flex h-10 min-w-36 select-none items-center justify-between gap-3 rounded-md border pr-3 pl-3.5',
          className
        )}
      >
        <Value>{(state) => state?.value || placeholder}</Value>
        <Icon className="flex">{icon ?? <ChevronIcon />}</Icon>
      </Trigger>
      <Portal>
        <Positioner className="outline-none" sideOffset={8}>
          <Popup>
            {options.map((option) => (
              <OptionItem key={option.value} {...option} />
            ))}
          </Popup>
        </Positioner>
      </Portal>
    </Root>
  )
}

Select.Root = Root
Select.Trigger = Trigger
Select.Value = Value
Select.Icon = Icon
Select.Portal = Portal
Select.Positioner = Positioner
Select.Popup = Popup
Select.Item = Item
Select.ItemIndicator = ItemIndicator
Select.ItemText = ItemText
Select.Group = Group
Select.GroupLabel = GroupLabel
Select.Separator = Separator
Select.Arrow = Arrow

export { Select }

export {
  Arrow as SelectArrow,
  Group as SelectGroup,
  GroupLabel as SelectGroupLabel,
  Icon as SelectIcon,
  Item as SelectItem,
  ItemIndicator as SelectItemIndicator,
  ItemText as SelectItemText,
  Popup as SelectPopup,
  Portal as SelectPortal,
  Positioner as SelectPositioner,
  Root as SelectRoot,
  Separator as SelectSeparator,
  Trigger as SelectTrigger,
  Value as SelectValue,
}
