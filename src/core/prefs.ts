// Accessibility settings. They belong to the device, not the world: they are
// kept in this browser and never go into a saved world. Every one starts off,
// except calm motion, which starts on when the device already asks for less
// motion.

export type TextSize = 'standard' | 'larger' | 'largest';

export interface AccessPrefs {
  /** Larger text, and the buttons that hold it. */
  textSize: TextSize;
  /** What the player wrote in the journal, in the normal typeface instead of handwriting. */
  plainJournal: boolean;
  /** Darker text, firmer outlines, and patterns as well as colours. */
  contrast: boolean;
  /** Stop movement that is only there for decoration. */
  calm: boolean;
  /** A Go to list for travel and use, buttons to move the map, and a free spot found for new builds. */
  easyControls: boolean;
  /** Tab steps through the buttons on screen; the Ora panel opens with O instead. */
  tabMoves: boolean;
  /** Messages stay on screen for longer. */
  longMessages: boolean;
  /** On phones and tablets: pinching zooms the page, which can get in the way of the touch controls. */
  pinchZoom: boolean;
}

export const TEXT_SCALE: Record<TextSize, number> = { standard: 1, larger: 1.15, largest: 1.3 };

/** How long a message stays on screen, in milliseconds. */
export function messageTime(prefs: Pick<AccessPrefs, 'longMessages'>): number {
  return prefs.longMessages ? 10_000 : 3_800;
}

export function defaultPrefs(deviceReducedMotion: boolean): AccessPrefs {
  return {
    textSize: 'standard',
    plainJournal: false,
    contrast: false,
    calm: deviceReducedMotion,
    easyControls: false,
    tabMoves: false,
    longMessages: false,
    pinchZoom: false,
  };
}

/** Read stored settings, keeping only values that make sense. Anything missing takes its default. */
export function parsePrefs(raw: string | null, deviceReducedMotion: boolean): AccessPrefs {
  const prefs = defaultPrefs(deviceReducedMotion);
  if (!raw) return prefs;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return prefs;
  }
  if (!data || typeof data !== 'object') return prefs;
  const d = data as Record<string, unknown>;
  if (typeof d.textSize === 'string' && Object.hasOwn(TEXT_SCALE, d.textSize)) prefs.textSize = d.textSize as TextSize;
  for (const key of ['plainJournal', 'contrast', 'calm', 'easyControls', 'tabMoves', 'longMessages', 'pinchZoom'] as const) {
    if (typeof d[key] === 'boolean') prefs[key] = d[key];
  }
  return prefs;
}
