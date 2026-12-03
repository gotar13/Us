import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface ModalProps {
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
}

export function Modal({ title, open, onClose, children }: ModalProps) {
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 p-3 backdrop-blur-sm sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section aria-labelledby="modal-title" aria-modal="true" className="max-h-[88dvh] w-full max-w-md overflow-x-hidden overflow-y-auto rounded-3xl bg-card p-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl sm:p-6" role="dialog">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-xl font-semibold text-ink dark:text-warm-100" id="modal-title">{title}</h2>
          <button aria-label="Close dialog" className="shrink-0 rounded-full p-2 text-muted hover:bg-black/5 dark:hover:bg-white/10" onClick={onClose} type="button">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  )
}
