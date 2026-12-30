import { useEffect, useId, useRef, useState } from 'react'
import coffeeLogo from './buy-me-a-coffee.svg?inline'
import type { Messages } from './i18n.js'

export function SupportMenu({ text }: { text: Messages['support'] }) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }

    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [open])

  return (
    <div
      ref={root}
      className="support-menu"
      onBlur={({ currentTarget, relatedTarget }) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="v35-icon-btn support-trigger"
        title={text.label}
        aria-label={text.label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.8 4.7a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.5 1-1a5.5 5.5 0 0 0 0-7.8Z" />
        </svg>
      </button>

      <section id={id} className="support-panel" aria-label={text.label} hidden={!open}>
        <p>{text.starPrompt}</p>
        <a className="support-link" href="https://github.com/alibakirx/tokenlark" target="_blank" rel="noopener noreferrer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m12 3 2.7 5.7 6.3.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.3-.9L12 3Z" />
          </svg>
          {text.starAction}
        </a>

        <p>{text.coffeePrompt}</p>
        <a className="support-link support-coffee" href="https://buymeacoffee.com/ordion" target="_blank" rel="noopener noreferrer">
          <img src={coffeeLogo} width="13" height="18" alt="" />
          Buy Me a Coffee
        </a>
      </section>
    </div>
  )
}
