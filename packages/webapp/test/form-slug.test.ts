// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { getFormShareURL, normalizeFormSlug } from '@/utils'

import { getFormsBasePath, getGraphqlApiUrl, getUploadApiUrl } from '@/consts/env'

describe('form slug share URLs', () => {
  afterEach(() => {
    delete (window as any).heyform
  })

  it('uses /form/:formId when no custom slug is set', () => {
    expect(getFormShareURL('https://example.com/forms', 'AbCd1234')).toBe(
      'https://example.com/forms/form/AbCd1234'
    )
    expect(getFormShareURL('https://forms.example.com/', 'AbCd1234', '')).toBe(
      'https://forms.example.com/form/AbCd1234'
    )
    expect(getFormShareURL('https://forms.example.com///', 'AbCd1234', '   ')).toBe(
      'https://forms.example.com/form/AbCd1234'
    )
  })

  it('uses <prefix>/:slug when a custom slug is configured', () => {
    expect(getFormShareURL('https://example.com/forms', 'AbCd1234', 'waitlist')).toBe(
      'https://example.com/forms/waitlist'
    )
    expect(getFormShareURL('https://example.com/forms/', 'AbCd1234', '  Contact-Us  ')).toBe(
      'https://example.com/forms/contact-us'
    )
  })

  it('normalizes slug input cleanly', () => {
    expect(normalizeFormSlug('  My-Slug ')).toBe('my-slug')
    expect(normalizeFormSlug(undefined)).toBe('')
    expect(normalizeFormSlug(null)).toBe('')
  })

  it('derives subpath base path and cross-origin API URLs from window.heyform', () => {
    ;(window as any).heyform = {
      formsURL: 'https://example.com/forms',
      formsBasePath: '/forms',
      apiBaseURL: 'https://forms.example.com'
    }

    expect(getFormsBasePath()).toBe('/forms')
    expect(getGraphqlApiUrl()).toBe('https://forms.example.com/graphql')
    expect(getUploadApiUrl()).toBe('https://forms.example.com/api/upload')
  })
})
