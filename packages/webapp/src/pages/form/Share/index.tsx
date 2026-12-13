import {
  IconBrandFacebook,
  IconBrandLinkedin,
  IconBrandX,
  IconExclamationCircle,
  IconMail,
  IconQrcode
} from '@tabler/icons-react'
import { useRequest } from 'ahooks'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormService } from '@/services'
import { getDecoratedURL, getFormShareURL, normalizeFormSlug, useParam } from '@/utils'

import { Button, Input, Tooltip, useToast } from '@/components'
import { FORM_EMBED_OPTIONS } from '@/consts'
import { useAppStore, useFormStore, useWorkspaceStore } from '@/store'

import EmbedModal from './EmbedModal'
import LinkSettings from './LinkSettings'
import QRCodeModal from './QRCodeModal'

export default function FormShare() {
  const { t } = useTranslation()
  const toast = useToast()

  const { projectId, formId } = useParam()
  const { openModal } = useAppStore()
  const { sharingURLPrefix, updateForm: updateWorkspaceForm } = useWorkspaceStore()
  const { form, updateForm, selectEmbedType } = useFormStore()

  const [slugInput, setSlugInput] = useState(form?.slug || '')
  const [slugError, setSlugError] = useState<string>()

  useEffect(() => {
    setSlugInput(form?.slug || '')
    setSlugError(undefined)
  }, [form?.id, form?.slug])

  const shareLink = useMemo(
    () => getFormShareURL(sharingURLPrefix, formId, form?.slug),
    [form?.slug, formId, sharingURLPrefix]
  )

  const normalizedCurrentSlug = normalizeFormSlug(form?.slug)
  const normalizedInputSlug = normalizeFormSlug(slugInput)
  const isSlugDirty = normalizedInputSlug !== normalizedCurrentSlug

  const { loading: savingSlug, runAsync: saveSlug } = useRequest(
    async (nextSlug: string) => {
      const normalized = normalizeFormSlug(nextSlug)
      setSlugError(undefined)

      try {
        await FormService.update(formId, { slug: normalized })
        const storedSlug = normalized || undefined

        updateForm({ slug: storedSlug })
        if (projectId) {
          updateWorkspaceForm(projectId, formId, { slug: storedSlug })
        }
        setSlugInput(storedSlug || '')
        toast({
          title: storedSlug
            ? t('form.share.link.customSlug.saved')
            : t('form.share.link.customSlug.cleared')
        })
      } catch (err: any) {
        setSlugError(err?.message || t('form.share.link.customSlug.saveFailed'))
      }
    },
    {
      manual: true,
      refreshDeps: [formId, projectId]
    }
  )

  function handleShareEmail() {
    const url = getDecoratedURL('mailto:', {
      subject: 'Cold you take a moment to fill in this heyform?',
      body: `We would really appreciate it if you filled in this form: ${shareLink}. Thank you.`
    })
    window.open(url)
  }

  function handleShareFacebook() {
    const url = getDecoratedURL('https://www.facebook.com/sharer/sharer.php', {
      u: shareLink
    })
    window.open(url)
  }

  function handleShareLinkedin() {
    const url = getDecoratedURL('https://www.linkedin.com/sharing/share-offsite', {
      url: shareLink
    })
    window.open(url)
  }

  function handleShareTwitter() {
    const url = getDecoratedURL('https://twitter.com/share', {
      url: shareLink,
      title: form?.name || ''
    })
    window.open(url)
  }

  function handleShareQrcode() {
    openModal('QRCodeModal', {
      url: shareLink
    })
  }

  function handleOpenEmbed(embedType: string) {
    selectEmbedType(embedType)
    openModal('EmbedModal')
  }

  return (
    <>
      <div className="mt-10 space-y-10">
        {form?.canPublish && (
          <div className="border-accent-light flex items-center justify-center gap-x-2 rounded-lg border bg-red-50 py-2">
            <IconExclamationCircle className="h-5 w-5 text-red-700" />
            <span className="text-sm/6 font-medium text-red-700">
              {t('form.share.unpublishedTip')}
            </span>
          </div>
        )}

        <section id="link">
          <h2 className="text-base/6 font-semibold">{t('form.share.link.headline')}</h2>
          <div className="mt-4">
            <div className="flex flex-col gap-2 text-sm/6 sm:flex-row sm:items-center">
              <div className="border-input flex items-center gap-x-4 rounded-lg border">
                <div className="h-10 flex-1 truncate pl-4 leading-10">{shareLink}</div>
                <Button.Copy className="rounded-l-none" text={shareLink} />
              </div>
            </div>

            <div className="mt-2 flex items-center gap-x-2">
              <Tooltip label={t('form.share.link.viaX')}>
                <div>
                  <Button.Link size="md" iconOnly onClick={handleShareTwitter}>
                    <IconBrandX className="h-5 w-5" />
                  </Button.Link>
                </div>
              </Tooltip>

              <Tooltip label={t('form.share.link.viaFacebook')}>
                <div>
                  <Button.Link size="md" iconOnly onClick={handleShareFacebook}>
                    <IconBrandFacebook className="h-5 w-5" />
                  </Button.Link>
                </div>
              </Tooltip>

              <Tooltip label={t('form.share.link.viaLinkedIn')}>
                <div>
                  <Button.Link size="md" iconOnly onClick={handleShareLinkedin}>
                    <IconBrandLinkedin className="h-5 w-5" />
                  </Button.Link>
                </div>
              </Tooltip>

              <Tooltip label={t('form.share.link.email.title')}>
                <div>
                  <Button.Link size="md" iconOnly onClick={handleShareEmail}>
                    <IconMail className="h-5 w-5" />
                  </Button.Link>
                </div>
              </Tooltip>

              <Tooltip label={t('form.share.link.qrcode.title')}>
                <div>
                  <Button.Link size="md" iconOnly onClick={handleShareQrcode}>
                    <IconQrcode className="h-5 w-5" />
                  </Button.Link>
                </div>
              </Tooltip>
            </div>

            <div className="mt-6 max-w-xl space-y-1.5">
              <label
                htmlFor="custom-slug"
                className="block select-none text-base/6 font-medium sm:text-sm/6"
              >
                {t('form.share.link.customSlug.label')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  id="custom-slug"
                  className="flex-1"
                  maxLength={64}
                  leading={
                    <span className="text-secondary whitespace-nowrap text-sm">
                      {sharingURLPrefix}/
                    </span>
                  }
                  placeholder={t('form.share.link.customSlug.placeholder')}
                  value={slugInput}
                  hasError={Boolean(slugError)}
                  onChange={value => {
                    setSlugInput(String(value || ''))
                    if (slugError) setSlugError(undefined)
                  }}
                  onEnter={() => {
                    if (isSlugDirty && !savingSlug) {
                      saveSlug(slugInput)
                    }
                  }}
                />
                <div className="flex items-center gap-2">
                  <Button
                    size="md"
                    loading={savingSlug}
                    disabled={!isSlugDirty}
                    onClick={() => saveSlug(slugInput)}
                  >
                    {t('components.save')}
                  </Button>
                  {normalizedCurrentSlug && (
                    <Button.Link size="md" disabled={savingSlug} onClick={() => saveSlug('')}>
                      {t('form.share.link.customSlug.clear')}
                    </Button.Link>
                  )}
                </div>
              </div>
              {slugError ? (
                <p className="text-error text-sm">{slugError}</p>
              ) : (
                <p className="text-secondary text-sm">
                  {t('form.share.link.customSlug.description')}
                </p>
              )}
            </div>
          </div>
        </section>

        <LinkSettings />

        <section id="embed">
          <h2 className="text-base/6 font-semibold">{t('form.share.embed.headline')}</h2>
          <p className="text-secondary text-sm/6">{t('form.share.embed.subHeadline')}</p>

          <div className="mt-4 flex gap-4 sm:gap-8">
            {FORM_EMBED_OPTIONS.map(row => (
              <button
                key={row.value}
                type="button"
                tabIndex={-1}
                className="text-secondary hover:text-primary w-32 text-sm/6"
                onClick={() => handleOpenEmbed(row.value)}
              >
                <div className="border-input rounded-md border">
                  <row.icon className="w-full rounded-md" />
                </div>
                <div className="mt-1.5 text-center">{t(row.label)}</div>
              </button>
            ))}
          </div>
        </section>
      </div>

      <QRCodeModal />
      <EmbedModal />
    </>
  )
}
