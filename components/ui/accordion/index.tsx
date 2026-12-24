'use client'

import { Collapsible } from '@base-ui/react/collapsible'
import cn from 'clsx'
import { useResizeObserver } from 'hamo'
import {
  Activity,
  createContext,
  type Dispatch,
  type HTMLAttributes,
  type PropsWithChildren,
  type ReactNode,
  type Ref,
  type SetStateAction,
  useContext,
  useId,
  useImperativeHandle,
  useState,
} from 'react'
import s from './accordion.module.css'

const AccordionsGroupContext = createContext(
  {} as {
    currentId: string | undefined
    setCurrentId: Dispatch<SetStateAction<string | undefined>>
  }
)
const AccordionContext = createContext(
  {} as { isOpen: boolean; toggle: () => void; id: string }
)

function useAccordionsGroupContext() {
  return useContext(AccordionsGroupContext)
}

function useAccordionContext() {
  return useContext(AccordionContext)
}

function Group({ children }: PropsWithChildren) {
  const [currentId, setCurrentId] = useState<string | undefined>()

  return (
    <AccordionsGroupContext.Provider value={{ currentId, setCurrentId }}>
      {children}
    </AccordionsGroupContext.Provider>
  )
}

type RootProps = {
  className?: string
  children?: ReactNode | ((props: { isOpen: boolean }) => ReactNode)
  ref?: Ref<{ toggle: () => void }>
  defaultOpen?: boolean
}

function Root({ children, className, ref, defaultOpen = false }: RootProps) {
  const id = useId()
  const { currentId, setCurrentId } = useAccordionsGroupContext()

  const hasGroup = setCurrentId !== undefined
  const [localOpen, setLocalOpen] = useState(defaultOpen)

  const isOpen = hasGroup ? currentId === id : localOpen

  const toggle = () => {
    if (hasGroup) {
      setCurrentId((prev) => (prev === id ? undefined : id))
    } else {
      setLocalOpen((prev) => !prev)
    }
  }

  useImperativeHandle(ref, () => ({
    toggle,
  }))

  return (
    <AccordionContext.Provider value={{ isOpen, toggle, id }}>
      <Collapsible.Root
        open={isOpen}
        onOpenChange={() => toggle()}
        className={cn(s.accordion, className)}
      >
        {typeof children === 'function' ? children({ isOpen }) : children}
      </Collapsible.Root>
    </AccordionContext.Provider>
  )
}

function Button({
  children,
  className,
  style,
  ...props
}: HTMLAttributes<HTMLButtonElement>) {
  return (
    <Collapsible.Trigger
      className={cn(s.button, className)}
      {...(style && { style })}
      {...props}
    >
      {children}
    </Collapsible.Trigger>
  )
}

function Body({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  const { isOpen } = useAccordionContext()
  const [setRectRef, entry] = useResizeObserver()

  return (
    <Collapsible.Panel
      className={cn(s.body, isOpen && s.isOpen)}
      style={{
        height: `${isOpen ? entry?.contentRect.height : 0}px`,
      }}
    >
      <div ref={setRectRef}>
        <Activity mode={isOpen ? 'visible' : 'hidden'}>
          <div className={className}>{children}</div>
        </Activity>
      </div>
    </Collapsible.Panel>
  )
}

export { Body, Button, Group, Root }

export const Accordion = {
  Group,
  Root,
  Button,
  Body,
}
