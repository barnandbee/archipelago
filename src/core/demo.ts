import { createWorld, placeBuild, raiseIsland, setIslandOra } from './rules';
import { createTag } from './tags';
import type { FormId, WorldState } from './types';

/** A small example world shown behind the title screen. Never saved. */
export function createDemoWorld(now = Date.now()): WorldState {
  const s = createWorld('Wren', 'Play', now);
  // Wren has been playing a while, so their Ora has grown a little.
  s.oraTotal = 12;
  const friends = createTag(s, 'Old friends');
  const add = (
    name: string,
    q: Parameters<typeof raiseIsland>[1]['qualities'],
    ora: number,
    builds: [FormId, string, number, number, string[]?][],
  ) => {
    const isl = raiseIsland(s, { name, qualities: q, ora, fromId: 'home' }, now);
    for (const [form, label, x, z, tags] of builds) {
      placeBuild(s, isl.id, { form, label, story: '', x, z, rot: Math.atan2(-x, -z), milestone: form === 'stone', tags }, now);
    }
    return isl;
  };
  add('The studio', ['craft', 'purpose'], 3, [
    ['workshop', 'Client work', 2.6, 2.2],
    ['lighthouse', 'My own practice', -3.0, 1.0],
    ['stone', 'First commission', 0.5, -3.4],
  ]);
  add('Family', ['connection'], 2.5, [
    ['hearth', 'Sunday dinners', 2.4, -2.0],
    ['garden', 'Calls with Mum', -2.5, 2.3],
  ]);
  add('Running', ['vitality'], 1.5, [['bench', 'Morning loop', 2.8, 0.6, [friends.id]]]);
  add('Night classes', ['curiosity', 'custom'], 1, [['telescope', 'Astronomy', -2.6, -1.4]]);
  // The band has had Ora moved away from it, so its bell is asleep.
  const band = add('The band', ['custom', 'connection'], 1, [['bell', 'Friday gigs', 2.0, 2.4, [friends.id]]]);
  setIslandOra(s, band.id, 0.5);
  placeBuild(s, 'home', { form: 'bench', label: 'Quiet mornings', story: '', x: -3.6, z: 3.2, rot: 0.8 }, now);
  return s;
}
