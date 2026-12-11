import { useEffect, useRef, useState } from "react";
import { displayRequest, displayPlatform, hasPendingBridgeSleep } from "./displayPlatform";

export type SleepMinutes = 0 | 5 | 10 | 20;
const STORAGE_KEY = "mediathing.sleepMinutes";
function loadPreference(): SleepMinutes {
  const raw = Number(localStorage.getItem(STORAGE_KEY) ?? "20");
  return raw === 0 || raw === 5 || raw === 10 || raw === 20 ? raw : 20;
}
export function useIdleScreen() {
  const [sleepMinutes, setSleepMinutesState] = useState<SleepMinutes>(loadPreference);
  const [sleeping, setSleeping] = useState(false);
  const [nativeDisplay, setNativeDisplay] = useState(false);
  const [wakeError, setWakeError] = useState("");
  const lastActivity = useRef(Date.now());
  const sleepingRef = useRef(false);
  const nativeAvailable = useRef(false);
  const nativeMayBeSleeping = useRef(false);
  const waking = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  function enqueue(task: () => Promise<void>) {
    const next = queue.current.then(task);
    queue.current = next.catch(error => console.warn("MediaThing display:", error));
    return next;
  }
  function setScreenSleeping(value: boolean) {
    sleepingRef.current = value;
    setSleeping(value);
  }
  async function restoreBacklight() {
    // Retry wake, never a sleep, on an ambiguous/disconnected response.
    try { await displayRequest("wake"); }
    catch { await displayRequest("wake"); }
    nativeMayBeSleeping.current = false;
  }
  function wake() {
    lastActivity.current = Date.now();
    if (!sleepingRef.current || waking.current) return;
    waking.current = true;
    setWakeError("");
    void enqueue(async () => {
      try {
        if (nativeMayBeSleeping.current) await restoreBacklight();
        lastActivity.current = Date.now();
        setScreenSleeping(false);
      } catch (error) {
        console.warn("MediaThing wake failed:", error);
        setWakeError("Wake not confirmed. Press again to retry.");
      } finally { waking.current = false; }
    });
  }
  function sleep() {
    if (sleepingRef.current || waking.current) return;
    setWakeError("");
    setScreenSleeping(true);
    void enqueue(async () => {
      if (!nativeAvailable.current) return;
      nativeMayBeSleeping.current = true;
      try { await displayRequest("sleep"); }
      catch (error) {
        // The request may have taken effect even if its response was lost.
        // Keep the overlay and require a confirmed wake before returning.
        console.warn("MediaThing sleep not confirmed:", error);
      }
    });
  }
  function setSleepMinutes(value: SleepMinutes) {
    localStorage.setItem(STORAGE_KEY, String(value));
    lastActivity.current = Date.now();
    setSleepMinutesState(value);
  }
  useEffect(() => {
    if (!displayPlatform) return;
    let active = true;
    void enqueue(async () => {
      if (!active) return;
      // A power loss can leave a persistent BridgeThing brightness change.
      // Keep wake recovery available even if the initial hardware read fails.
      if (hasPendingBridgeSleep()) {
        nativeMayBeSleeping.current = true;
        setScreenSleeping(true);
      }
      try {
        const state = await displayRequest("get");
        if (!active) return;
        nativeAvailable.current = true;
        setNativeDisplay(true);
        if (state.sleeping) {
          nativeMayBeSleeping.current = true;
          setScreenSleeping(true);
          // Recover if a previous page/reload left the physical display asleep.
          try { await restoreBacklight(); setScreenSleeping(false); }
          catch { setWakeError("Wake not confirmed. Press again to retry."); }
        }
      } catch (error) {
        if (nativeMayBeSleeping.current) setWakeError("Wake not confirmed. Press again to retry.");
        console.warn("Native display unavailable:", error);
      }
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (sleepMinutes === 0 || sleeping) return;
    const timeoutMs = sleepMinutes * 60_000;
    let timer: number;
    const check = () => {
      const remaining = timeoutMs - (Date.now() - lastActivity.current);
      if (remaining <= 0) sleep();
      else timer = window.setTimeout(check, remaining);
    };
    const activity = () => { lastActivity.current = Date.now(); };
    window.addEventListener("pointerdown", activity, {capture: true, passive: true});
    window.addEventListener("keydown", activity, {capture: true});
    window.addEventListener("wheel", activity, {capture: true, passive: true});
    check();
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", activity, true);
      window.removeEventListener("keydown", activity, true);
      window.removeEventListener("wheel", activity, true);
    };
  }, [sleepMinutes, sleeping]);
  useEffect(() => {
    const request = () => sleep();
    document.addEventListener("mediathing:request-sleep", request);
    return () => document.removeEventListener("mediathing:request-sleep", request);
  }, []);
  return { sleepMinutes, sleeping, nativeDisplay, wakeError, setSleepMinutes, wake, sleep };
}
