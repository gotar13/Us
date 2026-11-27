import type { HTMLAttributes, ReactNode } from 'react'

interface CardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode
}

export function Card({ children, className = '', ...props }: CardProps) {
  return (
    <section className={`rounded-3xl border border-black/5 bg-card p-5 shadow-cozy dark:border-white/5 ${className}`} {...props}>
      {children}
    </section>
  )
}
