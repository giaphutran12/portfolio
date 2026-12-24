'use client'

import cn from 'clsx'
import Script, { type ScriptProps } from 'next/script'
import { useEffect, useRef } from 'react'
import s from './form.module.css'

const FORM_CLASSES = {
  ...(s.submit && { submitButtonClass: s.submit }),
  ...(s.error && { errorMessageClass: s.error }),
  ...(s['custom-form'] && { cssClass: s['custom-form'] }),
}

let isScriptLoaded = false

type HubspotForm = {
  formId: string
  target: string
  onSubmit?: (() => void) | undefined
}

function openForm({ formId, target, onSubmit }: HubspotForm) {
  const portalId = process.env.NEXT_PUBLIC_HUBSPOT_PORTAL_ID
  if (!(window.hbspt && isScriptLoaded && portalId)) return false

  window.hbspt.forms.create({
    portalId,
    formId,
    target: `#${target}`,
    ...FORM_CLASSES,
    onFormReady: () => console.log(`Form ${formId} ready in target ${target}`),
    ...(onSubmit && { onFormSubmitted: onSubmit }),
  })
  return true
}

type EmbedHubspotFormProps = {
  strategy?: ScriptProps['strategy']
  formId: string
  target?: string
  className?: string
  onSubmit?: () => void
}

export function EmbedHubspotForm({
  strategy = 'afterInteractive',
  formId,
  target = 'hubspot-form-wrapper',
  className,
  onSubmit,
}: EmbedHubspotFormProps) {
  const formCreatedRef = useRef(false)

  function createForm() {
    if (formCreatedRef.current) return
    formCreatedRef.current = openForm({ formId, target, onSubmit })
  }

  function handleScriptLoad() {
    console.log('Form script loaded')
    isScriptLoaded = true
    createForm()
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: React Compiler handles dependency tracking
  useEffect(() => {
    createForm()
    return () => {
      formCreatedRef.current = false
    }
  }, [formId, target, onSubmit])

  return (
    <div id={target} className={cn(s['hubspot-form'], className)}>
      <Script
        src="https://js.hsforms.net/forms/v2.js"
        id="hubspotScript"
        strategy={strategy}
        onLoad={handleScriptLoad}
        onError={(e) => console.error('Form script error:', e)}
      />
    </div>
  )
}
