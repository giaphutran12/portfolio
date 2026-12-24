'use client'

import NextLink from 'next/link'
import { usePathname } from 'next/navigation'
import {
  type AnchorHTMLAttributes,
  type ComponentProps,
  type MouseEvent,
  useEffect,
  useState,
} from 'react'

function getButtonProps(props: Record<string, unknown>) {
  const {
    href,
    target,
    rel,
    'data-external': _dataExternal,
    ...buttonProps
  } = props
  return buttonProps
}

function getDivProps(props: Record<string, unknown>) {
  const {
    href,
    target,
    rel,
    onClick,
    'data-external': _dataExternal,
    ...divProps
  } = props
  return divProps
}

type CustomLinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  keyof ComponentProps<typeof NextLink> | 'href'
> &
  Omit<ComponentProps<typeof NextLink>, 'href'> & {
    href?: string
    onClick?: (e: MouseEvent<HTMLElement>) => void
    scroll?: boolean
  }

export function Link({
  href,
  children,
  onClick,
  scroll = false,
  ...props
}: CustomLinkProps) {
  const [shouldPrefetch, setShouldPrefetch] = useState(false)
  const [isExternal, setIsExternal] = useState(false)
  const [isActive, setIsActive] = useState(false)

  const pathname = usePathname()

  useEffect(() => {
    if (href && pathname) {
      setIsActive(pathname === href)
    }
  }, [href, pathname])

  useEffect(() => {
    if (!href) return

    try {
      const url = new URL(href, window.location.href)
      setIsExternal(url.host !== window.location.host)
    } catch {
      setIsExternal(false)
    }

    const connection = (
      navigator as Navigator & {
        connection?: { effectiveType: string; saveData: boolean }
      }
    ).connection
    if (connection) {
      const { effectiveType, saveData } = connection
      setShouldPrefetch(effectiveType === '4g' && !saveData)
    } else {
      setShouldPrefetch(true)
    }
  }, [href])

  if (!href && onClick) {
    return (
      <button
        onClick={(e: MouseEvent<HTMLButtonElement>) => onClick(e)}
        type="button"
        {...getButtonProps(props)}
      >
        {children}
      </button>
    )
  }

  if (!href) {
    return <div {...getDivProps(props)}>{children}</div>
  }

  const isExternalSSR =
    href.startsWith('http://') || href.startsWith('https://')

  if (isExternalSSR || isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-external
        onClick={onClick}
        {...props}
      >
        {children}
      </a>
    )
  }

  return (
    <NextLink
      href={href as ComponentProps<typeof NextLink>['href']}
      prefetch={shouldPrefetch}
      scroll={scroll}
      data-active={isActive || undefined}
      {...(onClick && { onClick })}
      {...props}
    >
      {children}
    </NextLink>
  )
}
