import { useEffect, useRef, useState } from 'react'

/**
 * Lightweight IntersectionObserver scroll-reveal hook.
 * Respects prefers-reduced-motion and defaults safely to visible if IO is unavailable.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(threshold = 0.14) {
  const ref = useRef<T | null>(null)
  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true
    if (typeof IntersectionObserver === 'undefined') return true
    return false
  })

  useEffect(() => {
    if (revealed) return
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true)
          io.disconnect()
        }
      },
      { threshold, rootMargin: '0px 0px -40px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [revealed, threshold])

  return { ref, revealed }
}
