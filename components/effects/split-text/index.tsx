'use client'

import cn from 'clsx'
import { SplitText as GSAPSplitText } from 'gsap/SplitText'
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import s from './split-text.module.css'

function findDeepestElement(element: Element | null): Element | null {
  if (!element) return null
  const { children, childNodes } = element
  const [onlyChild] = children
  const isWrapper = children.length === 1 && childNodes.length === 1
  return onlyChild && isWrapper ? findDeepestElement(onlyChild) : element
}

type SplitType = 'lines' | 'words' | 'chars'

function useSplit(type: SplitType, mask: boolean) {
  const nodeRef = useRef<HTMLDivElement>(null)
  const splittedRef = useRef<GSAPSplitText | null>(null)
  const [splittedText, setSplittedText] = useState<GSAPSplitText | null>(null)

  useEffect(() => {
    splittedRef.current?.revert()

    const split = GSAPSplitText.create(findDeepestElement(nodeRef.current), {
      type,
      ...(mask && { mask: type }),
      autoSplit: true,
      wordsClass: 'word',
      linesClass: 'line',
      charsClass: 'char',
      onSplit: (splitted) => {
        splittedRef.current = splitted
        setSplittedText(splitted)
      },
    })

    return () => split.revert()
  }, [type, mask])

  return { nodeRef, splittedRef, splittedText }
}

interface SplitTextRef {
  getNode: () => HTMLElement | null
  getSplitText: () => GSAPSplitText | null
  splittedText: GSAPSplitText | null
}

interface SplitTextProps {
  ref?: RefObject<SplitTextRef | null> | ((node: SplitTextRef | null) => void)
  children: ReactNode
  className?: string
  as?: 'span' | 'div' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p'
  willAppear?: boolean
  type?: SplitType
  mask?: boolean
}

export function SplitText({
  ref,
  children,
  className,
  as: Tag = 'span',
  willAppear = false,
  type = 'words',
  mask = true,
}: SplitTextProps) {
  const { nodeRef, splittedRef, splittedText } = useSplit(type, mask)

  useImperativeHandle(
    ref,
    () => ({
      getSplitText: () => splittedRef.current,
      getNode: () => nodeRef.current,
      splittedText,
    }),
    [splittedRef, nodeRef, splittedText]
  )

  return (
    <Tag
      className={cn(s.splitText, className)}
      ref={nodeRef}
      style={{ opacity: willAppear ? 0 : 1 }}
    >
      {children}
    </Tag>
  )
}
