import { BadRequestException } from '@nestjs/common'
import assert from 'assert'

import { PublicFormResolver } from '../src/resolver/form/form-detail.resolver'
import { UpdateFormResolver } from '../src/resolver/form/update-form.resolver'
import { FormService } from '../src/service/form.service'
import {
  assertValidFormSlug,
  getFormsBasePath,
  isDashboardBlockedOnFormsHost,
  isFormsDomainRequest,
  isSplitFormsDomain,
  isValidFormSlug,
  normalizeFormSlug,
  rewriteStaticAssetUrls
} from '../src/utils/form-slug'

import { DuplicateKeyError } from '../src/database/duplicate-key-error'
import { formWrites } from './repository/form-fixture'

function testSlugValidationAndNormalization() {
  assert.strictEqual(normalizeFormSlug(undefined), null)
  assert.strictEqual(normalizeFormSlug(null), null)
  assert.strictEqual(normalizeFormSlug('   '), null)
  assert.strictEqual(normalizeFormSlug('  Contact-Us '), 'contact-us')

  assert.strictEqual(isValidFormSlug('contact-us'), true)
  assert.strictEqual(isValidFormSlug('Waitlist-2026'), true)
  assert.strictEqual(isValidFormSlug('qa'), true)
  assert.strictEqual(isValidFormSlug('a'), false)
  assert.strictEqual(isValidFormSlug('-leading'), false)
  assert.strictEqual(isValidFormSlug('trailing-'), false)
  assert.strictEqual(isValidFormSlug('double--hyphen'), false)
  assert.strictEqual(isValidFormSlug('under_score'), false)
  assert.strictEqual(isValidFormSlug('slash/path'), false)
  assert.strictEqual(isValidFormSlug('login'), false)
  assert.strictEqual(isValidFormSlug('workspace'), false)
  assert.strictEqual(isValidFormSlug('mcp'), false)
  assert.strictEqual(isValidFormSlug('form'), false)
  assert.strictEqual(isValidFormSlug('a'.repeat(65)), false)

  assert.strictEqual(assertValidFormSlug(''), null)
  assert.strictEqual(assertValidFormSlug(null), null)
  assert.strictEqual(assertValidFormSlug('My-Form'), 'my-form')

  assert.throws(() => assertValidFormSlug('a'), BadRequestException)
  assert.throws(() => assertValidFormSlug('bad--slug'), BadRequestException)
  assert.throws(() => assertValidFormSlug('login'), /reserved/i)
}

function testSplitDomainHelpers() {
  const appUrl = 'https://app.example.com'
  const formsUrl = 'https://forms.example.com'

  assert.strictEqual(isSplitFormsDomain(appUrl, formsUrl), true)
  assert.strictEqual(isSplitFormsDomain(appUrl, appUrl), false)

  assert.strictEqual(
    isFormsDomainRequest({ hostname: 'forms.example.com' }, appUrl, formsUrl),
    true
  )
  assert.strictEqual(isFormsDomainRequest({ hostname: 'app.example.com' }, appUrl, formsUrl), false)

  assert.strictEqual(
    isDashboardBlockedOnFormsHost({ hostname: 'forms.example.com' }, appUrl, formsUrl),
    true
  )
  assert.strictEqual(
    isDashboardBlockedOnFormsHost({ hostname: 'app.example.com' }, appUrl, formsUrl),
    false
  )
  assert.strictEqual(
    isDashboardBlockedOnFormsHost({ hostname: 'app.example.com' }, appUrl, appUrl),
    false
  )

  // Same hostname, distinct ports (local dev)
  const localApp = 'http://localhost:3000'
  const localForms = 'http://localhost:3001'
  assert.strictEqual(isSplitFormsDomain(localApp, localForms), true)
  assert.strictEqual(
    isFormsDomainRequest(
      { hostname: 'localhost', headers: { host: 'localhost:3001' } },
      localApp,
      localForms
    ),
    true
  )
  assert.strictEqual(
    isFormsDomainRequest(
      { hostname: 'localhost', headers: { host: 'localhost:3000' } },
      localApp,
      localForms
    ),
    false
  )

  assert.strictEqual(getFormsBasePath('https://example.com/forms'), '/forms')
  assert.strictEqual(getFormsBasePath('https://example.com/forms/'), '/forms')
  assert.strictEqual(getFormsBasePath('https://forms.example.com'), '')
  assert.strictEqual(getFormsBasePath('https://forms.example.com/'), '')

  const rewritten = rewriteStaticAssetUrls(
    '<link href="/static/app.css"><script src="/static/app.js"></script><link href="https://cdn.example.com/x.css">',
    'https://forms.example.com'
  )
  assert.strictEqual(
    rewritten,
    '<link href="https://forms.example.com/static/app.css"><script src="https://forms.example.com/static/app.js"></script><link href="https://cdn.example.com/x.css">'
  )
}

