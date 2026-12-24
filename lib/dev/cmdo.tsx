'use client'

import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useState } from 'react'
import Orchestra from './orchestra'
import { OrchestraToggle } from './toggle'

const isPaletteShortcut = ({ key, metaKey, ctrlKey }: KeyboardEvent) =>
  key === 'o' && (metaKey || ctrlKey)

const isGridShortcut = ({ key, shiftKey }: KeyboardEvent) =>
  key === 'G' && shiftKey

const toggleGrid = () => Orchestra.setState(({ grid }) => ({ grid: !grid }))

const Toggles = () => (
  <div className="flex gap-4 gap-[4px] rounded-lg p-[4px] [&_button]:grid [&_button]:size-full [&_button]:place-items-center">
    <OrchestraToggle id="grid">🌐</OrchestraToggle>
    <OrchestraToggle id="studio">⚙️</OrchestraToggle>
    <OrchestraToggle id="stats">📈</OrchestraToggle>
    <OrchestraToggle id="dev">🚧</OrchestraToggle>
    <OrchestraToggle id="minimap">🗺️</OrchestraToggle>
    <OrchestraToggle id="webgl" defaultValue={true}>
      🧊
    </OrchestraToggle>
    <OrchestraToggle id="screenshot">📸</OrchestraToggle>
  </div>
)

export function Cmdo() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isPaletteShortcut(event)) {
        event.preventDefault()
        setOpen((open) => !open)
      }
      if (isGridShortcut(event)) {
        event.preventDefault()
        toggleGrid()
      }
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal keepMounted>
        <div id="orchestra">
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-secondary/20 backdrop-blur-[2px] transition-all duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
          <Dialog.Popup className="-translate-1/2 fixed top-1/2 left-1/2 z-99999 rounded-[12px] rounded-lg bg-primary text-gray-900 outline outline-gray-200 transition-all duration-150 data-[ending-style]:scale-90 data-[starting-style]:scale-90 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">
            <Toggles />
          </Dialog.Popup>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
