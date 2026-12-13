import { useSyncExternalStore } from "react";
import { theme } from "../../theme/theme";

const query = `(max-width: ${theme.breakpoints.tablet})`;

function subscribe(onChange: () => void) {
  const viewport = window.matchMedia(query);
  viewport.addEventListener("change", onChange);
  return () => viewport.removeEventListener("change", onChange);
}

function getSnapshot() {
  return window.matchMedia(query).matches;
}

export function useMobileViewport() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
