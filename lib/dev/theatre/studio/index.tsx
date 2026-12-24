'use client'

import '@theatre/core'
import type { IStudio } from '@theatre/studio'
import { useEffect } from 'react'
import s from './studio.module.css'

let studio: IStudio | undefined

if (typeof window !== 'undefined') {
  studio = require('@theatre/studio').default
}

function openStudio() {
  if (!studio) return

  studio.initialize()
  studio.ui.restore()
  console.log('Theatre: Studio initialized')
}

function closeStudio() {
  studio?.ui.hide()
}

function downloadProject() {
  const id = window.THEATRE_PROJECT_ID
  if (!(studio && id)) return

  const json = JSON.stringify(studio.createContentOfSaveFile(id))
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new File([json], 'config.json', { type: 'application/json' })
  )
  link.download = `${id}-${new Date().toISOString().slice(0, 19)}`
  link.click()
}

export function Studio() {
  useEffect(() => {
    openStudio()
    return closeStudio
  }, [])

  return (
    <div className={s.studio}>
      <button type="button" onClick={downloadProject} className={s.save}>
        💾
      </button>
    </div>
  )
}
