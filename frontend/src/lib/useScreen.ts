import { useCallback, useEffect, useState } from "react";
import { fromUrl, toUrl, type Screen } from "./screen";

/** Keeps the screen and the address in step, including Back and Forward. */
export function useScreen(): [Screen, (next: Screen) => void] {
  const [screen, setScreen] = useState(() => fromUrl(window.location));

  useEffect(() => {
    const onBack = () => setScreen(fromUrl(window.location));
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  const go = useCallback((next: Screen) => {
    const { pathname, search } = window.location;
    if (toUrl(next) !== pathname + search) {
      window.history.pushState(null, "", toUrl(next));
    }
    setScreen(next);
  }, []);

  return [screen, go];
}
