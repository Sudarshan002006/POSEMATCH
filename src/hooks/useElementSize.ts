import { useLayoutEffect, useState } from 'react';

export interface ElementSize {
  width: number;
  height: number;
}

/**
 * Measures an element in CSS pixels and keeps the size updated with a
 * ResizeObserver (screen rotation, the overlay panel appearing, window resize…).
 *
 * Usage:
 *   const box = useElementSize<HTMLDivElement>();
 *   <div ref={box.ref}>…{box.width}×{box.height}…</div>
 *
 * A callback ref (instead of useRef) is used so the observer re-attaches when
 * the element unmounts and mounts again — e.g. camera error screen → Try Again.
 */
export function useElementSize<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!element) return;

    const update = () => {
      const rect = element.getBoundingClientRect();
      setSize((previous) =>
        previous.width === rect.width && previous.height === rect.height
          ? previous
          : { width: rect.width, height: rect.height },
      );
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref: setElement, width: size.width, height: size.height };
}
