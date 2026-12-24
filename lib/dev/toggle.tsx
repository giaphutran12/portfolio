import { type HTMLAttributes, type RefObject, useEffect, useState } from 'react'
import Orchestra from './orchestra'

type OrchestraToggleProps = Omit<
  HTMLAttributes<HTMLButtonElement>,
  'id' | 'children' | 'defaultValue'
> & {
  children: string
  id: string
  buttonRef?: RefObject<HTMLButtonElement | null>
  defaultValue?: boolean
}

function useOrchestraValue(id: string, defaultValue: boolean | undefined) {
  useEffect(() => {
    Orchestra.setState((state) => ({ [id]: defaultValue ?? state[id] }))
  }, [defaultValue, id])

  const [isActive, setIsActive] = useState(
    defaultValue ?? Orchestra.getState()[id]
  )

  useEffect(
    () =>
      Orchestra.subscribe(({ [id]: value }) => value, setIsActive, {
        fireImmediately: true,
      }),
    [id]
  )

  return isActive
}

export function OrchestraToggle({
  id,
  children,
  buttonRef,
  defaultValue,
  className,
  ...props
}: OrchestraToggleProps) {
  const isActive = useOrchestraValue(id, defaultValue)
  const toggle = () => Orchestra.setState((state) => ({ [id]: !state[id] }))

  return (
    <button
      type="button"
      {...props}
      onClick={toggle}
      style={{ backgroundColor: isActive ? 'rgba(0, 255, 0, 0.5)' : '' }}
      className="grid size-20 place-items-center rounded-[8px] text-[64px]"
      title={id}
    >
      {children}
    </button>
  )
}
