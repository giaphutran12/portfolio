'use client'

import cn from 'clsx'
import {
  Activity,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useState,
} from 'react'
import s from './dropdown.module.css'

type DropdownProps = {
  className?: string
  placeholder?: string
  defaultValue?: number
  options?: string[]
  onChange?: (value: number) => void
}

export function Dropdown({
  className,
  placeholder = 'Select Option',
  defaultValue,
  options = [],
  onChange,
}: DropdownProps) {
  const [isOpened, setIsOpened] = useState(false)
  const [selected, setSelected] = useState(defaultValue)
  const words = selected && !isOpened ? options[selected] : placeholder

  useEffect(() => {
    const close = () => setIsOpened(false)
    window.addEventListener('click', close, false)
    return () => window.removeEventListener('click', close, false)
  }, [])

  const toggle = (event: MouseEvent) => {
    event.stopPropagation()
    setIsOpened(!isOpened)
  }

  const closeOnEscape = ({ key }: KeyboardEvent) => {
    if (key === 'Escape') setIsOpened(false)
  }

  const select = (index: number) => {
    setSelected(index)
    setIsOpened(false)
    onChange?.(index)
  }

  return (
    <div className={cn(s.dropdown, isOpened && s.isOpened, className)}>
      <button
        type="button"
        className={s.trigger}
        onClick={toggle}
        onKeyDown={closeOnEscape}
      >
        <span>{words}</span>
      </button>
      <Activity mode={isOpened ? 'visible' : 'hidden'}>
        <div
          className={s.options}
          aria-hidden={!isOpened}
          onClick={(event) => event.stopPropagation()}
        >
          {options.map((option, index) => (
            <button
              type="button"
              className={s.option}
              onClick={() => select(index)}
              key={`option-${option}`}
            >
              {option}
            </button>
          ))}
        </div>
      </Activity>
    </div>
  )
}
