'use client'

import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import cn from 'clsx'
import type { ComponentProps, ReactNode } from 'react'
import s from './tabs.module.css'

const Root = BaseTabs.Root

type ListProps = ComponentProps<typeof BaseTabs.List> & {
  className?: string
}

function List({ className, ...props }: ListProps) {
  return <BaseTabs.List className={cn(s.list, className)} {...props} />
}

type TabProps = ComponentProps<typeof BaseTabs.Tab> & {
  className?: string
}

function Tab({ className, ...props }: TabProps) {
  return <BaseTabs.Tab className={cn(s.tab, className)} {...props} />
}

type IndicatorProps = ComponentProps<typeof BaseTabs.Indicator> & {
  className?: string
}

function Indicator({ className, ...props }: IndicatorProps) {
  return (
    <BaseTabs.Indicator className={cn(s.indicator, className)} {...props} />
  )
}

type PanelProps = ComponentProps<typeof BaseTabs.Panel> & {
  className?: string
  children?: ReactNode
}

function Panel({ className, children, ...props }: PanelProps) {
  return (
    <BaseTabs.Panel className={cn(s.panel, className)} {...props}>
      {children}
    </BaseTabs.Panel>
  )
}

export const Tabs = {
  Root,
  List,
  Tab,
  Indicator,
  Panel,
}

export {
  Indicator as TabsIndicator,
  List as TabsList,
  Panel as TabsPanel,
  Root as TabsRoot,
  Tab as TabsTab,
}
