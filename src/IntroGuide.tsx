// First-run guide: one card, shown once, re-openable from "? nápověda".
// Pavol 2026-12-15: the five-card tour was too much clicking and read like the
// app itself; one card says it is a one-time tip and closes onto the Masses. Reverent missal styling (hairlines, rubric red,
// Fraunces title, no shadows, no emoji — docs/DESIGN-BRIEF.md). Plain React, no
// tour library. Trigger + the introSeen flag live in App; this is just the view.
import { useEffect, useRef } from 'react'
import { t, type Key } from './i18n'

// nearest-first → the coloured-vs-grey chip (the app-specific bit users miss) → verify
const POINTS: Key[] = ['intro_point_near', 'intro_point_chip', 'intro_point_verify']

export function IntroGuide({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  // Keep a stable ref so the focus-trap effect doesn't re-run on every App render.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // Focus-trap the modal: focus lands inside on mount, Tab cycles within, Escape
  // closes. Focus returns to whatever was focused before on unmount.
  useEffect(() => {
    const node = ref.current
    const prev = document.activeElement as HTMLElement | null
    const focusables = () => Array.from(node?.querySelectorAll<HTMLElement>('button') ?? [])
    // Land focus on the dialog itself (tabIndex=-1), not the first button — the
    // screen reader announces the dialog, and no green ring flashes on a control
    // the user never pressed. Tab still moves into the buttons from here.
    node?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const f = focusables()
      if (f.length === 0) return
      const first = f[0]
      const lastEl = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, []) // onClose via ref — no re-run on App re-render

  const linkCls = 'underline decoration-hairline underline-offset-2 hover:text-ink'

  return (
    <>
      <button
        type="button"
        aria-label={t('intro_dismiss_aria')}
        className="fixed inset-0 z-[1290] bg-ink/20"
        onClick={onClose}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal
        aria-labelledby="intro-title"
        tabIndex={-1}
        className="fixed top-1/2 left-1/2 z-[1300] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 border border-hairline bg-paper px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <p className="rubric">{t('intro_rubric')}</p>
        <h2 id="intro-title" className="font-display mt-3 text-xl leading-tight font-bold">
          {t('intro_title')}
        </h2>
        <ol className="mt-3 space-y-2 text-sm leading-relaxed text-ink-faded">
          {POINTS.map((k, n) => (
            <li key={k} className="flex gap-3">
              <span className="rubric tabular-nums">{n + 1}</span>
              <span>{t(k)}</span>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-hairline pt-3">
          <p className="text-xs text-ink-faded">{t('intro_once')}</p>
          <button type="button" className={`rubric -my-3 inline-block shrink-0 py-3 ${linkCls}`} onClick={onClose}>
            {t('intro_close')}
          </button>
        </div>
      </div>
    </>
  )
}