async function testUpdateFormResolverSlugPersistence() {
  let lastUpdates: Record<string, any> | undefined
  let shouldDuplicateError = false

  const formService = {
    updateSettings: FormService.prototype.updateSettings,
    get forms() {
      return formWrites({
        update: async (_id, changes) => {
          if (shouldDuplicateError) {
            throw new DuplicateKeyError(['slug'], 'forms_slug_uq')
          }
          lastUpdates = changes
        }
      })
    }
  }

  const resolver = new UpdateFormResolver(formService as any)
  const form = { id: 'form_1', teamId: 'team_1', settings: {} } as any
  const user = { id: 'user_1' } as any

  // Setting a custom slug normalizes to lowercase and persists it.
  await resolver.updateForm(form, user, { formId: 'form_1', slug: ' Waitlist-2026 ' } as any)
  assert.strictEqual(lastUpdates?.slug, 'waitlist-2026')
  assert.strictEqual(lastUpdates?.$unset, undefined)

  // Clearing a custom slug unsets it in Mongo.
  await resolver.updateForm(form, user, { formId: 'form_1', slug: '' } as any)
  assert.deepStrictEqual(lastUpdates?.$unset, { slug: 1 })
  assert.strictEqual(lastUpdates?.slug, undefined)

  // Omitting slug leaves it untouched.
  await resolver.updateForm(form, user, { formId: 'form_1', name: 'Renamed' } as any)
  assert.strictEqual(Object.prototype.hasOwnProperty.call(lastUpdates || {}, 'slug'), false)
  assert.strictEqual(lastUpdates?.$unset, undefined)

  // Reserved slug fails with BadRequestException.
  await assert.rejects(
    resolver.updateForm(form, user, { formId: 'form_1', slug: 'workspace' } as any),
    BadRequestException
  )

  // Duplicate slug translates DuplicateKeyError into a clear BadRequestException.
  shouldDuplicateError = true
  await assert.rejects(
    resolver.updateForm(form, user, { formId: 'form_1', slug: 'taken-slug' } as any),
    /already in use/i
  )
}

async function testPublicFormBlocksRawIdOnceSlugIsSet() {
  const formsById: Record<string, any> = {
    form_no_slug: {
      id: 'form_no_slug',
      teamId: 'team_1',
      projectId: 'proj_1',
      memberId: 'user_1',
      name: 'Plain Form',
      interactiveMode: 1,
      kind: 1,
      fields: [],
      hiddenFields: [],
      logics: [],
      variables: [],
      translations: {},
      settings: { active: true }
    },
    form_with_slug: {
      id: 'form_with_slug',
      slug: 'contact-us',
      teamId: 'team_1',
      projectId: 'proj_1',
      memberId: 'user_1',
      name: 'Contact Form',
      interactiveMode: 1,
      kind: 1,
      fields: [],
      hiddenFields: [],
      logics: [],
      variables: [],
      translations: {},
      settings: { active: true }
    }
  }

  const repo = {
    findById: async (id: string) => formsById[id] ?? null,
    findBySlug: async (slug: string) =>
      Object.values(formsById).find(form => form.slug === slug) ?? null
  }
  const teamService = {
    findById: async () => ({ removeBranding: false })
  }
  const formService = new FormService(repo as any, teamService as any, {} as any, {} as any)
  const integrationService = { findPageConfigs: async () => ({}) }
  const resolver = new PublicFormResolver(formService, integrationService as any)

  // Form without slug is still served via publicForm(formId).
  const plain = await resolver.publicForm({ formId: 'form_no_slug' })
  assert.strictEqual(plain.id, 'form_no_slug')
  assert.strictEqual(plain.slug, undefined)

  // Once a slug is configured, publicForm(formId) must reject with Form not found.
  await assert.rejects(resolver.publicForm({ formId: 'form_with_slug' }), /Form not found/)

  // Serving via publicFormBySlug succeeds (case-insensitive) and returns the canonical id + slug.
  const bySlug = await resolver.publicFormBySlug({ slug: 'Contact-Us' })
  assert.strictEqual(bySlug.id, 'form_with_slug')
  assert.strictEqual(bySlug.slug, 'contact-us')

  // Unknown or reserved slugs fail with Form not found.
  await assert.rejects(resolver.publicFormBySlug({ slug: 'missing-form' }), /Form not found/)
  await assert.rejects(resolver.publicFormBySlug({ slug: 'login' }), /Form not found/)
}

