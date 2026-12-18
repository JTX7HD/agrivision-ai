import { useEffect, useState } from 'react';

/** Re-renders when the crop ring turns a different leaf to the front. */
export function useFront(subscribe: (l: () => void) => () => void, get: () => number): number {
  const [v, setV] = useState(get());
  useEffect(() => subscribe(() => setV(get())), [subscribe, get]);
  return v;
}
