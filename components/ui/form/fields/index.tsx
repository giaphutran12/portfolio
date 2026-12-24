'use client'

import { Field } from '@base-ui/react/field'
import cn from 'clsx'
import { type ReactNode, useState } from 'react'
import { useFormContext } from '..'
import s from './fields.module.css'

interface FieldLabelProps {
  label: string | undefined
  className: string | undefined
  required?: boolean
}

function FieldLabel({ label, className, required }: FieldLabelProps) {
  if (!label) return null
  return (
    <Field.Label {...(className && { className })}>
      {label}
      {required && <span aria-hidden="true"> *</span>}
    </Field.Label>
  )
}

interface FieldProps {
  className?: string
  id: string
  name?: string
  label?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  idx: number
}

type FieldFrameProps = Pick<
  FieldProps,
  'className' | 'label' | 'required' | 'disabled' | 'idx'
> & { children: ReactNode }

function FieldFrame({
  className,
  label,
  required = false,
  disabled = false,
  idx,
  children,
}: FieldFrameProps) {
  const { errors, isActive } = useFormContext().state
  const error = errors[idx]

  return (
    <Field.Root
      className={cn(
        s.field,
        isActive[idx] && s.active,
        error?.state && s.error,
        className
      )}
      disabled={disabled}
    >
      <FieldLabel label={label} className={s.label} required={required} />
      {children}
      {error?.state && error.message && (
        <Field.Error {...(s.errorMessage && { className: s.errorMessage })}>
          {error.message}
        </Field.Error>
      )}
    </Field.Root>
  )
}

interface InputFieldProps extends FieldProps {
  type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'url' | 'search'
}

export function InputField({
  type = 'text',
  id,
  name = id,
  placeholder,
  ...frame
}: InputFieldProps) {
  const { register } = useFormContext().actions
  return (
    <FieldFrame {...frame}>
      <Field.Control
        type={type}
        id={id}
        name={name}
        required={frame.required ?? false}
        placeholder={placeholder}
        {...(s.input && { className: s.input })}
        {...register(frame.idx)}
        render={<input />}
      />
    </FieldFrame>
  )
}

interface TextareaFieldProps extends FieldProps {
  rows?: number
}

export function TextareaField({
  id,
  name = id,
  placeholder,
  rows = 4,
  ...frame
}: TextareaFieldProps) {
  const { register } = useFormContext().actions
  return (
    <FieldFrame {...frame}>
      <textarea
        id={id}
        name={name}
        required={frame.required ?? false}
        placeholder={placeholder}
        rows={rows}
        className={s.textarea}
        {...register(frame.idx)}
      />
    </FieldFrame>
  )
}

type CheckboxesFieldProps = {
  className?: string
  options: { label: string; value: string }[]
  idx: number
  name?: string
  label?: string
}

export function CheckboxesField({
  className,
  options,
  idx,
  name = 'interests',
  label = 'Select topics of interest',
}: CheckboxesFieldProps) {
  const { register } = useFormContext().actions
  const [selected, setSelected] = useState<string[]>(['all'])

  const handleToggle = (value: string) => {
    setSelected((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    )
  }

  return (
    <Field.Root className={cn(s.field, s.checkboxGroup, className)}>
      <FieldLabel label={label} className={s.groupLabel} />
      <input
        type="hidden"
        name={name}
        id="hidden"
        value={JSON.stringify(selected)}
        ref={register(idx).ref}
      />
      <div className={s.options}>
        {options.map(({ label, value }) => (
          <button
            key={value}
            className={cn(s.option, selected.includes(value) && s.selected)}
            type="button"
            onClick={() => handleToggle(value)}
          >
            <span>{label}</span>
          </button>
        ))}
      </div>
    </Field.Root>
  )
}

interface SelectorProps<T> {
  props: Omit<T, 'className' | 'idx'>
  className?: string
  idx: number
}

export const InputSelector = {
  inputType: ({
    props,
    className = '',
    idx,
  }: SelectorProps<InputFieldProps>) => (
    <InputField {...props} idx={idx} key={idx} className={className} />
  ),
  multipleOption: ({
    props,
    className = '',
    idx,
  }: SelectorProps<CheckboxesFieldProps>) => (
    <CheckboxesField {...props} idx={idx} key={idx} className={className} />
  ),
}