async function testControllersSplitDomainAndSlugRouting() {
  const prevHomepage = process.env.APP_HOMEPAGE_URL
  const prevForms = process.env.APP_FORMS_URL

  process.env.APP_HOMEPAGE_URL = 'https://forms.example.com'
  process.env.APP_FORMS_URL = 'https://example.com/forms'

  // Clear cached modules so @environments picks up the split-domain test env vars.
  for (const key of Object.keys(require.cache)) {
    if (
      key.includes('/src/environments/') ||
      key.includes('/src/controller/form.controller') ||
      key.includes('/src/controller/dashboard.controller')
    ) {
      delete require.cache[key]
    }
  }

  try {
    const { FormController } = require('../src/controller/form.controller')
    const { DashboardController } = require('../src/controller/dashboard.controller')

    const mockRes = () => {
      const state: { status?: number; body?: any; view?: string; locals?: any } = {}
      return {
        state,
        status(code: number) {
          state.status = code
          return this
        },
        send(body: any) {
          state.body = body
          return this
        },
        render(view: string, locals: any, callback?: (err: Error | null, html?: string) => void) {
          state.view = view
          state.locals = locals
          if (callback) {
            callback(null, '<script src="/static/index.js"></script>')
          }
          return this
        }
      }
    }

    const formService = {
      findById: async (id: string) =>
        id === 'with_slug' ? { id: 'with_slug', slug: 'waitlist' } : { id: 'no_slug' },
      findBySlug: async (slug: string) =>
        slug === 'waitlist' ? { id: 'with_slug', slug: 'waitlist' } : null
    }

    const formController = new FormController(formService as any)
    const dashboardController = new DashboardController()

    // /forms/form/:formId returns 404 when the form has a custom slug configured.
    const blockedIdRes = mockRes()
    await formController.index(
      'with_slug',
      { hostname: 'example.com', headers: { host: 'example.com' } } as any,
      blockedIdRes as any
    )
    assert.strictEqual(blockedIdRes.state.status, 404)

    // /forms/form/:formId renders with rewritten static asset URLs & apiBaseURL on example.com.
    const plainIdRes = mockRes()
    await formController.index(
      'no_slug',
      { hostname: 'example.com', headers: { host: 'example.com' } } as any,
      plainIdRes as any
    )
    assert.strictEqual(plainIdRes.state.view, 'index')
    assert.strictEqual(plainIdRes.state.locals.heyform.formsURL, 'https://example.com/forms')
    assert.strictEqual(plainIdRes.state.locals.heyform.formsBasePath, '/forms')
    assert.strictEqual(plainIdRes.state.locals.heyform.apiBaseURL, 'https://forms.example.com')
    assert.strictEqual(
      plainIdRes.state.body,
      '<script src="https://forms.example.com/static/index.js"></script>'
    )

    // /forms/:slug on example.com renders when slug exists.
    const slugRes = mockRes()
    let nextCalled = false
    await formController.bySlug(
      'waitlist',
      { hostname: 'example.com', headers: { host: 'example.com' } } as any,
      slugRes as any,
      () => {
        nextCalled = true
      }
    )
    assert.strictEqual(nextCalled, false)
    assert.strictEqual(slugRes.state.view, 'index')
    assert.strictEqual(slugRes.state.locals.heyform.apiBaseURL, 'https://forms.example.com')
    assert.strictEqual(
      slugRes.state.body,
      '<script src="https://forms.example.com/static/index.js"></script>'
    )

    // /forms/:slug on example.com returns 404 when slug does not exist.
    const missingRes = mockRes()
    await formController.bySlug(
      'unknown-slug',
      { hostname: 'example.com', headers: { host: 'example.com' } } as any,
      missingRes as any,
      () => {
        nextCalled = true
      }
    )
    assert.strictEqual(missingRes.state.status, 404)

    // /forms/:slug on builder host (forms.example.com) defers via next().
    const appHostRes = mockRes()
    nextCalled = false
    await formController.bySlug(
      'waitlist',
      { hostname: 'forms.example.com', headers: { host: 'forms.example.com' } } as any,
      appHostRes as any,
      () => {
        nextCalled = true
      }
    )
    assert.strictEqual(nextCalled, true)
    assert.strictEqual(appHostRes.state.view, undefined)

    // Dashboard routes return 404 on example.com, and render on forms.example.com.
    const dashOnForms = mockRes()
    dashboardController.index(
      { hostname: 'example.com', headers: { host: 'example.com' } } as any,
      dashOnForms as any
    )
    assert.strictEqual(dashOnForms.state.status, 404)

    const dashOnApp = mockRes()
    dashboardController.index(
      { hostname: 'forms.example.com', headers: { host: 'forms.example.com' } } as any,
      dashOnApp as any
    )
    assert.strictEqual(dashOnApp.state.view, 'index')
    assert.strictEqual(dashOnApp.state.locals.heyform.homepageURL, 'https://forms.example.com')
    assert.strictEqual(dashOnApp.state.locals.heyform.formsURL, 'https://example.com/forms')
    assert.strictEqual(dashOnApp.state.locals.heyform.formsBasePath, '/forms')
  } finally {
    if (prevHomepage === undefined) delete process.env.APP_HOMEPAGE_URL
    else process.env.APP_HOMEPAGE_URL = prevHomepage
    if (prevForms === undefined) delete process.env.APP_FORMS_URL
    else process.env.APP_FORMS_URL = prevForms
  }
}

async function main() {
  testSlugValidationAndNormalization()
  testSplitDomainHelpers()
  await testUpdateFormResolverSlugPersistence()
  await testPublicFormBlocksRawIdOnceSlugIsSet()
  await testControllersSplitDomainAndSlugRouting()
  console.log('form-slug tests passed')
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
