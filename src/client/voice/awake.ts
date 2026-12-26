/** Keeps the screen on while somebody talks: nobody touches it then, and a phone that locks cuts them off. */
import { useEffect, useState } from "react";

/** Until the returned function is called. Where the browser can't, nothing happens. */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | undefined;
  let asking = false;
  let over = false;
  const letGo = (it?: WakeLockSentinel) => void it?.release().catch(() => {});
  const request = async () => {
    if (over || asking || document.visibilityState === "hidden") return;
    if (lock && !lock.released) return;
    asking = true;
    try {
      const got = await navigator.wakeLock.request("screen");
      if (over) letGo(got);
      else lock = got;
    } catch {
      // Not possible here, or not now: Safari wants a tap within the last five seconds
    } finally {
      asking = false;
    }
  };
  const ask = () => void request();
  ask();
  // The browser takes it away whenever they look at something else
  document.addEventListener("visibilitychange", ask);
  document.addEventListener("click", ask);
  return () => {
    over = true;
    document.removeEventListener("visibilitychange", ask);
    document.removeEventListener("click", ask);
    letGo(lock);
  };
}

/** Longer than anybody thinks about an answer. After that, the phone was put down and may go to sleep. */
export const FORGOTTEN = 5 * 60_000;

/** `said` changes whenever somebody says something. */
export function useAwake(on: boolean, said: unknown) {
  const [forgotten, setForgotten] = useState(false);
  useEffect(() => {
    setForgotten(false);
    if (!on) return;
    const timer = setTimeout(() => setForgotten(true), FORGOTTEN);
    return () => clearTimeout(timer);
  }, [on, said]);
  const awake = on && !forgotten;
  useEffect(() => (awake ? keepAwake() : undefined), [awake]);
}
