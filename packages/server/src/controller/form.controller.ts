import { Controller, Get, Next, Param, Req, Res } from '@nestjs/common'
import type { NextFunction, Request, Response } from 'express'

import {
  APP_FORMS_BASE_PATH,
  APP_FORMS_URL,
  APP_HOMEPAGE_URL,
  COOKIE_DOMAIN,
  ENABLE_GOOGLE_FONTS,
  GOOGLE_RECAPTCHA_KEY,
  STRIPE_PUBLISHABLE_KEY
} from '@environments'
import { helper } from '@heyform-inc/utils'
import { FormService } from '@service'
import {
  isFormsDomainRequest,
  isSplitFormsDomain,
  isValidFormSlug,
  rewriteStaticAssetUrls
} from '@utils'

const FORM_ID_ROUTES = APP_FORMS_BASE_PATH
  ? [`${APP_FORMS_BASE_PATH}/form/:formId`, '/form/:formId']
  : ['/form/:formId']

const FORM_SLUG_ROUTE = APP_FORMS_BASE_PATH ? `${APP_FORMS_BASE_PATH}/:slug` : '/:slug'

@Controller()
export class FormController {
  constructor(private readonly formService: FormService) {}

  private renderForm(req: Request, res: Response) {
    const crossOriginFormsHost =
      isSplitFormsDomain(APP_HOMEPAGE_URL, APP_FORMS_URL) &&
      isFormsDomainRequest(req, APP_HOMEPAGE_URL, APP_FORMS_URL)

    const locals = {
      heyform: {
        homepageURL: APP_HOMEPAGE_URL,
        websiteURL: APP_FORMS_URL,
        formsURL: APP_FORMS_URL,
        formsBasePath: APP_FORMS_BASE_PATH,
        ...(crossOriginFormsHost ? { apiBaseURL: APP_HOMEPAGE_URL } : {}),
        cookieDomain: COOKIE_DOMAIN,
        enableGoogleFonts: ENABLE_GOOGLE_FONTS,
        stripePublishableKey: STRIPE_PUBLISHABLE_KEY,
        googleRecaptchaKey: GOOGLE_RECAPTCHA_KEY
      }
    }

    if (!crossOriginFormsHost) {
      return res.render('index', locals)
    }

    return res.render('index', locals, (err: Error | null, html?: string) => {
      if (err || typeof html !== 'string') {
        return res.status(500).send('Internal Server Error')
      }

      return res.send(rewriteStaticAssetUrls(html, APP_HOMEPAGE_URL))
    })
  }

  @Get(FORM_ID_ROUTES)
  async index(@Param('formId') formId: string, @Req() req: Request, @Res() res: Response) {
    const form = await this.formService.findById(formId)

    // Once a custom slug is configured, the form is only served at <APP_FORMS_URL>/<slug>.
    if (form && helper.isValid(form.slug)) {
      return res.status(404).send('Not Found')
    }

    return this.renderForm(req, res)
  }

  @Get(FORM_SLUG_ROUTE)
  async bySlug(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res() res: Response,
    @Next() next: NextFunction
  ) {
    if (
      isSplitFormsDomain(APP_HOMEPAGE_URL, APP_FORMS_URL) &&
      !isFormsDomainRequest(req, APP_HOMEPAGE_URL, APP_FORMS_URL)
    ) {
      return next()
    }

    if (!isValidFormSlug(slug)) {
      return next()
    }

    const form = await this.formService.findBySlug(slug)

    if (!form) {
      return res.status(404).send('Not Found')
    }

    return this.renderForm(req, res)
  }
}
