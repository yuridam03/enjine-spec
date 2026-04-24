'use client'

import { useState, useRef, useCallback } from 'react'

interface OtpInputProps {
  onChange: (code: string) => void
  disabled?: boolean
  error?: boolean
}

export function OtpInput({
  onChange,
  disabled = false,
  error = false,
}: OtpInputProps) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  const handleChange = useCallback(
    (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      if (!/^\d*$/.test(val)) {
        e.target.value = digits[index] || ''
        return
      }

      const digit = val.slice(-1)
      setDigits((prev) => {
        const newDigits = [...prev]
        newDigits[index] = digit
        // Always notify parent of current code state
        onChange(newDigits.join(''))
        return newDigits
      })

      if (digit && index < 5) {
        inputRefs.current[index + 1]?.focus()
      }
    },
    [digits, onChange],
  )

  const handleKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace' && !digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus()
      }
    },
    [digits],
  )

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      e.preventDefault()
      const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
      if (!pasted) return

      const newDigits = Array(6).fill('')
      for (let i = 0; i < pasted.length; i++) {
        newDigits[i] = pasted[i]
      }
      setDigits(newDigits)

      // Sync DOM values
      newDigits.forEach((d, i) => {
        const input = inputRefs.current[i]
        if (input) input.value = d
      })

      onChange(newDigits.join(''))

      const focusIndex = Math.min(pasted.length, 5)
      inputRefs.current[focusIndex]?.focus()
    },
    [onChange],
  )

  const borderClass = error
    ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
    : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'

  return (
    <div className="flex justify-center gap-2">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            inputRefs.current[i] = el
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={digit}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          disabled={disabled}
          className={`h-12 w-12 rounded-md border text-center text-xl font-semibold focus:ring-1 focus:outline-none disabled:bg-stone-100 disabled:cursor-not-allowed ${borderClass}`}
          aria-label={`認証コード ${i + 1}桁目`}
          role="textbox"
        />
      ))}
    </div>
  )
}
