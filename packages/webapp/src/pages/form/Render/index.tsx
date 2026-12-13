import { locales } from '@heyform-inc/form-renderer/src'
import { FormModel } from '@heyform-inc/shared-types-enums'
import { useEffect, useState } from 'react'

import {
  getFormLanguage,
  getInitialFormLanguage,
  getLinkedFormLanguage,
  replaceFormLanguageInURL
} from './utils/brower-language'
import { setFormMetadata } from './utils/metadata'
import { FormService } from '@/services'
import { useParam, useQuery } from '@/utils'

import { Async } from '@/components'
import '@/styles/render.scss'
import { FormThemeSettings } from '@/types'

import { Renderer } from './components/Renderer'

const LANGUAGES = Object.keys(locales)

export default function FormRender() {
  const { formId, slug } = useParam()
  const query = useQuery()

  const [form, setForm] = useState<FormModel | null>(null)
  const [locale, setLocale] = useState<string>()

  useEffect(() => {
    if (form) {
      return setFormMetadata(form.name, (form.themeSettings as FormThemeSettings)?.favicon)
    }
  }, [form])

  async function fetchData() {
    setForm(null)

    const result = slug
      ? await FormService.publicFormBySlug(slug)
      : await FormService.publicForm(formId)

    setForm(result)
    const language = getFormLanguage(LANGUAGES, getInitialFormLanguage(result.settings, query.lang))
    setLocale(language)
    // A language the form doesn't have is dropped from the link; one it has keeps its own code
    if (query.lang) replaceFormLanguageInURL(getLinkedFormLanguage(result.settings, query.lang))

    return true
  }

  return (
    <Async
      fetch={fetchData}
      refreshDeps={[formId, slug]}
      errorRender={() => (
        <div className="flex min-h-screen items-center justify-center px-6 text-center">
          <div className="space-y-2">
            <h1 className="text-xl font-semibold">Form not found</h1>
            <p className="text-secondary text-sm">
              This form link is invalid or is no longer available at this address.
            </p>
          </div>
        </div>
      )}
    >
      {form && (
        <div id="heyform-render-root">
          <Renderer form={form} query={query} locale={locale!} />
        </div>
      )}
    </Async>
  )
}
