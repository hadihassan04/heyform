import { Controller, Get, Header, Redirect, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'

import { COOKIE_INVITATION_NAME } from '@config'
import {
  APP_DISABLE_REGISTRATION,
  APP_FORMS_BASE_PATH,
  APP_FORMS_URL,
  APP_HOMEPAGE_URL,
  COOKIE_DOMAIN,
  DISABLE_LOGIN_WITH_APPLE,
  DISABLE_LOGIN_WITH_GOOGLE,
  DISABLE_LOGIN_WITH_OIDC,
  DISABLE_LOGIN_WITH_PASSWORD,
  DISABLE_SUBMISSION_IP,
  ENABLE_GOOGLE_FONTS,
  GOOGLE_RECAPTCHA_KEY,
  OIDC_DISPLAY_ICON_URL,
  OIDC_DISPLAY_NAME,
  STRIPE_PUBLISHABLE_KEY,
  VERIFY_EMAIL_RESEND_COOLDOWN,
  VERIFY_USER_EMAIL
} from '@environments'
import { hs } from '@heyform-inc/utils'
import { TRUSTED_UPLOAD_ORIGINS, isDashboardBlockedOnFormsHost } from '@utils'

@Controller()
export class DashboardController {
  private runtimeConfig() {
    return {
      homepageURL: APP_HOMEPAGE_URL,
      websiteURL: APP_FORMS_URL,
      formsURL: APP_FORMS_URL,
      formsBasePath: APP_FORMS_BASE_PATH,
      appDisableRegistration: APP_DISABLE_REGISTRATION,
      cookieDomain: COOKIE_DOMAIN,
      enableGoogleFonts: ENABLE_GOOGLE_FONTS,
      stripePublishableKey: STRIPE_PUBLISHABLE_KEY,
      googleRecaptchaKey: GOOGLE_RECAPTCHA_KEY,
      uploadOrigins: TRUSTED_UPLOAD_ORIGINS,
      verifyEmailResendCooldownSeconds: Math.ceil(hs(VERIFY_EMAIL_RESEND_COOLDOWN) / 1000),
      verifyUserEmail: VERIFY_USER_EMAIL,
      disableSubmissionIp: DISABLE_SUBMISSION_IP,
      disableLoginWithPassword: DISABLE_LOGIN_WITH_PASSWORD,
      disableLoginWithGoogle: DISABLE_LOGIN_WITH_GOOGLE,
      disableLoginWithApple: DISABLE_LOGIN_WITH_APPLE,
      disableLoginWithOidc: DISABLE_LOGIN_WITH_OIDC,
      oidcDisplayName: OIDC_DISPLAY_NAME,
      oidcDisplayIconUrl: OIDC_DISPLAY_ICON_URL
    }
  }

  @Get('/api/config')
  config() {
    return this.runtimeConfig()
  }

  @Get('/favicon.ico')
  @Redirect('/static/favicon.ico', 302)
  favicon() {}

  @Get('/sign-up')
  signUp(@Req() req: Request, @Res() res: Response) {
    if (isDashboardBlockedOnFormsHost(req, APP_HOMEPAGE_URL, APP_FORMS_URL)) {
      return res.status(404).send('Not Found')
    }

    if (APP_DISABLE_REGISTRATION && !req.cookies?.[COOKIE_INVITATION_NAME]) {
      return res.redirect(302, '/login')
    }

    return this.index(req, res)
  }

  @Get([
    '/',
    '/dashboard',
    '/dashboard/*',
    '/login',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/oauth/authorize',
    '/workspace/create',
    '/workspace',
    '/workspace/*'
  ])
  @Header('X-Frame-Options', 'SAMEORIGIN')
  index(@Req() req: Request, @Res() res: Response) {
    if (isDashboardBlockedOnFormsHost(req, APP_HOMEPAGE_URL, APP_FORMS_URL)) {
      return res.status(404).send('Not Found')
    }

    return res.render('index', {
      title: 'HeyForm Dashboard - Create and Manage Custom Forms Effortlessly',
      description:
        "Simplify your form creation process with HeyForm's intuitive dashboard. Design, customize, and manage forms all in one place, with no coding required.",
      heyform: this.runtimeConfig()
    })
  }
}
