import sound from "./assets/sound.svg?raw";

// Inline SVGs stay sharp at any size and need no extra requests.
const paths = {
  play: '<path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.6"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor" stroke="none"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor" stroke="none"/><path d="m16 9 5 6m0-6-5 6"/>',
  fullscreen: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  restart: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  backward: '<path d="M11 5 4 12l7 7M20 5l-7 7 7 7"/>',
  forward: '<path d="m4 5 7 7-7 7M13 5l7 7-7 7"/>',
  captions: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10.5a2.5 2.5 0 1 0 0 3M17 10.5a2.5 2.5 0 1 0 0 3"/>',
  pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor" stroke="none"/>',
};
export type PlayerIcon = keyof typeof paths | "autoplay";

export function playerIcon(name: PlayerIcon) {
  if (name === "autoplay") return sound;
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

export function labelIcon(button: HTMLButtonElement, label: string, icon: PlayerIcon) {
  button.setAttribute("aria-label", label);
  button.title = label;
  button.innerHTML = playerIcon(icon);
}
