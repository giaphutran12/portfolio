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
import { networkNow } from '@/lib/hooks/use-prefetch'

type CustomLinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  keyof ComponentProps<typeof NextLink> | 'href'
> &
  Omit<ComponentProps<typeof NextLink>, 'href'> & {
    href?: string
    onClick?: (e: MouseEvent<HTMLElement>) => void
    scroll?: boolean
  }

function withoutLinkProps(props: Record<string, unknown>) {
  const { target, rel, 'data-external': _dataExternal, ...rest } = props
  return rest
}

function isOnAnotherHost(href: string): boolean {
  try {
    return new URL(href, window.location.href).host !== window.location.host
  } catch {
    return false
  }
}

function isFastNetwork(): boolean {
  const network = networkNow()
  return !network || (network.effectiveType === '4g' && !network.saveData)
}

function useLinkFacts(href: string | undefined) {
  const [shouldPrefetch, setShouldPrefetch] = useState(false)
  const [isExternal, setIsExternal] = useState(false)
  const [isActive, setIsActive] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    if (href && pathname) setIsActive(pathname === href)
  }, [href, pathname])

  useEffect(() => {
    if (!href) return
    setIsExternal(isOnAnotherHost(href))
    setShouldPrefetch(isFastNetwork())
  }, [href])

  return { shouldPrefetch, isExternal, isActive }
}

export function Link({
  href,
  children,
  onClick,
  scroll = false,
  ...props
}: CustomLinkProps) {
  const { shouldPrefetch, isExternal, isActive } = useLinkFacts(href)

  if (!href && onClick) {
    return (
      <button onClick={onClick} type="button" {...withoutLinkProps(props)}>
        {children}
      </button>
    )
  }

  if (!href) return <div {...withoutLinkProps(props)}>{children}</div>

  if (/^https?:\/\//.test(href) || isExternal) {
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
