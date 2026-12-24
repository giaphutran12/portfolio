import {
  type ChangeEvent,
  type Dispatch,
  type FocusEvent,
  type FormEvent,
  type SetStateAction,
  useActionState,
  useRef,
  useState,
  useTransition,
} from 'react'
import { emailSchema, phoneSchema, zodToValidator } from '@/utils/validation'
import type {
  FieldError,
  FormAction,
  FormState,
  UseFormOptions,
  UseFormReturn,
} from './types'

type TextInput = HTMLInputElement | HTMLTextAreaElement

const NO_ERROR: FieldError = { state: false, message: '' }

const validators: Record<string, (value: string) => boolean> = {
  email: zodToValidator(emailSchema),
  phone: zodToValidator(phoneSchema),
}

export function addValidator(id: string, fn: (value: string) => boolean) {
  validators[id] = fn
}

const typeOf = (input: TextInput) =>
  input instanceof HTMLInputElement ? input.type : 'textarea'

const isHidden = (input: TextInput) =>
  input.id === 'hidden' || typeOf(input) === 'hidden'

function accepts(input: TextInput, value: string): boolean {
  const validator = validators[input.id] || validators[typeOf(input)]
  if (validator) return value !== '' && validator(value)
  return value !== '' || !input.required
}

function errorOf(input: TextInput, value: string): FieldError {
  if (accepts(input, value)) return NO_ERROR
  return { state: value !== '', message: `Invalid ${input.id || input.name}` }
}

function setAt<T>(
  set: Dispatch<SetStateAction<T[]>>,
  index: number,
  value: NoInfer<T>
) {
  set((prev) => {
    const next = [...prev]
    next[index] = value
    return next
  })
}

function useInputs(validatesOnBlur: boolean) {
  const [isActive, setIsActive] = useState<boolean[]>([])
  const [isValid, setIsValid] = useState<boolean[]>([])
  const [errors, setErrors] = useState<FieldError[]>([])
  const inputsRef = useRef<(TextInput | null)[]>([])

  const initialize = (index: number, input: TextInput) => {
    setAt(setIsActive, index, false)
    setAt(setIsValid, index, isHidden(input))
    setAt(setErrors, index, NO_ERROR)
  }

  const validate = (index: number, value: string) => {
    const input = inputsRef.current[index]
    if (!input) return
    setAt(setIsValid, index, accepts(input, value))
    setAt(setErrors, index, errorOf(input, value))
  }

  const register = (index: number) => ({
    ref: (input: TextInput | null) => {
      const isNew = !inputsRef.current[index]
      inputsRef.current[index] = input
      if (input && isNew) initialize(index, input)
    },
    onChange: ({ target }: ChangeEvent<TextInput>) => {
      setAt(setIsActive, index, target.value.length > 0)
      if (!validatesOnBlur) validate(index, target.value)
    },
    onBlur: ({ target }: FocusEvent<TextInput>) => {
      if (validatesOnBlur) validate(index, target.value)
    },
  })

  return { register, isActive, isValid, errors }
}

export function useForm<T = unknown>({
  action,
  initialState = null,
  onBlur = false,
  formId = '',
}: UseFormOptions<T>): UseFormReturn<T> {
  const [formState, formAction] = useActionState(
    action as FormAction<unknown>,
    initialState as FormState<unknown> | null
  )
  const [isPending, startTransition] = useTransition()
  const inputs = useInputs(onBlur)
  const { isValid, errors } = inputs

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    if (formId) formData.append('formId', formId)
    startTransition(async () => {
      await formAction(formData)
    })
  }

  return {
    ...inputs,
    formState: formState as FormState<T> | null,
    formAction,
    onSubmit,
    isPending,
    isReady: isValid.every(Boolean) && errors.every(({ state }) => !state),
  }
}
