'use client'

import cn from 'clsx'
import type { LenisOptions } from 'lenis'
import { ReactTempus } from 'tempus/react'
import { Footer } from '@/components/layout/footer'
import { Header } from '@/components/layout/header'
import { Lenis } from '@/components/layout/lenis'
import { Theme } from '@/components/layout/theme'
import { RealViewport } from '@/components/ui/real-viewport'
import { AnimationRuntime } from '@/lib/features'
import { TransformProvider } from '@/lib/hooks/use-transform'
import type { ThemeName } from '@/styles/config'
import { Canvas } from '@/webgl/components/canvas'

interface WrapperProps extends React.HTMLAttributes<HTMLDivElement> {
  theme?: ThemeName
  lenis?: boolean | LenisOptions
  webgl?: boolean
}

export function Wrapper({
  children,
  theme = 'dark',
  className,
  lenis = true,
  webgl = false,
  ...props
}: WrapperProps) {
  return (
    <Theme theme={theme} global>
      <RealViewport />
      <Header />
      <TransformProvider>
        <Canvas root={webgl}>
          <main
            id="main-content"
            className={cn('relative z-20 flex grow flex-col', className)}
            {...props}
          >
            {children}
          </main>
        </Canvas>
      </TransformProvider>
      <Footer />
      {lenis && (
        <Lenis
          root
          syncScrollTrigger
          options={typeof lenis === 'object' ? lenis : {}}
        />
      )}
      <AnimationRuntime />
      <ReactTempus patch />
    </Theme>
  )
}
