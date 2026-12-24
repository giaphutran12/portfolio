'use client'

import { usePathname } from 'next/navigation'
import { createContext, useContext, useEffect, useState } from 'react'
import type { Themes } from '@/styles/colors'
import { type ThemeName, themes } from '@/styles/config'
import type { StandardContext } from '@/utils/context'

export interface ThemeState {
  name: ThemeName
  theme: Themes[ThemeName]
}

export interface ThemeActions {
  setTheme: (theme: ThemeName) => void
}

export type ThemeContextStandard = StandardContext<ThemeState, ThemeActions>

export interface ThemeContextLegacyType {
  name: ThemeName
  theme: Themes[ThemeName]
  setThemeName: (theme: ThemeName) => void
}

const ThemeContextInternal = createContext<ThemeContextStandard | null>(null)

export const ThemeContext = ThemeContextInternal

export function useTheme(): ThemeContextStandard {
  const context = useContext(ThemeContextInternal)
  if (!context) {
    throw new Error('useTheme must be used within a Theme provider')
  }
  return context
}

export function useThemeLegacy(): ThemeContextLegacyType {
  const { state, actions } = useTheme()
  return {
    name: state.name,
    theme: state.theme,
    setThemeName: actions.setTheme,
  }
}

function useCurrentTheme(theme: ThemeName, isGlobal: boolean | undefined) {
  const pathname = usePathname()
  const [currentTheme, setCurrentTheme] = useState(theme)

  useEffect(() => {
    setCurrentTheme(theme)
  }, [theme])

  // biome-ignore lint/correctness/useExhaustiveDependencies: we need to trigger on path change
  useEffect(() => {
    if (!isGlobal) return
    document.documentElement.setAttribute('data-theme', currentTheme)
  }, [pathname, currentTheme, isGlobal])

  return [currentTheme, setCurrentTheme] as const
}

interface ThemeProps {
  children: React.ReactNode
  theme: ThemeName
  global?: boolean
}

export function Theme({ children, theme, global }: ThemeProps) {
  const [name, setTheme] = useCurrentTheme(theme, global)

  const contextValue: ThemeContextStandard = {
    state: { name, theme: themes[name] },
    actions: { setTheme },
  }

  return (
    <>
      {global && (
        <script>
          {`document.documentElement.setAttribute('data-theme', '${name}');`}
        </script>
      )}
      <ThemeContextInternal.Provider value={contextValue}>
        {children}
      </ThemeContextInternal.Provider>
    </>
  )
}
