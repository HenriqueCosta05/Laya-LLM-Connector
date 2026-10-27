import { useCallback, useState } from 'react'

/**
 * Content width of the element the returned ref lands on. A callback ref, not an effect:
 * charts mount their box only once data arrives, and an effect would have run too early.
 */
export function useElementWidth<TElement extends HTMLElement>() {
  const [width, setWidth] = useState(0)

  const ref = useCallback((element: TElement | null) => {
    if (!element) return
    // An observer always reports at least the one element it watches.
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.floor(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return [ref, width] as const
}
