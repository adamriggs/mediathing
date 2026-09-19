import { useEffect, useMemo, useState } from "react";

export type SleepMinutes = 0 | 5 | 10 | 20;
const STORAGE_KEY = "mediathing.sleepMinutes";

function loadPreference(): SleepMinutes {
  const raw = Number(localStorage.getItem(STORAGE_KEY) ?? "20");
  return raw === 0 || raw === 5 || raw === 10 || raw === 20 ? raw : 20;
}

export function useIdleScreen() {
  const [sleepMinutes, setSleepMinutesState] =
    useState<SleepMinutes>(loadPreference);
  const [sleeping, setSleeping] = useState(false);
  const [activityNonce, setActivityNonce] = useState(0);

  const timeoutMs = useMemo(
    () => (sleepMinutes === 0 ? 0 : sleepMinutes * 60_000),
    [sleepMinutes]
  );

  function setSleepMinutes(value: SleepMinutes) {
    localStorage.setItem(STORAGE_KEY, String(value));
    setSleepMinutesState(value);
    setSleeping(false);
    setActivityNonce((value) => value + 1);
  }

  function wake() {
    setSleeping(false);
    setActivityNonce((value) => value + 1);
  }

  useEffect(() => {
    if (timeoutMs === 0 || sleeping) return;
    const timer = window.setTimeout(() => setSleeping(true), timeoutMs);
    return () => window.clearTimeout(timer);
  }, [timeoutMs, sleeping, activityNonce]);

  useEffect(() => {
    if (sleeping) return;
    const activity = () => setActivityNonce((value) => value + 1);
    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    return () => {
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
    };
  }, [sleeping]);

  return { sleepMinutes, sleeping, setSleepMinutes, wake };
}
