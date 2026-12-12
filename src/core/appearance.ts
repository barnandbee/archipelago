// How the player's character looks. A small, deliberate set of choices:
// one simple, slightly androgynous figure with a few clothes to swap.
// More pieces (unlockables, coach gifts) can be added to these lists later.

import type { Accessory, Appearance, HairStyle, OutfitStyle } from './types';

export const SKIN_TONES = ['#f6d7b8', '#eebf95', '#d49a6a', '#b07a4f', '#8a5a3b', '#5e3d29'];

export const HAIR_STYLES: { id: HairStyle; name: string }[] = [
  { id: 'short', name: 'Short' },
  { id: 'bob', name: 'Bob' },
  { id: 'bun', name: 'Bun' },
  { id: 'curly', name: 'Curls' },
  { id: 'shaved', name: 'Close crop' },
];

export const HAIR_COLORS = ['#2b211c', '#5a3d2b', '#a8693a', '#d9b26a', '#b9b2a8', '#7a5ea8'];

export const OUTFITS: { id: OutfitStyle; name: string }[] = [
  { id: 'cloak', name: 'Cloak' },
  { id: 'jacket', name: 'Jacket' },
  { id: 'overalls', name: 'Overalls' },
  { id: 'jumper', name: 'Jumper' },
];

export const OUTFIT_COLORS = ['#d9714e', '#e2a03f', '#7dbf5e', '#3f8f8a', '#4f7fc4', '#8c7bd9', '#c4607a', '#6b6f78'];

/** Extras. The ones marked `found` only come from the hermit crab, and show once found. */
export const ACCESSORIES: { id: Accessory; name: string; found?: true }[] = [
  { id: 'scarf', name: 'Scarf' },
  { id: 'hat', name: 'Hat' },
  { id: 'glasses', name: 'Glasses' },
  { id: 'pack', name: 'Backpack' },
  { id: 'tricorne', name: 'Tricorne', found: true },
  { id: 'sunglasses', name: 'Sunglasses', found: true },
  { id: 'medallion', name: 'Medallion', found: true },
  { id: 'none', name: 'Nothing' },
];

/** The extras someone can choose from: everyone's, plus any they have found. */
export function availableAccessories(found: readonly Accessory[]): { id: Accessory; name: string }[] {
  return ACCESSORIES.filter((a) => !a.found || found.includes(a.id));
}

export function accessoryName(id: Accessory): string {
  return ACCESSORIES.find((a) => a.id === id)?.name ?? id;
}

export const DEFAULT_APPEARANCE: Appearance = {
  skin: '#eebf95',
  hair: 'short',
  hairColor: '#5a3d2b',
  outfit: 'cloak',
  outfitColor: '#d9714e',
  accessory: 'scarf',
};

/** Read an appearance from a save, falling back piece by piece to the default. */
export function parseAppearance(raw: unknown): Appearance {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    skin: pick(r.skin, SKIN_TONES, DEFAULT_APPEARANCE.skin),
    hair: pick(r.hair, HAIR_STYLES.map((h) => h.id), DEFAULT_APPEARANCE.hair),
    hairColor: pick(r.hairColor, HAIR_COLORS, DEFAULT_APPEARANCE.hairColor),
    outfit: pick(r.outfit, OUTFITS.map((o) => o.id), DEFAULT_APPEARANCE.outfit),
    outfitColor: pick(r.outfitColor, OUTFIT_COLORS, DEFAULT_APPEARANCE.outfitColor),
    accessory: pick(r.accessory, ACCESSORIES.map((a) => a.id), DEFAULT_APPEARANCE.accessory),
  };
}
