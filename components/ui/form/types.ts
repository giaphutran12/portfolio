import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { StandardContext } from '@/utils/context'

export type FormState<T = unknown> = {
  status: number
  message: string
  data?: T
  fieldErrors?: Record<string, string>
}

export type FormAction<T = unknown> = (
  prevState: FormState<T> | null,
  formData: FormData
) => Promise<FormState<T>>

export type FieldError = {
  state: boolean
  message: string
}

export type RegisterParams = {
  id: string
  required?: boolean
  message?: string
  validation?: (value: string) => boolean
}

export interface UseFormOptions<T = unknown> {
  action: FormAction<T>
  initialState?: FormState<T> | null
  onBlur?: boolean
  formId?: string
}

export interface UseFormReturn<T = unknown> {
  formState: FormState<T> | null
  formAction: (formData: FormData) => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  register: (index: number) => {
    ref: (node: HTMLInputElement | HTMLTextAreaElement | null) => void
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => void
    onBlur: (
      e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => void
  }
  isActive: boolean[]
  isValid: boolean[]
  isPending: boolean
  isReady: boolean
  errors: FieldError[]
}

export interface FormProps<T = unknown>
  extends Omit<ComponentPropsWithoutRef<'form'>, 'action' | 'onError'> {
  children: ReactNode
  className?: string
  action: FormAction<T>
  formId?: string
  onSuccess?: (state: FormState<T>) => void
  onError?: (state: FormState<T>) => void
}

export interface FormContextState<T = unknown> {
  formState: FormState<T> | null
  isPending: boolean
  isReady: boolean
  isActive: boolean[]
  isValid: boolean[]
  errors: FieldError[]
}

export interface FormContextActions<T = unknown> {
  register: UseFormReturn<T>['register']
  resetForm: () => void
}

export interface FormContextMeta {
  formId: string
}

export type FormContextStandard<T = unknown> = StandardContext<
  FormContextState<T>,
  FormContextActions<T>,
  FormContextMeta
>

export interface FormContextValue<T = unknown> {
  formState: FormState<T> | null
  isPending: boolean
  isReady: boolean
  isActive: boolean[]
  isValid: boolean[]
  errors: FieldError[]
  register: UseFormReturn<T>['register']
}

export interface SubmitButtonProps
  extends Omit<ComponentPropsWithoutRef<'button'>, 'children'> {
  children?: ReactNode
  className?: string
  defaultText?: string
  pendingText?: string
  successText?: string
  errorText?: string
}

export interface MessagesProps extends ComponentPropsWithoutRef<'div'> {
  className?: string
}

export interface BaseFieldProps {
  className?: string
  id: string
  name?: string
  label?: ReactNode
  defaultValue?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  validation?: (value: string) => boolean
}

export interface InputProps extends BaseFieldProps {
  type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'url' | 'search'
}

export interface TextareaProps extends BaseFieldProps {
  rows?: number
}

export interface CheckboxFieldProps
  extends Omit<BaseFieldProps, 'placeholder'> {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
}
