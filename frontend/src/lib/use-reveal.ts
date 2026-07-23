import { useEffect, useRef } from 'react'

/**
 * Scroll-reveal for the landing page. Attach the returned ref to a container;
 * when it scrolls into view, the container and every `.reveal` descendant get
 * `is-visible` (which fires the `reveal-up` animation from index.css). The
 * animation runs once, then the observer disconnects.
 *
 * Motion itself is gated behind `prefers-reduced-motion` in CSS, so this hook
 * stays motion-agnostic — it only toggles the class.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const root = ref.current
    if (!root) return

    // The container plus any `.reveal` descendants, so staggered children
    // (reveal-delay-*) animate together when the section enters the viewport.
    const targets: HTMLElement[] = [
      ...(root.classList.contains('reveal') ? [root] : []),
      ...Array.from(root.querySelectorAll<HTMLElement>('.reveal')),
    ]
    if (targets.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          targets.forEach((el) => el.classList.add('is-visible'))
          observer.disconnect()
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -10% 0px' },
    )

    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  return ref
}
