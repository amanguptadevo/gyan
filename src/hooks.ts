import { useEffect, useState } from 'react';

// Whole seconds left until `endsAt` (a server timestamp), corrected by serverOffset so every phone agrees.
export function useSecondsLeft(endsAt: number | null | undefined, offset: number) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!endsAt) { setT(0); return; }
    const tick = () => setT(Math.max(0, Math.ceil((endsAt - (Date.now() + offset)) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endsAt, offset]);
  return t;
}
