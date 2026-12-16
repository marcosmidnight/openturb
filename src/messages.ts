/**
 * Interface strings. The player ships with one set of English texts and never
 * switches them on its own: every visitor of a page sees exactly the same
 * player. Write your own texts once per embed with `messages` (and the text
 * options in `config`).
 */
export type Messages = {
  watch: string;
  continueVideo: string;
  play: string;
  pause: string;
  playing: string;
  replay: string;
  clickToPlay: string;
  unmute: string;
  mute: string;
  volume: string;
  position: string;
  fullscreen: string;
  fullscreenUnavailable: string;
  quality: string;
  automatic: string;
  speed: string;
  chapters: string;
  goToChapter: string;
  pip: string;
  captions: string;
  backward: string;
  forward: string;
  progress: string;
  paused: string;
  ended: string;
  playbackFailed: string;
  unsupported: string;
  autoplayTitle: string;
  autoplaySubtitle: string;
  resumeMessage: string;
  resumeContinue: string;
  resumeRestart: string;
  resumeFinished: string;
  resumeReplay: string;
  captionsLabel: string;
};

export const defaultMessages: Messages = {
  watch: "Watch the video",
  continueVideo: "Continue the video",
  play: "Play",
  pause: "Pause",
  playing: "Playing",
  replay: "Watch again",
  clickToPlay: "Click to play.",
  unmute: "Unmute",
  mute: "Mute",
  volume: "Volume",
  position: "Video position",
  fullscreen: "Fullscreen",
  fullscreenUnavailable: "Fullscreen is unavailable.",
  quality: "Quality",
  automatic: "Auto",
  speed: "Speed",
  chapters: "Chapters",
  goToChapter: "Go to chapter",
  pip: "Picture in picture",
  captions: "Captions",
  backward: "Back 10 seconds",
  forward: "Forward 10 seconds",
  progress: "Video progress",
  paused: "Video paused",
  ended: "Video finished",
  playbackFailed: "The video could not be played. Try reloading the page.",
  unsupported: "This browser cannot play this video.",
  autoplayTitle: "Your video has started",
  autoplaySubtitle: "Click to listen",
  resumeMessage: "You have already started watching this video",
  resumeContinue: "Continue watching?",
  resumeRestart: "Start from the beginning?",
  resumeFinished: "You have already watched this video!",
  resumeReplay: "Watch again",
  captionsLabel: "Captions",
};

/** The default texts with `overrides` applied. */
export function messages(overrides: Partial<Messages> = {}): Messages {
  const clean = Object.fromEntries(Object.entries(overrides || {}).filter(([k, v]) => k in defaultMessages && typeof v === "string" && v));
  return { ...defaultMessages, ...clean };
}
