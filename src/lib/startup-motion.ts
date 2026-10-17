// The mascot takes off while the circular reveal is still expanding.
export const STARTUP_REVEAL_MS = 640;
export const STARTUP_JUMP_DELAY_MS = 280;
export const STARTUP_JUMP_MS = 520;
// Keep the CSS exit and its fallback timer in sync.
export const STARTUP_FADE_MS = 200;
export const STARTUP_FINISH_MS = Math.max(
  STARTUP_REVEAL_MS + STARTUP_FADE_MS,
  STARTUP_JUMP_DELAY_MS + STARTUP_JUMP_MS + 160,
);
