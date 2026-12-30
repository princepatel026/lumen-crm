import { useEffect, useRef, type RefObject } from 'react';

export function useClickOutside<T extends HTMLElement>(onOutside: () => void): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const handler = useRef(onOutside);
  handler.current = onOutside;

  useEffect(() => {
    function handle(event: MouseEvent | TouchEvent) {
      const element = ref.current;
      if (!element) return;
      if (event.target instanceof Node && !element.contains(event.target)) handler.current();
    }
    document.addEventListener('mousedown', handle);
    document.addEventListener('touchstart', handle);
    return () => {
      document.removeEventListener('mousedown', handle);
      document.removeEventListener('touchstart', handle);
    };
  }, []);

  return ref;
}
