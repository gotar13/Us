import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: ReactNode
  containerClassName?: string
}

export function Input({ label, hint, className = '', containerClassName = '', id, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <label className={`block w-full min-w-0 space-y-2 text-sm font-medium text-ink dark:text-warm-100 ${containerClassName}`} htmlFor={inputId}>
      <span className="block truncate">{label}</span>
      <input
        id={inputId}
        className={`block w-full min-w-0 max-w-full rounded-2xl border border-stone-200 bg-white/80 px-3.5 py-3 text-base font-normal text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500 sm:px-4 ${className}`}
        {...props}
      />
      {hint && <span className="block text-xs font-normal leading-5 text-muted">{hint}</span>}
    </label>
  )
}
