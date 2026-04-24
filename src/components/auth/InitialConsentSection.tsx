import {
  INITIAL_CONSENT_ITEMS,
  INITIAL_CONSENT_SECTION_ERROR,
  type InitialConsentErrors,
  type InitialConsentKey,
  type InitialConsentState,
} from './initialConsent'

interface InitialConsentSectionProps {
  consents: InitialConsentState
  errors: InitialConsentErrors
  onToggle: (key: InitialConsentKey, checked: boolean) => void
}

export function InitialConsentSection({
  consents,
  errors,
  onToggle,
}: InitialConsentSectionProps) {
  const hasErrors = INITIAL_CONSENT_ITEMS.some((item) => Boolean(errors[item.key]))

  return (
    <section
      aria-labelledby="initial-consent-heading"
      className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4"
    >
      <div className="space-y-1">
        <h3
          id="initial-consent-heading"
          className="text-sm font-semibold text-stone-900"
        >
          同意事項
        </h3>
        <p className="text-sm leading-6 text-stone-600">
          登録を完了するには、以下 2 項目への同意が必要です。
        </p>
        {hasErrors && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {INITIAL_CONSENT_SECTION_ERROR}
          </p>
        )}
      </div>

      <div className="space-y-3">
        {INITIAL_CONSENT_ITEMS.map((item) => {
          const inputId = `initial-consent-${item.key}`
          const error = errors[item.key]

          return (
            <div key={item.key} className="space-y-1">
              <label
                htmlFor={inputId}
                className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                  error
                    ? 'border-red-300 bg-red-50'
                    : 'border-stone-200 bg-white hover:border-brand-primary/40'
                }`}
              >
                <input
                  id={inputId}
                  type="checkbox"
                  checked={consents[item.key]}
                  onChange={(event) => onToggle(item.key, event.target.checked)}
                  className="mt-1 size-4 shrink-0 accent-brand-primary"
                />
                <span className="text-sm leading-6 text-stone-700">
                  {item.label}
                </span>
              </label>
              {error && (
                <p role="alert" className="text-sm text-red-600">
                  {error}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
