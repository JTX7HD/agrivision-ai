import { useRef } from 'react';

/** Click handler for the version number: 5 quick taps open the demo gallery. */
export function useSecretDemoTap(): () => void {
  const taps = useRef<number[]>([]);
  return () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      window.location.hash = '/demo';
    }
  };
}
