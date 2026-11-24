// The mascot takes off while the circular reveal is still expanding.
export const STARTUP_REVEAL_MS = 1080;
export const STARTUP_REVEAL_THRESHOLD_MS = 700;
export const STARTUP_JUMP_DELAY_MS = 260;
export const STARTUP_JUMP_MS = 700;
// Fast, simple lift-and-dissolve exit when loading finishes before the threshold.
export const STARTUP_QUICK_EXIT_MS = 420;
// Keep the CSS exit and its fallback timer in sync.
export const STARTUP_FADE_MS = 240;
export const STARTUP_FINISH_MS = Math.max(
  STARTUP_REVEAL_MS + STARTUP_FADE_MS,
  STARTUP_JUMP_DELAY_MS + STARTUP_JUMP_MS + 200,
);
