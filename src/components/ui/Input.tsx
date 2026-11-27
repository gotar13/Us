import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: ReactNode
}

export function Input({ label, hint, className = '', id, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <label className="block space-y-2 text-sm font-medium text-ink dark:text-warm-100" htmlFor={inputId}>
      <span>{label}</span>
      <input
        id={inputId}
        className={`w-full rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-base font-normal text-ink outline-none transition placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/15 dark:border-white/10 dark:bg-white/5 dark:text-warm-100 dark:placeholder:text-stone-500 ${className}`}
        {...props}
      />
      {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
    </label>
  )
}
