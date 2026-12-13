import { BadRequestException } from '@nestjs/common'

export const FORM_SLUG_MIN_LENGTH = 2
export const FORM_SLUG_MAX_LENGTH = 64
export const FORM_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

// Built-in routes and top-level system paths that cannot be claimed as a form slug.
export const RESERVED_FORM_SLUGS = new Set([
  'api',
  'app',
  'assets',
  'auth',
  'connect',
  'dashboard',
  'embed',
  'f',
  'favicon',
  'forgot-password',
  'form',
  'forms',
  'graphql',
  'health',
  'login',
  'logout',
  'mcp',
  'oauth',
  'payment',
  'public',
  'reset-password',
  'robots',
  'sign-in',
  'sign-up',
  'signin',
  'signup',
  'sitemap',
  'static',
  'upload',
  'verify-email',
  'webhook',
  'webhooks',
  'workspace',
  'workspaces'
])

export function normalizeFormSlug(value?: string | null): string | null {
  if (value === undefined || value === null) {
    return null
  }

  const normalized = value.trim().toLowerCase()
  return normalized.length > 0 ? normalized : null
}

export function isValidFormSlug(value?: string | null): boolean {
  const normalized = normalizeFormSlug(value)

  if (!normalized) {
    return false
  }

  if (normalized.length < FORM_SLUG_MIN_LENGTH || normalized.length > FORM_SLUG_MAX_LENGTH) {
    return false
  }

  if (!FORM_SLUG_PATTERN.test(normalized)) {
    return false
  }

  return !RESERVED_FORM_SLUGS.has(normalized)
}

export function assertValidFormSlug(value?: string | null): string | null {
  const normalized = normalizeFormSlug(value)

  if (normalized === null) {
    return null
  }

  if (normalized.length < FORM_SLUG_MIN_LENGTH || normalized.length > FORM_SLUG_MAX_LENGTH) {
    throw new BadRequestException(
      `Custom slug must be between ${FORM_SLUG_MIN_LENGTH} and ${FORM_SLUG_MAX_LENGTH} characters`
    )
  }

  if (!FORM_SLUG_PATTERN.test(normalized)) {
    throw new BadRequestException(
      'Custom slug may only contain lowercase letters, numbers, and single hyphens'
    )
  }

  if (RESERVED_FORM_SLUGS.has(normalized)) {
    throw new BadRequestException('This custom slug is reserved')
  }

  return normalized
}

function parseUrlHost(value?: string): { hostname: string; host: string; origin: string } | null {
  if (!value) {
    return null
  }

  try {
    const parsed = new URL(value.trim())
    return {
      hostname: parsed.hostname.toLowerCase(),
      host: parsed.host.toLowerCase(),
      origin: parsed.origin
    }
  } catch {
    return null
  }
}

export function getFormsBasePath(formsUrl?: string): string {
  if (!formsUrl) {
    return ''
  }

  try {
    const pathname = new URL(formsUrl.trim()).pathname.replace(/\/+$/, '')
    return pathname === '/' ? '' : pathname
  } catch {
    return ''
  }
}

export function rewriteStaticAssetUrls(html: string, assetOrigin: string): string {
  const origin = assetOrigin.replace(/\/+$/, '')

  if (!origin) {
    return html
  }

  return html.replace(/(\b(?:src|href)=["'])\/static\//g, `$1${origin}/static/`)
}

export function isSplitFormsDomain(homepageUrl?: string, formsUrl?: string): boolean {
  const appHost = parseUrlHost(homepageUrl)
  const formHost = parseUrlHost(formsUrl)

  if (!appHost || !formHost) {
    return false
  }

  return appHost.host !== formHost.host
}

interface HostRequestLike {
  hostname?: string
  headers?: Record<string, string | string[] | undefined>
}

function getRequestHostHeader(req: HostRequestLike): string {
  const raw = req.headers?.host
  const host = Array.isArray(raw) ? raw[0] : raw
  return (host || '').trim().toLowerCase()
}

export function isFormsDomainRequest(
  req: HostRequestLike,
  homepageUrl?: string,
  formsUrl?: string
): boolean {
  if (!isSplitFormsDomain(homepageUrl, formsUrl)) {
    return true
  }

  const appHost = parseUrlHost(homepageUrl)!
  const formHost = parseUrlHost(formsUrl)!

  // If the two origins share a hostname and differ only by port, compare full host:port.
  if (appHost.hostname === formHost.hostname) {
    return getRequestHostHeader(req) === formHost.host
  }

  const requestHostname = (req.hostname || getRequestHostHeader(req).split(':')[0] || '')
    .trim()
    .toLowerCase()

  return requestHostname === formHost.hostname
}

export function isDashboardBlockedOnFormsHost(
  req: HostRequestLike,
  homepageUrl?: string,
  formsUrl?: string
): boolean {
  return (
    isSplitFormsDomain(homepageUrl, formsUrl) && isFormsDomainRequest(req, homepageUrl, formsUrl)
  )
}
