'use client'

import cn from 'clsx'
import { createContext, useContext, useEffect, useState } from 'react'
import { mutate } from '@/utils/raf'
import s from './form.module.css'
import { useForm } from './hook'
import type {
  FormAction,
  FormContextStandard,
  FormContextValue,
  FormProps,
  FormState,
  MessagesProps,
  SubmitButtonProps,
} from './types'

const RESET_AFTER_MS = 2000

const FormContext = createContext<FormContextStandard | null>(null)

const hasFailed = (state: FormState | null): state is FormState =>
  state !== null && state.status >= 400

export function useFormContext(): FormContextStandard {
  const context = useContext(FormContext)
  if (!context) {
    throw new Error('useFormContext must be used within a Form')
  }
  return context
}

export function useFormContextLegacy(): FormContextValue {
  const { state, actions } = useFormContext()
  return {
    ...state,
    register: actions.register,
  }
}

export function Form<T = unknown>({
  children,
  action,
  formId,
  onSuccess,
  onError,
  className,
  ...props
}: FormProps<T>) {
  const [key, setKey] = useState<string | null>(null)

  return (
    <FormProvider
      key={key}
      setKey={setKey}
      action={action}
      formId={formId ?? ''}
      {...(onSuccess && { onSuccess })}
      {...(onError && { onError })}
      className={className ?? ''}
      {...props}
    >
      {children}
    </FormProvider>
  )
}

type FormProviderProps<T> = FormProps<T> & {
  setKey: (key: string | null) => void
}

function useOutcome<T>(
  formState: FormState<unknown> | null,
  {
    onSuccess,
    onError,
    setKey,
  }: Pick<FormProviderProps<T>, 'onSuccess' | 'onError' | 'setKey'>
) {
  useEffect(() => {
    if (!formState) return
    if (formState.status === 200) {
      onSuccess?.(formState as FormState<T>)
      mutate(() => {
        setTimeout(() => setKey(crypto.randomUUID()), RESET_AFTER_MS)
      })
    } else if (hasFailed(formState)) onError?.(formState as FormState<T>)
  }, [formState, onSuccess, onError, setKey])
}

function FormProvider<T = unknown>({
  children,
  setKey,
  formId,
  action,
  onSuccess,
  onError,
  className,
  ...props
}: FormProviderProps<T>) {
  const { formAction, onSubmit, register, ...state } = useForm({
    action: action as FormAction<unknown>,
    ...(formId && { formId }),
    initialState: null,
  })

  useOutcome<T>(state.formState, {
    setKey,
    ...(onSuccess && { onSuccess }),
    ...(onError && { onError }),
  })

  const contextValue: FormContextStandard = {
    state,
    actions: { register, resetForm: () => setKey(crypto.randomUUID()) },
    meta: { formId: formId ?? '' },
  }

  return (
    <FormContext.Provider value={contextValue}>
      <form
        className={cn(s.form, className)}
        action={formAction}
        onSubmit={onSubmit}
        {...props}
      >
        {children}
      </form>
    </FormContext.Provider>
  )
}

export function SubmitButton({
  className,
  children,
  defaultText = 'Submit',
  pendingText = 'Submitting...',
  successText = 'Success!',
  errorText = 'Error',
  ...props
}: SubmitButtonProps) {
  const { isReady, isPending, formState } = useFormContext().state
  const [buttonText, setButtonText] = useState(defaultText)
  const isSuccess = formState?.status === 200
  const isError = hasFailed(formState)
  const isDisabled = !isReady || isPending

  useEffect(() => {
    if (isSuccess) setButtonText(successText)
    else if (isError) setButtonText(errorText)
    else if (isPending) setButtonText(pendingText)
    else setButtonText(children?.toString() ?? defaultText)
  }, [
    isPending,
    isSuccess,
    isError,
    successText,
    errorText,
    pendingText,
    defaultText,
    children,
  ])

  return (
    <button
      type="submit"
      aria-disabled={isDisabled}
      onClick={(event) => {
        if (isDisabled) event.preventDefault()
      }}
      className={cn(
        className,
        s.submit,
        !isReady && s.disabled,
        isPending && s.pending,
        isSuccess && s.submitted,
        isError && s.error
      )}
      {...props}
    >
      <span>{buttonText}</span>
    </button>
  )
}

export function Messages({ className, ...props }: MessagesProps) {
  const { errors, formState } = useFormContext().state
  const allErrors = errors.filter((e) => e.state).map((e) => e.message)
  if (hasFailed(formState)) allErrors.push(formState.message)
  if (allErrors.length === 0) return null

  return (
    <div className={cn(s.messages, className)} {...props}>
      {allErrors.map((message) => (
        <p className={cn('p-xs', s.error)} key={message}>
          {message}
        </p>
      ))}
    </div>
  )
}

export { useForm } from './hook'
export type {
  FormAction,
  FormContextActions,
  FormContextMeta,
  FormContextStandard,
  FormContextState,
  FormState,
} from './types'
