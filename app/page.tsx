import { PortfolioShell } from '@/components/layout/portfolio-shell'
import { About } from '@/components/sections/about'
import { Activities } from '@/components/sections/activities'
import { Contact } from '@/components/sections/contact'
import { Experience } from '@/components/sections/experience'
import { Hero } from '@/components/sections/hero'
import { Projects } from '@/components/sections/projects'

export default function Home() {
  return (
    <PortfolioShell>
      <Hero />
      <About />
      <Projects />
      <Experience />
      <Activities />
      <Contact />
    </PortfolioShell>
  )
}
