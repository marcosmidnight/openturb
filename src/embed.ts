/**
 * Drop-in script: `<script src="openturb.min.js" defer></script>`.
 * Exposes `window.OpenTurb`, registers `<openturb-player>` and mounts every
 * `[data-openturb-player]` element, including ones added later.
 */
import * as OpenTurb from "./index";

declare global {
  interface Window {
    OpenTurb: typeof OpenTurb;
  }
}

window.OpenTurb = OpenTurb;
OpenTurb.defineElement();
const start = () => {
  void OpenTurb.mountAll();
  new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (node instanceof HTMLElement) {
          if (node.matches("[data-openturb-player]")) void OpenTurb.mountElement(node);
          void OpenTurb.mountAll(node);
        }
  }).observe(document.documentElement, { childList: true, subtree: true });
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
